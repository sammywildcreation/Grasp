import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { AUTH_ERROR_COPY as C, authErrorMessage, isRoutine, isUnreachable, logAuthError } from "./auth/auth-errors.ts";
import { PASSWORD_SENTENCE } from "./password-rules.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const OURS = new Set([
  C.unreachable, C.rateLimited, C.server, PASSWORD_SENTENCE,
  ...Object.values(C.signIn), ...Object.values(C.signUp), ...Object.values(C.resend), ...Object.values(C.newPassword),
]);
const CTX = ["signIn", "signUp", "resend", "newPassword"];

test("THE CASE SAM SAW: 'Error sending confirmation email' is a sentence of ours on sign-up and on resend, and the original is not on the screen", () => {
  const e = { message: "Error sending confirmation email", status: 500, code: "unexpected_failure", name: "AuthApiError" };
  assert.equal(authErrorMessage("signUp", e), "We couldn't send your confirmation email. Try again in a moment.");
  assert.equal(authErrorMessage("resend", e), "We couldn't send a new code. Try again in a moment.");
  for (const ctx of CTX) assert.ok(!authErrorMessage(ctx, e).includes("Error sending"), ctx);
});

test("EVERY answer, whatever the code, status or message, is one of OUR sentences: the raw text can never get through", () => {
  const codes = [undefined, "invalid_credentials", "email_not_confirmed", "user_already_exists", "email_exists", "weak_password", "same_password", "over_email_send_rate_limit", "over_request_rate_limit", "email_address_invalid", "email_address_not_authorized", "unexpected_failure", "hook_timeout", "some_code_from_a_newer_server", ""];
  const statuses = [undefined, 0, 400, 401, 403, 422, 429, 500, 502, 503];
  const messages = ["RAW_SERVER_TEXT_77", "Error sending confirmation email", "Invalid login credentials", "User already registered", "", undefined];
  let n = 0;
  for (const ctx of CTX) for (const code of codes) for (const status of statuses) for (const message of messages) {
    const out = authErrorMessage(ctx, { code, status, message, name: status === 0 ? "AuthRetryableFetchError" : "AuthApiError" });
    assert.ok(OURS.has(out), JSON.stringify({ ctx, code, status, message, out }));
    assert.ok(!out.includes("RAW_SERVER_TEXT_77"));
    n++;
  }
  assert.ok(n > 2000);
  for (const bad of [null, undefined, {}, { message: 5 }]) for (const ctx of CTX) assert.ok(OURS.has(authErrorMessage(ctx, bad)));
});

test("sign-in: a wrong password and an unconfirmed email are told apart by CODE; anything else is the generic line, never the server's words", () => {
  assert.equal(authErrorMessage("signIn", { code: "invalid_credentials", status: 400 }), "That email or password isn't right.");
  assert.equal(authErrorMessage("signIn", { code: "email_not_confirmed", status: 400 }), "Your email isn't confirmed yet. Check your inbox for the code we sent.");
  assert.equal(authErrorMessage("signIn", { code: "user_banned", status: 400, message: "User is banned" }), "Couldn't sign you in. Try again.");
  // by code, not by message text: the same words with no code are not 'wrong password'
  assert.equal(authErrorMessage("signIn", { message: "Invalid login credentials", status: 400 }), "Couldn't sign you in. Try again.");
});

test("sign-up: exists, weak, bad address, cannot send, mail failed, other 5xx, generic", () => {
  assert.equal(authErrorMessage("signUp", { code: "user_already_exists" }), "An account with that email already exists. Try signing in.");
  assert.equal(authErrorMessage("signUp", { code: "email_exists" }), "An account with that email already exists. Try signing in.");
  assert.equal(authErrorMessage("signUp", { code: "weak_password" }), PASSWORD_SENTENCE);
  assert.equal(authErrorMessage("signUp", { code: "email_address_invalid" }), "That email address doesn't look right.");
  assert.equal(authErrorMessage("signUp", { code: "email_address_not_authorized" }), "We can't send a confirmation email to that address right now. Try another one.");
  assert.equal(authErrorMessage("signUp", { status: 500, message: "Database error saving new user" }), "Something went wrong on our side. Try again in a moment.");
  assert.equal(authErrorMessage("signUp", { status: 400, message: "x" }), "Couldn't create your account. Try again.");
});

test("the mail failure is read from the message ONLY on a 5xx: the same words on a 4xx are not claimed to be the mail", () => {
  assert.equal(authErrorMessage("signUp", { status: 400, message: "Error sending confirmation email" }), "Couldn't create your account. Try again.");
  assert.equal(authErrorMessage("signUp", { status: 503, message: "Error sending confirmation email" }), "We couldn't send your confirmation email. Try again in a moment.");
  assert.equal(authErrorMessage("signUp", { message: "Error sending confirmation email" }), "Couldn't create your account. Try again.", "no status, no claim");
});

test("rate limits are one sentence on every screen, by code or by 429", () => {
  for (const ctx of CTX) {
    assert.equal(authErrorMessage(ctx, { code: "over_email_send_rate_limit" }), C.rateLimited);
    assert.equal(authErrorMessage(ctx, { code: "over_request_rate_limit" }), C.rateLimited);
    assert.equal(authErrorMessage(ctx, { status: 429 }), C.rateLimited);
  }
});

test("no answer at all is the connection line on every screen, and is never taken for a refusal", () => {
  for (const ctx of CTX) {
    assert.equal(authErrorMessage(ctx, { name: "AuthRetryableFetchError", status: 0, message: "fetch failed" }), C.unreachable);
    assert.equal(authErrorMessage(ctx, { status: 0 }), C.unreachable);
  }
  assert.equal(isUnreachable({ name: "AuthRetryableFetchError" }), true);
  assert.equal(isUnreachable({ status: 400 }), false);
});

test("new password: the same password and a weak one have their own words; the rest is generic", () => {
  assert.equal(authErrorMessage("newPassword", { code: "same_password" }), "Your new password has to be different from your current one.");
  assert.equal(authErrorMessage("newPassword", { code: "weak_password" }), PASSWORD_SENTENCE);
  assert.equal(authErrorMessage("newPassword", { status: 422, message: "x" }), "Couldn't set your new password. Try again.");
});

test("the original goes to the console: context, status, code, name and GoTrue's own message; routine refusals are not logged; no address or password can be in it", () => {
  const lines = [];
  logAuthError("signUp", { message: "Error sending confirmation email", status: 500, code: "unexpected_failure", name: "AuthApiError" }, (l) => lines.push(l));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^\[auth\] signUp refused: status=500 code=unexpected_failure name=AuthApiError message="Error sending confirmation email"$/);
  logAuthError("signIn", { code: "invalid_credentials", status: 400, message: "Invalid login credentials" }, (l) => lines.push(l));
  logAuthError("signIn", { code: "email_not_confirmed", status: 400 }, (l) => lines.push(l));
  logAuthError("signIn", null, (l) => lines.push(l));
  assert.equal(lines.length, 1, "a wrong password is not an incident");
  assert.equal(isRoutine({ code: "invalid_credentials" }), true);
  assert.equal(isRoutine({ code: "unexpected_failure" }), false);
  logAuthError("resend", { status: 429, code: "over_email_send_rate_limit", message: "x" }, (l) => lines.push(l));
  assert.equal(lines.length, 2);
  // The function takes no address and no password at all.
  assert.equal(logAuthError.length <= 3, true);
});

test("WIRING: every refusal in the auth actions goes through failure(); no raw error text is returned from them", () => {
  const a = read("../app/(auth)/actions.ts").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual([...a.matchAll(/failure\("(\w+)", error\)/g)].map((m) => m[1]), ["signIn", "signUp", "resend", "newPassword"]);
  assert.doesNotMatch(a, /\berror\.message\b|\bmessage\(error\)/);
  assert.match(a, /function failure\(context: AuthContext, error: AuthFailure\): string \{\s*logAuthError\(context, error\);\s*return authErrorMessage\(context, error\);/);
  // The other places a person reads an auth refusal are already ours: the reset flow's codes and sentences, the OAuth line, the change-password codes.
  for (const f of ["../lib/change-password.ts", "../lib/auth/reset.ts", "../lib/auth/oauth.ts"]) assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""), /return \{[^}]*error: [a-z]+\.message/);
});

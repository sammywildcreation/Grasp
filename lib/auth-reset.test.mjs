/**
 * Password reset (11 Nov 2026). The rule under test: a request answers the same for an address with an account and one without, and the
 * parts of the flow that protect the person (the token is spent on submit, other sessions end) are pinned.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { requestPasswordReset, looksLikeEmail, resetCopy } from "./auth/reset.ts";

const client = (result) => ({ auth: { resetPasswordForEmail: async () => (typeof result === "function" ? result() : result) } });
const lines = [];
const log = (l) => lines.push(l);

test("an address with an account and one without get the IDENTICAL answer", async () => {
  // Supabase answers "ok" for both (it sends nothing for an unknown address).
  const real = await requestPasswordReset(client({ error: null }), "real@example.com", log);
  const unknown = await requestPasswordReset(client({ error: null }), "nobody@example.com", log);
  assert.equal(real, "sent");
  assert.deepEqual(real, unknown);
});

test("every answer auth gives that could depend on the account reads the same: the rate limit, a refusal, a sending failure", async () => {
  for (const error of [
    { name: "AuthApiError", status: 429, message: "For security purposes, you can only request this after 52 seconds." },
    { name: "AuthApiError", status: 400, message: "Email rate limit exceeded" },
    { name: "AuthApiError", status: 500, message: "Error sending recovery email" },
  ]) {
    assert.equal(await requestPasswordReset(client({ error }), "real@example.com", log), "sent", error.message);
  }
});

test("a request that never reached Supabase is told apart, because it says nothing about the address", async () => {
  assert.equal(await requestPasswordReset(client({ error: { name: "AuthRetryableFetchError", status: 0, message: "fetch failed" } }), "a@b.co", log), "unreachable");
  assert.equal(await requestPasswordReset(client(() => { throw new Error("boom"); }), "a@b.co", log), "unreachable");
});

test("a typo is the same answer and nothing is sent", async () => {
  let called = 0;
  const c = { auth: { resetPasswordForEmail: async () => { called++; return { error: null }; } } };
  assert.equal(await requestPasswordReset(c, "not an email", log), "sent");
  assert.equal(await requestPasswordReset(c, "", log), "sent");
  assert.equal(called, 0);
  assert.ok(looksLikeEmail("a@b.co") && !looksLikeEmail("a@b") && !looksLikeEmail("a b@c.de"));
});

test("the address is trimmed and lower-cased before it is used, and is never logged", async () => {
  let seen = "";
  const c = { auth: { resetPasswordForEmail: async (e) => { seen = e; return { error: { name: "AuthApiError", status: 500, message: "x" } }; } } };
  lines.length = 0;
  await requestPasswordReset(c, "  Sam@Example.COM ", log);
  assert.equal(seen, "sam@example.com");
  assert.ok(lines.length === 1 && !/sam|example/i.test(lines[0]), "the log line holds no address");
});

test("the confirmation says one thing and claims nothing about the account", () => {
  assert.match(resetCopy.sentBody, /^If that address has an account, a link is on its way\.$/);
  assert.doesNotMatch(resetCopy.sentTitle + resetCopy.sentBody + resetCopy.sentHint, /we sent|sent you|no account|not found|doesn't exist/i);
});

test("the expired screen does not blame the reader and does not promise a duration it cannot keep", () => {
  assert.doesNotMatch(resetCopy.expiredBody, /30 minutes|you (waited|took|clicked)/i);
});

const actions = readFileSync(new URL("../app/(auth)/actions.ts", import.meta.url), "utf8");
const sb = (name) => actions.slice(actions.indexOf(`export async function ${name}`));

test("the token is spent when the new password is SUBMITTED, never when the page loads (an email scanner must not use it up)", () => {
  const page = readFileSync(new URL("../app/(auth)/reset-password/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /verifyOtp|getUser|createClient/);
  assert.match(sb("setNewPassword"), /verifyOtp\(\{ token_hash: tokenHash, type: "recovery" \}\)/);
});

test("setting the password ends every OTHER session, and only after the password was accepted", () => {
  const body = sb("setNewPassword");
  assert.ok(body.indexOf("updateUser") < body.indexOf('signOut({ scope: "others" })'));
  assert.match(body, /redirect\("\/home"\)/);
});

test("a refused password after a spent token keeps the session and stops sending the token", () => {
  const body = sb("setNewPassword");
  assert.match(body, /recovered: recovered \? true : undefined/);
  const form = readFileSync(new URL("../components/ResetPasswordForm.tsx", import.meta.url), "utf8");
  assert.match(form, /state\?\.recovered \? null : <input type="hidden" name="token_hash"/);
});

test("both reset pages are reachable signed out, and Login's 'Forgot Password?' is a real link", () => {
  const proxy = readFileSync(new URL("./supabase/proxy.ts", import.meta.url), "utf8");
  assert.match(proxy, /"\/forgot-password", "\/reset-password"/);
  const form = readFileSync(new URL("../components/AuthForm.tsx", import.meta.url), "utf8");
  assert.match(form, /<Link href="\/forgot-password"[^>]*>\s*\{authCopy\.login\.forgot\}/);
});

test("the reset email goes through Supabase Auth, the signup code's path, and no other mail path exists", () => {
  assert.match(readFileSync(new URL("./auth/reset.ts", import.meta.url), "utf8"), /auth\.resetPasswordForEmail/);
  assert.doesNotMatch(actions, /resend\.com|nodemailer|fetch\(/i);
});

test("Apple sign-in and the Share button are removed (Sam, 11 Nov 2026)", () => {
  const social = readFileSync(new URL("../components/SocialButtons.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(social, /<button[\s\S]*apple/i);
  const messages = readFileSync(new URL("./auth/messages.ts", import.meta.url), "utf8");
  assert.doesNotMatch(messages, /Sign (in|up) with Apple/);
  const body = readFileSync(new URL("../components/SourceBody.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(body, /<button[\s\S]{0,200}Share\s*<\/button>|share-08/);
});

test("a link that does not verify shows the expired screen, a visit with no token does too, and a mismatch is stopped before anything is spent", () => {
  const body = sb("setNewPassword");
  assert.match(body, /if \(password !== confirm\) return \{ error: "mismatch"/);
  assert.ok(body.indexOf("password !== confirm") < body.indexOf("verifyOtp"), "the token is not spent on a typo");
  assert.match(body, /verifyOtp\([^)]*\);\s*\/\/[^\n]*\n[^\n]*\n?\s*if \(error\) return \{ error: "expired" \};|if \(error\) return \{ error: "expired" \};\s*recovered = true;/);
  const form = readFileSync(new URL("../components/ResetPasswordForm.tsx", import.meta.url), "utf8");
  assert.match(form, /if \(state\?\.error === "expired"\) return <RequestResetForm expired \/>;/);
  const page = readFileSync(new URL("../app/(auth)/reset-password/page.tsx", import.meta.url), "utf8");
  assert.match(page, /\{token \? <ResetPasswordForm tokenHash=\{token\} \/> : <RequestResetForm expired \/>\}/);
});

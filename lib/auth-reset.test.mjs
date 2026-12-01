/**
 * Password reset by code (12 Nov 2026; it was a link on 11 Nov). The rule under test: a request AND a code check answer the same for an
 * address with an account and one without, and the parts that protect the person (a code is single-use, other sessions end, the
 * password step needs the session the code opened) are pinned.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { checkResetCode, requestPasswordReset, looksLikeEmail, resetCopy } from "./auth/reset.ts";
import { AuthField } from "../components/AuthField.tsx";

const client = (result) => ({ auth: { resetPasswordForEmail: async () => (typeof result === "function" ? result() : result) } });
const lines = [];
const log = (l) => lines.push(l);
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

/** A stand-in for GoTrue's recovery codes: one issued code per address, spent by the first success. It models the documented behaviour; it is not GoTrue. */
function fakeCodes(issued) {
  const live = new Map(Object.entries(issued));
  return {
    calls: [],
    auth: {
      async verifyOtp(args) {
        this.calls?.push?.(args);
        const ok = args.type === "recovery" && live.get(args.email) === args.token;
        if (!ok) return { error: { name: "AuthApiError", status: 403, message: "Token has expired or is invalid" } };
        live.delete(args.email); // spent
        return { error: null };
      },
    },
  };
}

test("an address with an account and one without get the IDENTICAL answer to a request", async () => {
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

test("THE CODE: the right code is accepted, once; a used code fails like a wrong one", async () => {
  const c = fakeCodes({ "sam@example.com": "123456" });
  assert.equal(await checkResetCode(c, "sam@example.com", "123456"), "ok");
  assert.equal(await checkResetCode(c, "sam@example.com", "123456"), "invalid", "a USED code cannot be used again");
  const wrong = fakeCodes({ "sam@example.com": "123456" });
  assert.equal(await checkResetCode(wrong, "sam@example.com", "654321"), "invalid");
});

test("THE CODE: a code for an address with no account answers exactly as a wrong code for a real one does", async () => {
  const c = fakeCodes({ "real@example.com": "123456" });
  const unknown = await checkResetCode(c, "nobody@example.com", "123456");
  const wrongForReal = await checkResetCode(c, "real@example.com", "000000");
  assert.equal(unknown, "invalid");
  assert.deepEqual(unknown, wrongForReal);
  // ...and the action turns both into the same state for the screen.
  const actions = read("../app/(auth)/actions.ts");
  const body = actions.slice(actions.indexOf("export async function verifyResetCode"), actions.indexOf("export type NewPasswordState"));
  assert.match(body, /outcome === "invalid" \? "invalid"/);
});

test("THE CODE: expired is the same answer (the server cannot tell), and nothing malformed reaches the server", async () => {
  const expired = { auth: { verifyOtp: async () => ({ error: { name: "AuthApiError", status: 403, code: "otp_expired", message: "Token has expired or is invalid" } }) } };
  assert.equal(await checkResetCode(expired, "a@b.co", "123456"), "invalid");
  let called = 0;
  const spy = { auth: { verifyOtp: async () => { called++; return { error: null }; } } };
  for (const bad of ["", "12345", "1234567", "12345a", "abcdef"]) assert.equal(await checkResetCode(spy, "a@b.co", bad), "invalid", bad);
  assert.equal(await checkResetCode(spy, "not an email", "123456"), "invalid");
  assert.equal(called, 0);
});

test("THE CODE: spaces from a pasted code are ignored, the address is normalised, the type is recovery", async () => {
  const seen = [];
  const spy = { auth: { verifyOtp: async (a) => { seen.push(a); return { error: null }; } } };
  assert.equal(await checkResetCode(spy, "  Sam@Example.COM ", " 123 456 "), "ok");
  assert.deepEqual(seen, [{ email: "sam@example.com", token: "123456", type: "recovery" }]);
});

test("THE CODE: a request that never reached Supabase is not called a wrong code", async () => {
  assert.equal(await checkResetCode({ auth: { verifyOtp: async () => ({ error: { name: "AuthRetryableFetchError", status: 0, message: "fetch failed" } }) } }, "a@b.co", "123456"), "unreachable");
  assert.equal(await checkResetCode({ auth: { verifyOtp: async () => { throw new Error("boom"); } } }, "a@b.co", "123456"), "unreachable");
});

test("the code screen says one thing for every address and claims nothing about the account", () => {
  assert.match(resetCopy.codeBody, /^If that address has an account, a 6-digit code is on its way\./);
  assert.match(resetCopy.codeResent, /^If that address has an account, /);
  assert.doesNotMatch(Object.values(resetCopy).join(" "), /we sent you|no account|not found|doesn't exist|30 minutes|10 minutes/i);
});

test("a wrong, expired or used code is said honestly and without blaming the reader", () => {
  assert.equal(resetCopy.codeWrong, "That code isn't right, or it has expired.");
  assert.doesNotMatch(resetCopy.codeWrong + resetCopy.timedOut, /you (waited|took|typed|entered|made|should have)|your fault|mistake/i);
});

const actions = read("../app/(auth)/actions.ts");
const sb = (name) => actions.slice(actions.indexOf(`export async function ${name}`));

test("the new-password step needs the session the code opened, and a mismatch stops before anything is asked of the server", () => {
  const body = sb("setNewPassword");
  assert.ok(body.indexOf("password !== confirm") < body.indexOf("createClient"));
  assert.ok(body.indexOf("getUser") < body.indexOf("updateUser"));
  assert.match(body, /if \(!data\.user\) return \{ error: "timed_out" \}/);
  assert.doesNotMatch(body, /token_hash|verifyOtp/, "no second way in: the code is checked in one place");
});

test("setting the password ends every OTHER session, and only after the password was accepted", () => {
  const body = sb("setNewPassword");
  assert.ok(body.indexOf("updateUser") < body.indexOf('signOut({ scope: "others" })'));
  assert.match(body, /redirect\("\/home"\)/);
});

test("the code is checked in ONE place and it is a recovery code", () => {
  assert.equal((actions.match(/checkResetCode\(/g) ?? []).length, 1);
  assert.match(read("./auth/reset.ts"), /type: "recovery"/);
});

test("the reset screens REUSE the signup code input and write no second one", () => {
  const flow = read("../components/ForgotPasswordFlow.tsx");
  assert.match(flow, /import \{ OtpForm \} from "\.\/OtpForm"/);
  assert.match(flow, /<OtpForm[\s\S]*verifyAction=\{verifyResetCode\}/);
  for (const f of ["RequestResetForm", "ResetPasswordForm", "ForgotPasswordFlow"]) assert.doesNotMatch(read(`../components/${f}.tsx`), /inputMode="numeric"/, f);
  // CHANGED ON PURPOSE (1 Dec 2026): the new-password boxes carry the password cap (`PASSWORD_MAX`), and nothing else here is a length.
  assert.deepEqual([...read("../components/ResetPasswordForm.tsx").matchAll(/maxLength=\{([^}]*)\}/g)].map((m) => m[1]), ["PASSWORD_MAX", "PASSWORD_MAX"]);
  // signup still uses it, unchanged in what it calls by default.
  assert.match(read("../components/OtpForm.tsx"), /verifyAction = verifyOtp,\s*resendAction = resendOtp/);
});

test("the address is not put in the URL, and the code screen follows ANY accepted request", () => {
  const flow = read("../components/ForgotPasswordFlow.tsx");
  assert.doesNotMatch(flow, /useSearchParams|router|\?email=/);
  const req = read("../components/RequestResetForm.tsx");
  assert.match(req, /if \(result\?\.sent\) onSent\(/);
  assert.match(sb("requestReset"), /outcome === "sent" \? \{ sent: true, email \}/);
});

test("'Resend code' sends the address (an empty form sent nothing to resend to)", () => {
  const otp = read("../components/OtpForm.tsx");
  assert.match(otp, /fd\.set\("email", email\)/);
  assert.doesNotMatch(otp, /resend\(new FormData\(\)\)/);
});

test("an old emailed link lands on the start of the flow, and both pages are reachable signed out", () => {
  assert.match(read("../app/(auth)/reset-password/page.tsx"), /redirect\("\/forgot-password"\)/);
  assert.match(read("./supabase/proxy.ts"), /"\/forgot-password", "\/reset-password"/);
  assert.match(read("../components/AuthForm.tsx"), /<Link href="\/forgot-password"[^>]*>\s*\{authCopy\.login\.forgot\}/);
});

test("the reset code goes through Supabase Auth, the signup code's path, and no other mail path exists", () => {
  assert.match(read("./auth/reset.ts"), /auth\.resetPasswordForEmail/);
  assert.doesNotMatch(actions, /resend\.com|nodemailer|fetch\(/i);
});

test("Apple sign-in and the Share button stay removed (Sam, 11 Nov 2026)", () => {
  assert.doesNotMatch(read("../components/SocialButtons.tsx"), /<button[\s\S]*apple/i);
  assert.doesNotMatch(read("./auth/messages.ts"), /Sign (in|up) with Apple/);
  assert.doesNotMatch(read("../components/SourceBody.tsx"), /<button[\s\S]{0,200}Share\s*<\/button>|share-08/);
});

// ---- show / hide on every password field ----

const field = (props = {}) => renderToStaticMarkup(React.createElement(AuthField, { label: "Password", name: "p", type: "password", icon: "square-lock-02", ...props }));

test("a password field is HIDDEN by default and its control says so in words, to the eye and to a screen reader", () => {
  const html = field();
  assert.match(html, /<input[^>]*type="password"/);
  assert.match(html, /<button[^>]*aria-pressed="false"/);
  assert.match(html, /aria-label="Show password"/);
  assert.match(html, />Show<\/button>|Show<\/button>/);
  assert.doesNotMatch(html, /Hide/);
});

test("the control is a real button, named, tied to its field, and visibly focusable", () => {
  const html = field();
  assert.match(html, /<button type="button"/);
  assert.match(html, /aria-controls="[^"]+"/);
  const id = html.match(/<input[^>]*id="([^"]+)"/)[1];
  assert.ok(html.includes(`aria-controls="${id}"`), "it controls THIS input");
  assert.match(html, /focus-visible:ring-2/);
  assert.match(html, /min-h-11/, "44px target on a phone");
});

test("a text field has no control at all", () => {
  assert.doesNotMatch(field({ type: "text" }), /<button/);
});

test("EVERY password field in the product goes through the one control (sign-in, register, new password), none is a bare input", () => {
  const files = ["AuthForm", "ResetPasswordForm"].map((f) => read(`../components/${f}.tsx`));
  assert.equal((files[0].match(/type="password"/g) ?? []).length, 2, "sign-in/register: password and confirm");
  assert.equal((files[1].match(/type="password"/g) ?? []).length, 2, "new password: password and confirm");
  for (const f of ["AuthForm", "ResetPasswordForm", "RequestResetForm", "OtpForm", "ForgotPasswordFlow"]) {
    assert.doesNotMatch(read(`../components/${f}.tsx`), /<input[^>]*type="password"/, `${f} has a bare password input`);
  }
  assert.equal((files[0].match(/<AuthField/g) ?? []).length, 4);
});

test("the toggle's state follows the click (source): Hide while visible, aria-pressed follows", () => {
  const src = read("../components/AuthField.tsx");
  assert.match(src, /aria-pressed=\{revealed\}/);
  assert.match(src, /revealed \? "Hide" : "Show"/);
  assert.match(src, /revealed \? "Hide password" : "Show password"/);
  assert.match(src, /const inputType = isPassword && revealed \? "text" : type/);
  assert.match(src, /useState\(false\)/, "hidden by default");
});

test("the flow's wiring: ok means verified, a typed mismatch is refused, an unreachable request is not 'sent', a lost session restarts", () => {
  assert.match(sb("setNewPassword"), /if \(password !== confirm\) return \{ error: "mismatch" \};/);
  assert.match(sb("verifyResetCode"), /if \(outcome === "ok"\) return \{ verified: true \};/);
  assert.match(sb("requestReset"), /\{ sent: true, email \} : \{ error: "unreachable" \}/);
  assert.match(sb("resendResetCode"), /\{ sent: true \} : \{ error: resetCopy\.unreachable \}/);
  const otp = read("../components/OtpForm.tsx");
  assert.match(otp, /if \(result\?\.verified\) onVerified\?\.\(\);/);
  assert.match(otp, /\(!\(invalid \|\| otherError\) \|\| resendWhenInvalid\)/);
  assert.match(otp, /\{resent\?\.sent && copy\?\.resent \? \(/);
  const flow = read("../components/ForgotPasswordFlow.tsx");
  assert.match(flow, /onVerified=\{\(\) => setVerified\(true\)\}/);
  assert.match(flow, /resendWhenInvalid\s*\n/);
  assert.match(read("../components/ResetPasswordForm.tsx"), /if \(state\?\.error === "timed_out"\) \{/);
});

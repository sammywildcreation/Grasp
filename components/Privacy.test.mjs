import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivacySettings } from "./PrivacySettings.tsx";
import { AuthField } from "./AuthField.tsx";
import { PasswordChecklist } from "./PasswordChecklist.tsx";
import { OtpForm } from "./OtpForm.tsx";
import { CHANGE_PASSWORD_COPY as C } from "../lib/change-password.ts";
import { PASSWORD_SENTENCE, passwordOk } from "../lib/password-rules.ts";
import { authCopy } from "../lib/auth/messages.ts";
import { resetCopy } from "../lib/auth/reset.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const render = (preview, extra = {}) => renderToStaticMarkup(createElement(PrivacySettings, { fixture: true, hasPassword: true, preview, ...extra }));
const filled = { open: true, current: "Current1", next: "Newpass123", confirm: "Newpass123" };

test("the landing is the Change Password row as drawn: title, line, masked dots and an Edit button, and nothing else", () => {
  const h = render();
  assert.match(h, /<h2[^>]*>Privacy &amp; Security<\/h2>/);
  assert.match(h, /<h3[^>]*>Change Password<\/h3>/);
  assert.match(h, /Update password for enhanced account security\./);
  assert.match(h, /data-password-dots[^>]*>••••••••••</);
  assert.match(h, />Edit<\/button>/);
  assert.doesNotMatch(h, /<form|<input/);
  assert.equal((h.match(/<h3/g) ?? []).length, 1, "ONE row: Delete Account is slice four");
});

test("DELETE ACCOUNT IS NOT BUILT, not even disabled: no such word, no delete control, in the section or its page", () => {
  for (const f of ["./PrivacySettings.tsx", "../app/(app)/settings/privacy/page.tsx", "./PasswordChecklist.tsx"]) {
    assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\//g, ""), /Delete Account|deleteAccount|delete-02|trash/i, f);
  }
  assert.doesNotMatch(render(), /Delete/);
  assert.doesNotMatch(render(filled), /Delete/);
});

test("an account with NO password sees ONE sentence where the row would be, with the link, and no form and no Current Password field", () => {
  const h = render({}, { hasPassword: false });
  assert.match(h, /data-google-only/);
  assert.match(h, /You sign in with Google, so there&#x27;s no password to change\. You can set one from the sign-in page using <a [^>]*href="\/forgot-password"[^>]*>Forgot password<\/a>\./);
  assert.doesNotMatch(h, />Edit<\/button>|data-password-dots|<form|<input|Current Password|Set a password/);
  // "forgot" appears only as the name of the button being pointed at, never in the sentence's own words
  assert.equal((h.match(/forgot/gi) ?? []).length, 2, "the link's address and its label, nothing else");
  assert.doesNotMatch(read("./PrivacySettings.tsx").replace(/\/\*[\s\S]*?\*\//g, ""), /Set a password|setPassword/i);
});

test("when the database cannot say, the section says so and shows NO form and no sentence about Google: it never guesses", () => {
  const h = render({}, { hasPassword: null });
  assert.match(h, /data-password-unknown/);
  assert.match(h, /Couldn&#x27;t check how you sign in\. Reload the page to try again\./);
  assert.match(h, /data-inline-error/);
  assert.doesNotMatch(h, /<form|<input|Current Password|>Edit<\/button>|data-password-dots|Google|data-google-only/);
});

test("an account WITH a password is the row as built, whatever else is true", () => {
  const h = render({}, { hasPassword: true });
  assert.match(h, />Edit<\/button>/);
  assert.doesNotMatch(h, /data-google-only|data-password-unknown/);
});

test("the form: Current, New and Confirm, each a password field with the show/hide control auth uses, then the rules, Discard and Save Changes", () => {
  const h = render({ open: true });
  assert.match(h, /data-password-form/);
  const labels = [...h.matchAll(/<label[^>]*>([^<]*)</g)].map((m) => m[1]);
  assert.deepEqual(labels, ["Current Password", "New Password", "Confirm New Password"]);
  assert.equal((h.match(/type="password"/g) ?? []).length, 3);
  assert.equal((h.match(/aria-label="Show password"/g) ?? []).length, 3, "show/hide on EVERY field, hidden by default");
  assert.equal((h.match(/aria-pressed="false"/g) ?? []).length, 3);
  assert.match(h, /autoComplete="current-password"|autocomplete="current-password"/i);
  assert.equal((h.match(/autocomplete="new-password"/gi) ?? []).length, 2);
  assert.match(h, /Must contain at least:/);
  assert.match(h, />Discard<\/button>/);
  assert.match(h, />Save Changes<\/button>/);
  assert.doesNotMatch(h, />Edit<\/button>/, "the row's Edit gives way to the form");
});

test("the new password boxes take at most 72 characters; the current one is never capped (an old password may be anything)", () => {
  const h = render({ open: true });
  const boxes = [...h.matchAll(/<input[^>]*name="(\w+)"[^>]*>/g)].map((m) => [m[1], /maxLength="72"|maxlength="72"/i.test(m[0])]);
  assert.deepEqual(boxes, [["currentPassword", false], ["newPassword", true], ["confirmPassword", true]]);
});

test("Save Changes is off until the current password is typed, the new one meets every rule and the confirmation matches", () => {
  const save = (h) => /<button[^>]*type="submit"[^>]*>/.exec(h)[0];
  const off = /\sdisabled=""/;
  assert.match(save(render({ open: true })), off);
  assert.doesNotMatch(save(render(filled)), off);
  assert.match(save(render({ ...filled, current: "" })), off, "no current password");
  assert.match(save(render({ ...filled, next: "newpass123", confirm: "newpass123" })), off, "no uppercase");
  assert.match(save(render({ ...filled, confirm: "Newpass124" })), off, "does not match");
  assert.match(save(render({ ...filled, next: "Short1a", confirm: "Short1a" })), off, "7 characters");
});

test("a mismatch is said under the confirmation, and the box takes the error border", () => {
  const h = render({ ...filled, confirm: "Newpass124" });
  assert.match(h, /data-mismatch[^>]*>The new passwords don&#x27;t match\./);
  assert.match(h, /aria-invalid="true"[^>]*name="confirmPassword"|name="confirmPassword"[^>]*aria-invalid="true"/);
  assert.doesNotMatch(render(filled), /data-mismatch/);
  assert.doesNotMatch(render({ ...filled, confirm: "" }), /data-mismatch/, "an empty confirmation is not yet a mismatch");
});

test("THE ERROR TREATMENT: a wrong current password reads Sam's sentence in the inline error, and the current field is marked", () => {
  const h = render({ ...filled, current: "wrong", failure: C.wrongCurrent });
  assert.match(h, /data-inline-error[^>]*>[\s\S]*That isn&#x27;t your current password\./);
  assert.match(h, /role="alert"/);
  assert.match(h, /name="currentPassword"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*name="currentPassword"/);
  assert.doesNotMatch(render(filled), /data-inline-error/);
  // Only the current field is marked for it
  assert.doesNotMatch(h, /aria-invalid="true"[^>]*name="newPassword"|name="newPassword"[^>]*aria-invalid="true"/);
});

test("any other failure is shown in the same treatment but does not mark the current field", () => {
  const h = render({ ...filled, failure: C.unreachable });
  assert.match(h, /data-inline-error/);
  assert.doesNotMatch(h, /name="currentPassword"[^>]*aria-invalid/);
});

test("the success line says plainly that other devices were signed out", () => {
  const h = render({ saved: true });
  assert.match(h, /data-password-done/);
  assert.match(h, /Password changed\. You&#x27;ve been signed out on your other devices\./);
  assert.doesNotMatch(render(), /data-password-done/);
});

test("the checklist: four lines from the one rule, a bar that fills as rules are met, a state in words for every line", () => {
  const html = (pw) => renderToStaticMarkup(createElement(PasswordChecklist, { password: pw }));
  const h0 = html("");
  assert.equal((h0.match(/data-rule=/g) ?? []).length, 4);
  assert.equal((h0.match(/data-segment="on"/g) ?? []).length, 0);
  assert.equal((h0.match(/not met yet/g) ?? []).length, 4);
  const h2 = html("aB");
  assert.equal((h2.match(/data-segment="on"/g) ?? []).length, 2);
  assert.match(h2, /data-rule="upper" data-met="true"/);
  assert.match(h2, /data-rule="number" data-met="false"/);
  const h4 = html("Abcdefg1");
  assert.equal((h4.match(/data-segment="on"/g) ?? []).length, 4);
  assert.equal((h4.match(/\(met\)/g) ?? []).length, 4);
  assert.match(h4, /bg-state-success-base/, "all met: the bar is green");
  assert.match(html("a"), /bg-state-error-base/, "one met: red");
  assert.match(html("aB"), /bg-orange-500/, "some met: orange");
  assert.match(h0, /Must contain at least:/);
  assert.doesNotMatch(h0, /least;/, "the frame's stray semicolon is a colon");
});

test("the checklist holds no rule of its own", () => {
  const src = read("./PasswordChecklist.tsx");
  assert.doesNotMatch(src, /\[A-Z\]|\[a-z\]|\[0-9\]|>= ?8|\\d/);
  assert.match(src, /passwordStatus\(password\)/);
});

test("ONE RULE, THREE PLACES: register and reset check it on the server and the reset subtitle is the rule's own sentence", () => {
  const a = read("../app/(auth)/actions.ts");
  const signUp = a.slice(a.indexOf("export async function signUp"), a.indexOf("export async function verifyOtp"));
  assert.match(signUp, /if \(!passwordOk\(password\)\) return \{ error: PASSWORD_SENTENCE \}/);
  const set = a.slice(a.indexOf("export async function setNewPassword"), a.indexOf("export async function signInWithGoogle"));
  assert.match(set, /if \(!passwordOk\(password\)\) return \{ error: PASSWORD_SENTENCE \}/);
  assert.ok(set.indexOf("passwordOk") < set.indexOf("updateUser"), "refused before the server is asked");
  assert.ok(signUp.indexOf("passwordOk") < signUp.indexOf("auth.signUp"));
  const change = read("../lib/change-password.ts");
  assert.match(change, /passwordOk\(input\.next\)/);
  assert.equal(resetCopy.newBody, PASSWORD_SENTENCE);
  assert.doesNotMatch(read("../lib/auth/reset.ts"), /combining letters and numbers/);
  // Signing IN is never held to the rule: an existing password is whatever it is.
  const signIn = a.slice(a.indexOf("export async function signIn("), a.indexOf("export async function signUp"));
  assert.doesNotMatch(signIn, /passwordOk/);
  // No second copy of the rule's characters or length anywhere else in the app.
  for (const f of ["../lib/change-password.ts", "../components/PrivacySettings.tsx", "../app/(auth)/actions.ts", "./AuthForm.tsx", "./ResetPasswordForm.tsx"]) {
    assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\//g, ""), /\[A-Z\]|\[a-z\]|\[0-9\]/, f);
  }
});

test("the register and reset boxes for a new password carry the cap; sign-in does not", () => {
  const form = read("./AuthForm.tsx");
  assert.match(form, /maxLength=\{isLogin \? undefined : PASSWORD_MAX\}/);
  assert.match(form, /name="confirmPassword"[\s\S]*?maxLength=\{PASSWORD_MAX\}/);
});

test("THE SERVER ACTION: the email is the verified token's, never the form's; the layout is revalidated only on success", () => {
  const a = read("../app/(app)/actions.ts");
  const fn = a.slice(a.indexOf("export async function changeMyPassword"));
  assert.match(fn, /getClaims\(\)/);
  assert.match(fn, /email = typeof claims\?\.claims\?\.email === "string"/);
  assert.doesNotMatch(fn, /input\??\.email|formData/);
  assert.match(fn, /if \(result\.ok\) revalidatePath\("\/", "layout"\)/);
});

test("the page asks the DATABASE whether there is a password, on every visit, and sends a signed-out visitor to sign in", () => {
  const p = read("../app/(app)/settings/privacy/page.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(p, /supabase\.rpc\("current_user_has_password"\)/);
  assert.match(p, /passwordState\(data, error\)/);
  assert.match(p, /hasPassword=\{state === "unknown" \? null : state === "yes"\}/);
  assert.match(p, /if \(!claims\?\.claims\) redirect\("\/login"\);/);
  assert.ok(p.indexOf("redirect(") < p.indexOf(".rpc("), "a signed-out visitor is sent away before the question is asked");
  // Nothing caches the answer: the page reads cookies (so it is rendered per request) and exports no revalidate or static flag.
  assert.doesNotMatch(p, /export const (revalidate|dynamic)|unstable_cache|"use cache"/);
});

test("the six-digit-code screen says to check spam, on the signup code AND the reset code (one component serves both)", () => {
  assert.equal(authCopy.verify.spam, "Check your spam folder if it hasn't arrived.");
  const signup = renderToStaticMarkup(createElement(OtpForm, { email: "a@b.co" }));
  assert.match(signup, /data-spam-note[^>]*>Check your spam folder if it hasn&#x27;t arrived\./);
  const reset = renderToStaticMarkup(createElement(OtpForm, { email: "a@b.co", copy: { title: "Check your email", body: "x", wrong: "y" } }));
  assert.match(reset, /data-spam-note/);
  // Every screen that waits for a code is this component: the reset flow imports it, and nothing else draws six code boxes.
  assert.match(read("./ForgotPasswordFlow.tsx"), /<OtpForm/);
  for (const f of ["RequestResetForm", "ResetPasswordForm"]) assert.doesNotMatch(read(`./${f}.tsx`), /Digit \$\{/);
  assert.equal((read("./OtpForm.tsx").match(/data-spam-note/g) ?? []).length, 1);
});

// ---- closing the first mutation pass's gaps: behaviour a static render cannot reach is pinned at the source (and driven in the browser check)

test("the form's wiring: what is sent, what is reset, when the success line goes", () => {
  const s = read("./PrivacySettings.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(s, /const canSave = current !== "" && passwordOk\(next\) && confirm === next && !saving;/, "a second press while saving cannot send twice");
  assert.match(s, /await changeMyPassword\(\{ current, next, confirm \}\)/, "the three values, in their own fields");
  assert.match(s, /setDone\(result\.othersSignedOut \? C\.done : C\.doneOthersKept\)/, "the line claims other devices only when they really were signed out");
  assert.match(s, /function close\(\) \{\s*setOpen\(false\);\s*setCurrent\(""\);\s*setNext\(""\);\s*setConfirm\(""\);\s*setFailure\(null\);\s*setWrongCurrent\(false\);/, "Discard and success forget what was typed");
  assert.match(s, /setWrongCurrent\(result\.error === "wrong_current"\)/, "only a wrong current password marks the current field");
  assert.match(s, /setTimeout\(\(\) => setDone\(null\), 6000\)/);
  assert.match(s, /onClick=\{close\} disabled=\{saving\}/, "Discard is off while saving");
  assert.match(s, /<PasswordChecklist password=\{next\} \/>/, "the rules read the NEW password");
  assert.equal((s.match(/variant="settings"/g) ?? []).length, 3, "all three fields are the settings variant");
  assert.match(s, /current === "wrong" \? \{ ok: false, error: "wrong_current" \}/, "the fixture refuses the wrong password so the error can be seen");
});

test("the settings field is on the weak ground and takes the error border only when refused; the typed value reaches the handler", () => {
  const html = (invalid) => renderToStaticMarkup(createElement(AuthField, { variant: "settings", label: "L", name: "n", type: "password", icon: "square-lock-02", value: "", onChange: () => {}, invalid }));
  assert.match(html(true), /border-state-error-base/);
  assert.doesNotMatch(html(false), /border-state-error-base/);
  assert.match(html(false), /bg-bg-weak-50/);
  assert.match(html(true), /aria-invalid="true"/);
  assert.doesNotMatch(html(false), /aria-invalid/);
  assert.match(read("./AuthField.tsx"), /onChange: \(e: React\.ChangeEvent<HTMLInputElement>\) => onChange\?\.\(e\.target\.value\)/);
  // The auth variant is exactly what it was.
  const auth = renderToStaticMarkup(createElement(AuthField, { label: "L", name: "n", type: "password", icon: "square-lock-02" }));
  assert.match(auth, /rounded-10 border border-stroke-soft-200 bg-bg-white-0/);
});

test("the bar: filled segments carry the tone, empty ones the soft ground; a met rule has a check and an unmet one a cross", () => {
  const html = (pw) => renderToStaticMarkup(createElement(PasswordChecklist, { password: pw }));
  const two = html("aB");
  assert.equal((two.match(/data-segment="on" class="h-1 rounded-full bg-orange-500"/g) ?? []).length, 2);
  assert.equal((two.match(/data-segment="off" class="h-1 rounded-full bg-bg-soft-200"/g) ?? []).length, 2);
  assert.match(html(""), /cancel-01\.svg/);
  assert.doesNotMatch(html(""), /check\.svg/);
  assert.match(html("Abcdefg1"), /check\.svg/);
  assert.doesNotMatch(html("Abcdefg1"), /cancel-01\.svg/);
});

test("a zero counts as a number", () => {
  assert.equal(passwordOk("Abcdefg0"), true);
});

test("the name the page calls is the name the migration creates, and the migration is the exact boolean, empty path, signed-in only", () => {
  const sql = read("../supabase/migrations/20261201155207_current_user_has_password.sql");
  assert.match(sql, /create or replace function public\.current_user_has_password\(\)\s+returns boolean/);
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /from auth\.users u where u\.id = auth\.uid\(\)/);
  assert.match(sql, /coalesce\(\(select u\.encrypted_password <> ''/);
  assert.match(sql, /to authenticated;/);
  assert.match(read("../app/(app)/settings/privacy/page.tsx"), /current_user_has_password/);
});

/** The resend countdown (23 Nov 2026, Sam): 60 seconds, m:ss, sub-600, on the one component every "Resend code" link lives in. */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RESEND_COOLDOWN_SECONDS, cooldownEnds, formatCountdown, secondsLeft } from "./auth/resend-cooldown.ts";
import { authCopy } from "./auth/messages.ts";
import { OtpForm } from "../components/OtpForm.tsx";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const noop = async () => undefined;

test("the cooldown is 60 seconds, Supabase's own per-address window", () => {
  assert.equal(RESEND_COOLDOWN_SECONDS, 60);
  assert.equal(cooldownEnds(1_000), 61_000);
  assert.equal(cooldownEnds(1_000, 42), 43_000);
});

test("seconds left round UP, never go below zero, and are read from the instant, not counted down", () => {
  const ends = 100_000;
  assert.equal(secondsLeft(ends, 40_000), 60);
  assert.equal(secondsLeft(ends, 40_001), 60, "a part-second is still waited");
  assert.equal(secondsLeft(ends, 99_999), 1);
  assert.equal(secondsLeft(ends, 100_000), 0);
  assert.equal(secondsLeft(ends, 250_000), 0, "a tab that slept past the end reads zero, not negative");
  assert.equal(secondsLeft(ends, 40_000 + 18_000), 42, "after a stretch of throttled timers the answer is still right");
});

test("m:ss, as the frame draws it", () => {
  assert.equal(formatCountdown(42), "0:42");
  assert.equal(formatCountdown(60), "1:00");
  assert.equal(formatCountdown(9), "0:09");
  assert.equal(formatCountdown(0), "0:00");
  assert.equal(formatCountdown(-5), "0:00");
  assert.equal(formatCountdown(125), "2:05");
});

test("the sentence is the frame's", () => {
  assert.equal(authCopy.verify.resendIn("0:42"), "You can ask for a new code in 0:42");
});

const html = (props) => renderToStaticMarkup(createElement(OtpForm, { email: "sam@example.com", verifyAction: noop, resendAction: noop, ...props }));

test("on arrival the countdown replaces the link: a code was just sent", () => {
  const out = html({});
  assert.match(out, /data-resend-countdown/);
  assert.match(out, /You can ask for a new code in 1:00/);
  assert.doesNotMatch(out, /Resend code/, "no link to press while the server would refuse it");
  assert.doesNotMatch(out, /Didn&#x27;t get it\?/);
});

test("with no cooldown the link is exactly what it was", () => {
  const out = html({ cooldownSeconds: 0 });
  assert.match(out, /Didn&#x27;t get it\?/);
  assert.match(out, /Resend code/);
  assert.doesNotMatch(out, /data-resend-countdown|You can ask for a new code/);
});

test("the line is text/sub-600, never the frame's soft-400 (2.63:1)", () => {
  const out = html({});
  const line = out.slice(out.indexOf("data-resend-countdown") - 60, out.indexOf("data-resend-countdown") + 40);
  assert.match(line, /text-text-sub-600/);
  assert.doesNotMatch(line, /soft-400|orange/);
});

test("a resend that went out restarts it; a REFUSAL does not (it is shown, and the link stays)", () => {
  const src = read("../components/OtpForm.tsx");
  assert.match(src, /const result = await resendAction\(prev, formData\);\s*\n\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*if \(!result\?\.error\) \{\s*const t = Date\.now\(\);\s*setEndsAt\(cooldownEnds\(t, cooldownSeconds\)\);\s*setNow\(t\);\s*\}\s*return result;/);
  assert.match(src, /\{resent\?\.error \? \(\s*<p role="alert" className="text-small text-state-error-text">\s*\{resent\.error\}/, "a refusal is shown, not swallowed");
});

test("the clock is read again every second and when the tab comes back", () => {
  const src = read("../components/OtpForm.tsx");
  assert.match(src, /setInterval\(tick, 1000\)/);
  assert.match(src, /document\.addEventListener\("visibilitychange", tick\)/);
  assert.match(src, /document\.removeEventListener\("visibilitychange", tick\)/);
  assert.match(src, /clearInterval\(timer\)/);
  assert.match(src, /if \(!counting\) return;/, "no timer runs once the countdown is over");
});

test("every Resend code link is this one component, mounted three ways", () => {
  const files = ["../app/(auth)/verify/page.tsx", "../components/ForgotPasswordFlow.tsx", "../components/ResetFlowPreview.tsx"];
  for (const f of files) assert.match(read(f), /<OtpForm/, f);
  for (const f of ["../components/ForgotPasswordFlow.tsx", "../app/(auth)/verify/page.tsx", "../components/AuthForm.tsx", "../components/ResetPasswordForm.tsx"].filter((f) => { try { read(f); return true; } catch { return false; } }))
    assert.doesNotMatch(read(f), /authCopy\.verify\.resend|Resend code|<button[^>]*>\s*\{?[^<]*[Rr]esend/, `${f} has no resend link of its own`);
});

test("the line shows what is LEFT, read from the clock, not the starting figure", () => {
  assert.match(read("../components/OtpForm.tsx"), /authCopy\.verify\.resendIn\(formatCountdown\(left\)\)/);
  assert.match(read("../components/OtpForm.tsx"), /const left = secondsLeft\(endsAt, now\);/);
});

test("the style guide's reset previews keep showing the link (cooldown 0), and only 'counting' starts from the frame's 0:42", async () => {
  const { ResetFlowPreview } = await import("../components/ResetFlowPreview.tsx");
  const show = (stage) => renderToStaticMarkup(createElement(ResetFlowPreview, { stage }));
  for (const stage of ["code", "wrong", "refused"]) {
    assert.match(show(stage), /Resend code/, stage);
    assert.doesNotMatch(show(stage), /data-resend-countdown/, stage);
  }
  assert.match(show("counting"), /You can ask for a new code in 0:42/);
  assert.doesNotMatch(show("counting"), /Resend code/);
});

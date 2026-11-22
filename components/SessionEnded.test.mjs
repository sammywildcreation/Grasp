/**
 * "Session expired" (light 5647:8656, dark 5656:9025), built 22 Nov 2026: the sign-in screen says WHY a person was sent to it.
 *
 * The redirect is unchanged and still returns them to the page they were on. What these pin: the words are the frame's, the flag is set
 * only when a session existed and failed (not for a first visit and not after signing out), the page they wanted survives the screen,
 * and the proxy's redirect keeps its shape.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionEnded } from "./SessionEnded.tsx";
import { authCopy } from "../lib/auth/messages.ts";
import { SESSION_ENDED_PARAM, SESSION_ENDED_VALUE, hadSessionCookie, isSessionEnded, loginRedirectParams } from "../lib/auth/session-ended.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const apos = (s) => s.replace(/&#x27;/g, "'");
const html = (props = {}) => apos(renderToStaticMarkup(createElement(SessionEnded, props)));

// --- the words ------------------------------------------------------------------------------------------------------

test("the title and the button are the frame's; the description is Sam's of 22 Nov 2026, not the frame's", () => {
  // CHANGED ON PURPOSE (22 Nov 2026): the frame's description ("You were away long enough that we ended the session. Everything you had open is
  // saved.") promised two things that are not reliably true. Sam replaced it; the frame is not changed here (he updates Figma himself).
  assert.deepEqual(authCopy.sessionEnded, {
    title: "You've been signed out",
    body: "Sign in again and we'll take you back to where you were.",
    action: "Sign in again",
  });
  const out = html();
  assert.ok(out.includes("You've been signed out"));
  assert.ok(out.includes("Sign in again and we'll take you back to where you were."));
  assert.ok(out.includes(">Sign in again<"));
  assert.doesNotMatch(out, /away long enough|Everything you had open is saved/);
});

test("the screen is the frame's: a 52px badge, the Cal Sans page-title step, the body, one button; no new words, no hex", () => {
  const out = html();
  assert.match(out, /size-13 items-center justify-center rounded-full bg-bg-weak-50/, "the 52px badge, its disc from tokens (state/error/lighter inverts in dark)");
  assert.match(out, /text-state-error-base/);
  assert.match(out, /<h1 class="text-page-title font-display tracking-\[-0\.32px\] text-text-strong-950">/);
  assert.match(out, /<p class="text-body text-text-sub-600">/);
  assert.equal([...out.matchAll(/<a /g)].length, 1, "one control");
  assert.doesNotMatch(out, /#[0-9a-fA-F]{3,6}/);
});

test("the button is the dark primary the rest of the product uses, NOT the frame's orange (New source is the one orange button)", () => {
  const out = html();
  assert.match(out, /bg-bg-strong-950/);
  assert.match(out, /text-text-white-0/);
  assert.doesNotMatch(out, /bg-fill-primary|bg-orange/);
});

// --- the page they were on survives ---------------------------------------------------------------------------------

test("Sign in again goes to the form and keeps the page they were on", () => {
  assert.match(html({ next: "/sources/abc" }), /href="\/login\?next=%2Fsources%2Fabc"/);
  assert.match(html({ next: "/library?x=1" }), /href="\/login\?next=%2Flibrary%3Fx%3D1"/);
  assert.match(html({}), /href="\/login"/);
  assert.match(html({ next: undefined }), /href="\/login"/);
});

test("a `next` that could leave the site is never carried: only a path inside the app", () => {
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "evil", "", "/a\nb"]) {
    assert.match(html({ next: bad }), /href="\/login"/, JSON.stringify(bad));
  }
});

// --- when the flag is set -------------------------------------------------------------------------------------------

test("a Supabase auth cookie (whole or chunked) counts as a session that existed; nothing else does", () => {
  assert.equal(hadSessionCookie(["sb-abcdef-auth-token"]), true);
  assert.equal(hadSessionCookie(["sb-abcdef-auth-token.0", "sb-abcdef-auth-token.1"]), true);
  assert.equal(hadSessionCookie(["foo", "sb-abcdef-auth-token"]), true);
  assert.equal(hadSessionCookie(["sb-abcdef-auth-token-code-verifier"]), false, "the PKCE verifier is not a session");
  assert.equal(hadSessionCookie(["grasp-view", "NEXT_LOCALE"]), false);
  assert.equal(hadSessionCookie([]), false, "a first visit, or someone who signed out (that clears the cookie)");
  assert.equal(hadSessionCookie(new Set(["sb-x-auth-token"])), true, "any iterable");
});

test("the redirect keeps its `next` and gains the flag only when a session existed", () => {
  assert.deepEqual(loginRedirectParams("/sources/1", false), [["next", "/sources/1"]]);
  assert.deepEqual(loginRedirectParams("/sources/1", true), [["next", "/sources/1"], [SESSION_ENDED_PARAM, SESSION_ENDED_VALUE]]);
  assert.equal(isSessionEnded("ended"), true);
  for (const no of [undefined, "", "1", "true", ["ended"], null]) assert.equal(isSessionEnded(no), false, String(no));
});

// --- the wiring, pinned as source -----------------------------------------------------------------------------------

test("the proxy's redirect is the same redirect: /login, `next` set from the path, and the flag from the helper", () => {
  const proxy = read("../lib/supabase/proxy.ts").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.match(proxy, /if \(!user && !isPublic\(pathname\)\) \{\s*const redirect = request\.nextUrl\.clone\(\);\s*redirect\.pathname = "\/login";/);
  assert.match(proxy, /const ended = hadSessionCookie\(request\.cookies\.getAll\(\)\.map\(\(c\) => c\.name\)\);/);
  assert.match(proxy, /for \(const \[key, value\] of loginRedirectParams\(pathname, ended\)\) redirect\.searchParams\.set\(key, value\);\s*return NextResponse\.redirect\(redirect\);/);
  // The other redirects are untouched: no flag on them.
  assert.equal([...proxy.matchAll(/loginRedirectParams/g)].length, 2, "the import and the one call");
});

test("the sign-in page shows the screen only for the flag, before the form, and only after the configuration check", () => {
  const page = read("../app/(auth)/login/page.tsx");
  const config = page.indexOf("isSupabaseConfigured()");
  const ended = page.indexOf("isSessionEnded(session)");
  const form = page.indexOf("<AuthForm");
  assert.ok(config > 0 && config < ended && ended < form);
  assert.match(page, /<SessionEnded next=\{typeof next === "string" \? next : undefined\} \/>/);
  assert.match(page, /\[SESSION_ENDED_PARAM\]: session/);
});

test("the sign-in form itself is as it was: the same props, with no new ones", () => {
  const page = read("../app/(auth)/login/page.tsx");
  assert.match(page, /<AuthForm\s+kind="login"\s+next=\{typeof next === "string" \? next : undefined\}\s+oauthFailed=\{oauth === FAILED_VALUE\}/);
});

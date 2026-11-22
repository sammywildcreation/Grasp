/**
 * Sign in with Google (12 Nov 2026) and the show/hide eye. What is pinned: every outcome of the round trip lands where it should (a
 * cancel says NOTHING; a failure says one honest line; nothing can send the browser off the site), the route and the button are the
 * ones the design needs, and the two states of the password toggle draw two different icons.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { callbackUrl, cleanFrom, finishOAuth, originFromHeaders, safeNext, oauthCopy, CALLBACK_PATH } from "./auth/oauth.ts";
import { AuthField, passwordToggleIcon } from "../components/AuthField.tsx";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const exchangeOk = () => {
  const calls = [];
  return { calls, fn: async (code) => (calls.push(code), { error: null }) };
};

// ---- where the browser goes next ----

test("a successful exchange lands on Home, the same place an email signup lands", async () => {
  const x = exchangeOk();
  const out = await finishOAuth({ code: "abc", from: "register" }, x.fn);
  assert.deepEqual(out, { path: "/home", outcome: "signed_in" });
  assert.deepEqual(x.calls, ["abc"], "the code is exchanged exactly once");
});

test("a page the person was bounced from is where they land, and only a path inside this app counts", async () => {
  assert.equal((await finishOAuth({ code: "c", next: "/library" }, exchangeOk().fn)).path, "/library");
  for (const evil of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "/ok\nHeader: x", ""]) {
    assert.equal((await finishOAuth({ code: "c", next: evil }, exchangeOk().fn)).path, "/home", `next=${JSON.stringify(evil)}`);
  }
});

test("CANCELLING at Google is not an error: back on the screen they started from, with nothing said", async () => {
  const x = exchangeOk();
  const login = await finishOAuth({ error: "access_denied", from: "login" }, x.fn);
  assert.deepEqual(login, { path: "/login", outcome: "cancelled" });
  assert.deepEqual(await finishOAuth({ error: "access_denied", from: "register" }, x.fn), { path: "/register", outcome: "cancelled" });
  assert.doesNotMatch(login.path, /oauth|error|fail/i, "no marker the screen could turn into a sentence");
  assert.deepEqual(x.calls, [], "nothing is exchanged for a cancelled sign-in");
  // The page they were bounced from is not lost by a cancel.
  assert.equal((await finishOAuth({ error: "access_denied", next: "/library" }, x.fn)).path, "/login?next=%2Flibrary");
});

test("any OTHER error is a failure and says so, on the screen the person was on", async () => {
  const x = exchangeOk();
  for (const error of ["server_error", "invalid_request", "unauthorized_client", "temporarily_unavailable"]) {
    assert.deepEqual(await finishOAuth({ error, from: "register" }, x.fn), { path: "/register?oauth=failed", outcome: "failed" });
  }
  assert.deepEqual(x.calls, []);
});

test("a code that will not exchange (an error, or a throw) is a failure, never a half sign-in", async () => {
  assert.equal((await finishOAuth({ code: "bad" }, async () => ({ error: new Error("nope") }))).outcome, "failed");
  assert.equal((await finishOAuth({ code: "bad", from: "register" }, async () => { throw new Error("network"); })).path, "/register?oauth=failed");
});

test("opening the callback by hand, with neither a code nor an error, blames nobody", async () => {
  const x = exchangeOk();
  assert.deepEqual(await finishOAuth({}, x.fn), { path: "/login", outcome: "nothing" });
  assert.deepEqual(x.calls, []);
});

test("an error wins over a code: a response carrying both is not signed in", async () => {
  const x = exchangeOk();
  assert.equal((await finishOAuth({ code: "c", error: "access_denied" }, x.fn)).outcome, "cancelled");
  assert.deepEqual(x.calls, []);
});

// ---- the pieces ----

test("where the sign-in started is only ever login or register", () => {
  assert.equal(cleanFrom("register"), "register");
  for (const v of ["login", "", null, undefined, "admin", "../x", 5]) assert.equal(cleanFrom(v), "login");
});

test("the redirect URL carries the screen and the next page, and nothing else", () => {
  assert.equal(callbackUrl("http://localhost:3000", "login"), "http://localhost:3000/auth/callback?from=login");
  assert.equal(callbackUrl("https://app.example", "register", "/library"), "https://app.example/auth/callback?from=register&next=%2Flibrary");
  assert.equal(callbackUrl("http://localhost:3000", "login", "//evil.com"), "http://localhost:3000/auth/callback?from=login");
  assert.equal(CALLBACK_PATH, "/auth/callback");
});

test("the origin is the one the browser used, local over http and everything else over https unless a proxy says", () => {
  const h = (o) => (n) => o[n] ?? null;
  assert.equal(originFromHeaders(h({ host: "localhost:3000" })), "http://localhost:3000");
  assert.equal(originFromHeaders(h({ host: "grasp.app" })), "https://grasp.app");
  assert.equal(originFromHeaders(h({ host: "internal:3000", "x-forwarded-host": "grasp.app", "x-forwarded-proto": "https" })), "https://grasp.app");
  assert.equal(originFromHeaders(h({ host: "grasp.app", "x-forwarded-proto": "https, http" })), "https://grasp.app");
  assert.equal(safeNext("/a/b?c=1"), "/a/b?c=1");
});

test("the failure line is one honest sentence and names no account, address or cause", () => {
  assert.match(oauthCopy.failed, /Google sign-in didn't finish/);
  assert.doesNotMatch(oauthCopy.failed, /error|invalid|denied|@/i);
});

// ---- the button, the route, the wiring ----

test("the Google button is live: its own form posting the action, never disabled, never 'not configured', and Apple stays removed", () => {
  const src = read("../components/SocialButtons.tsx");
  assert.match(src, /<form action=\{signInWithGoogle\}/);
  assert.match(src, /type="submit"/);
  assert.doesNotMatch(src, /Not configured/i);
  assert.doesNotMatch(src, /<button[^>]*\bdisabled(?!=\{pending\})/, "only disabled while the round trip starts");
  assert.doesNotMatch(src.replace(/\/\*\*[\s\S]*?\*\//, ""), /apple/i, "no Apple button anywhere in the code (the comment says why)");
  assert.match(read("../components/AuthForm.tsx"), /<\/form>[\s\S]*<SocialButtons/, "rendered after the email form, not inside it");
  assert.ok(existsSync(new URL("../public/brand/google.svg", import.meta.url)));
});

test("the button tells the action which screen it was pressed on, and the page to return to", () => {
  const src = read("../components/SocialButtons.tsx");
  assert.match(src, /<input type="hidden" name="from" value=\{from\} \/>/);
  assert.match(src, /<input type="hidden" name="next" value=\{next\} \/>/);
  assert.match(read("../components/AuthForm.tsx"), /<SocialButtons[^>]*from=\{kind\}[^>]*next=\{next\}/);
});

test("the action starts the round trip with Google and comes back to the callback", () => {
  const src = read("../app/(auth)/actions.ts");
  assert.match(src, /signInWithOAuth\(\{ provider: "google", options: \{ redirectTo \} \}\)/);
  assert.match(src, /callbackUrl\(originFromHeaders/);
  assert.match(src, /if \(!url\) redirect\(`\/\$\{from\}\?\$\{FAILED_PARAM\}=\$\{FAILED_VALUE\}`\)/);
});

test("the callback route exists, swaps the code, is public, and never logs the code or the person", () => {
  const route = read("../app/auth/callback/route.ts");
  assert.match(route, /exchangeCodeForSession\(code\)/);
  assert.match(route, /finishOAuth\(/);
  const logged = route.split("\n").filter((l) => /console\./.test(l)).join("\n");
  assert.ok(logged.length > 0);
  assert.doesNotMatch(logged, /q\.get\("code"\)|session|\.user|email|token/i, "the log names outcomes, never the code, a session or a person");
  assert.match(read("../lib/supabase/proxy.ts"), /PUBLIC_PATHS = \[[^\]]*"\/auth\/callback"/, "a signed-out visitor must reach it");
});

test("both screens read ?oauth=failed and show the line only then", () => {
  for (const page of ["login", "register"]) assert.match(read(`../app/(auth)/${page}/page.tsx`), /oauthFailed=\{oauth === FAILED_VALUE\}/);
  const src = read("../components/SocialButtons.tsx");
  assert.match(src, /failed \? \(/);
  assert.match(src, /role="alert"/);
});

// ---- the eye ----

test("the two states of the password toggle draw DIFFERENT icons, and both files exist and differ", () => {
  const hidden = passwordToggleIcon(false);
  const shown = passwordToggleIcon(true);
  assert.notEqual(hidden, shown);
  assert.equal(hidden, "eye");
  assert.equal(shown, "eye-off");
  const a = read(`../public/icons/${hidden}.svg`);
  const b = read(`../public/icons/${shown}.svg`);
  assert.notEqual(a, b);
  assert.match(b, /fill="currentColor"/, "takes its colour from a token like every icon");
  assert.match(b, /d="M17\.8827 19\.2968/, "the path is the design system's eye-off-line, exported and not drawn here");
  assert.match(read("../components/Icon.tsx"), /\| "eye-off"/);
});

test("the control draws the icon for its state, and hidden-by-default still draws the plain eye", () => {
  assert.match(read("../components/AuthField.tsx"), /<Icon name=\{passwordToggleIcon\(revealed\)\}/);
  const html = renderToStaticMarkup(React.createElement(AuthField, { label: "Password", name: "p", type: "password", icon: "square-lock-02" }));
  assert.match(html, /url\(\/icons\/eye\.svg\)/);
  assert.doesNotMatch(html, /eye-off/);
});

// ---- 22 Nov 2026: the password form follows `next` through the same validator, not a second one ----

test("safeNext refuses every shape that could leave the site, and keeps every path inside the app", () => {
  // The open redirect that was found: signIn used to follow anything that merely started with "/".
  for (const bad of [
    "//evil.com",
    "//evil.com/path",
    "///evil.com",
    "/\\evil.com", // /\evil.com : browsers read the backslash as a slash
    "/\\/evil.com",
    "https://evil.com",
    "http://evil.com",
    "javascript:alert(1)",
    "data:text/html,x",
    "evil.com",
    "\\evil.com",
    "\\/evil.com",
    " //evil.com", // a leading space: not a path
    "/\t/evil.com", // a tab inside is dropped by the browser: it would read //evil.com
    "/\n/evil.com",
    "/\r/evil.com",
    "/\u0000/evil.com",
    "/\u001f/evil.com",
    "",
    "home",
    "?next=/x",
  ]) {
    assert.equal(safeNext(bad), undefined, JSON.stringify(bad));
  }
  for (const good of ["/", "/home", "/sources/abc-123", "/library?q=a b&x=1", "/sources/abc#page-3", "/a//b", "/%2f%2fevil.com"]) {
    assert.equal(safeNext(good), good, good);
  }
  for (const notAString of [undefined, null, 0, 1, true, {}, [], ["/home"], new File(["x"], "x")]) {
    assert.equal(safeNext(notAString), undefined, String(notAString));
  }
});

test("the password form's action follows `next` ONLY through safeNext, and lands on Home when it is refused", () => {
  const actions = readFileSync(new URL("../app/(auth)/actions.ts", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const signIn = actions.slice(actions.indexOf("export async function signIn("), actions.indexOf("export async function signUp("));
  assert.match(signIn, /const next = safeNext\(formData\.get\("next"\)\) \?\? "\/home";/);
  assert.match(signIn, /revalidatePath\("\/", "layout"\);\s*redirect\(next\);/);
  assert.doesNotMatch(signIn, /startsWith/, "no second validator");
  assert.match(actions, /import \{[^}]*\bsafeNext\b[^}]*\} from "@\/lib\/auth\/oauth";/);
  // Nothing else in the auth actions follows a caller-supplied path with its own rule.
  assert.doesNotMatch(actions, /\.startsWith\("\/"\)/);
});

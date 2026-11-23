/**
 * What a waiting screen says when its row is gone (22 Nov 2026, Sam's ruling): three messages for the watcher's four kinds, each true.
 *
 * Before this every kind showed "We couldn't reach the server", which is accurate of one. The mapping is in lib/lost.ts, the screens' use of it
 * is pinned in components/ConnectionLost.test.mjs, and the words each screen lands on are rendered below.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BACK, goneTitle, lostCopy, lostDestination, lostFromError, mostSpecific, SESSION_LOST_COPY } from "./lost.ts";
import { JWT_REJECTED_CODES, RowGoneError, isJwtRejected } from "./row-watcher.ts";
import { readFileSync } from "node:fs";
import { signInAgainHref } from "./auth/session-ended.ts";
import { authCopy } from "./auth/messages.ts";
import { CONNECTION_LOST_COPY } from "./connection.ts";
import { ConnectionLost } from "../components/ConnectionLost.tsx";
import { NOT_FOUND_COPY } from "../components/NotFoundContent.tsx";

const apos = (s) => s.replace(/&#x27;/g, "'");
const text = (h) => apos(h).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

// --- the mapping -----------------------------------------------------------------------------------------------------

test("the four kinds become three messages: deleted and missing are one, session is its own, unknown keeps the connection sentence", () => {
  assert.equal(lostFromError(new RowGoneError("deleted")), "gone");
  assert.equal(lostFromError(new RowGoneError("missing")), "gone", "the person does not care whether it can be PROVED deleted");
  assert.equal(lostFromError(new RowGoneError("session")), "session");
  assert.equal(lostFromError(new RowGoneError("unknown")), "unreachable");
});

test("a read that merely FAILED, or anything that is not a row-gone report, is the connection sentence: it is true of that case and only that one", () => {
  for (const e of [new Error("boom"), { code: "PGRST116" }, { code: "42501" }, { code: "PGRST302" }, { message: "JWT expired" }, { status: 401 }, "x", null, undefined, 0, new TypeError("Failed to fetch")])
    assert.equal(lostFromError(e), "unreachable", JSON.stringify(e) ?? String(e));
});

test("a read PostgREST refused for its token is the session ending, mapped on its DOCUMENTED CODE only (23 Nov 2026; this replaces the old pin that {code: PGRST301} was 'unreachable')", () => {
  // docs.postgrest.org "Errors": PGRST301 (401, JWT could not be decoded or is invalid), PGRST303 (401, JWT claims validation failed: where exp is checked).
  assert.deepEqual([...JWT_REJECTED_CODES], ["PGRST301", "PGRST303"]);
  for (const code of JWT_REJECTED_CODES) {
    const error = { code, message: "whatever the message says", details: null, hint: null };
    assert.equal(isJwtRejected(error), true, code);
    assert.equal(lostFromError(error), "session", code);
  }
  assert.equal(lostCopy("session", { thing: "quiz", back: "library" }).title, "You've been signed out.");
  assert.equal(isJwtRejected({ code: 303 }), false, "the code is a string");
  assert.equal(isJwtRejected({ message: "JWT expired", code: "PGRST000" }), false, "message text decides nothing");
  assert.equal(isJwtRejected(null), false);
  assert.equal(isJwtRejected(undefined), false);
});

test("a refused token is not evidence about the network, so it does not ask the offline monitor to check", () => {
  const hook = readFileSync(new URL("./use-watched-row.ts", import.meta.url), "utf8");
  assert.match(hook, /\(!\(error instanceof RowGoneError\) \|\| error\.kind === "unknown"\) && !isJwtRejected\(error\)\) connectionMonitor\(\)\.readsFailed/);
});

test("two watchers on one screen: the more specific reason wins (session, then gone, then unreachable)", () => {
  assert.equal(mostSpecific(null, null), null);
  assert.equal(mostSpecific("gone", null), "gone");
  assert.equal(mostSpecific(null, "unreachable"), "unreachable");
  assert.equal(mostSpecific("unreachable", "gone"), "gone");
  assert.equal(mostSpecific("gone", "unreachable"), "gone");
  assert.equal(mostSpecific("gone", "session"), "session");
  assert.equal(mostSpecific("session", "gone"), "session");
  assert.equal(mostSpecific("session", "unreachable"), "session");
});

// --- the words -------------------------------------------------------------------------------------------------------

test("the sentences are Sam's, exactly", () => {
  assert.equal(goneTitle("thing"), "This thing isn't here any more.");
  assert.equal(SESSION_LOST_COPY.title, "You've been signed out.");
  assert.equal(CONNECTION_LOST_COPY.title, "We couldn't reach the server. Check your connection and try again.");
});

test("the session sentence is the sign-in screen's own title with a full stop, and its action is that screen's button: they cannot drift apart", () => {
  assert.equal(SESSION_LOST_COPY.title, `${authCopy.sessionEnded.title}.`);
  assert.equal(SESSION_LOST_COPY.action, authCopy.sessionEnded.action);
});

test("the way back is the Library or Home, and Home says what the 404's button says", () => {
  assert.deepEqual(BACK.library, { label: "Go to Library", href: "/library" });
  assert.deepEqual(BACK.home, { label: "Go to Home", href: "/home" });
  assert.equal(BACK.home.label, NOT_FOUND_COPY.action);
});

test("each screen's own noun: summary, quiz, flashcards (plural), and the source's own word", () => {
  const t = (thing, plural) => lostCopy("gone", { thing, plural, back: "library" }).title;
  assert.equal(t("summary"), "This summary isn't here any more.");
  assert.equal(t("quiz"), "This quiz isn't here any more.");
  assert.equal(t("flashcards", true), "These flashcards aren't here any more.");
  for (const noun of ["audio", "video", "recording", "document", "text"]) assert.equal(t(noun), `This ${noun} isn't here any more.`);
});

test("lostCopy: the action is Try again for a failed read, the way back for a gone row, and Sign in again for a dead session", () => {
  assert.deepEqual(lostCopy("unreachable", { thing: "quiz", back: "library" }), { title: CONNECTION_LOST_COPY.title, action: "Try again" });
  assert.deepEqual(lostCopy("gone", { thing: "quiz", back: "library" }), { title: "This quiz isn't here any more.", action: "Go to Library" });
  assert.deepEqual(lostCopy("gone", { thing: "document", back: "home" }), { title: "This document isn't here any more.", action: "Go to Home" });
  assert.deepEqual(lostCopy("session", { thing: "quiz", back: "library" }), { title: "You've been signed out.", action: "Sign in again" });
});

// --- where the action goes -------------------------------------------------------------------------------------------

test("the sign-in action goes to the screen built for the redirect and returns the person to this page", () => {
  assert.equal(signInAgainHref("/sources/abc"), "/login?next=%2Fsources%2Fabc&session=ended");
  assert.equal(lostDestination("session", "library", "/sources/abc"), "/login?next=%2Fsources%2Fabc&session=ended");
  // The same address the proxy redirects to for a person with a stale session, so it is ONE screen and not a second one.
  assert.equal(signInAgainHref("/home"), "/login?next=%2Fhome&session=ended");
});

test("a path that could leave the site is never carried into the sign-in address: they land on Home instead", () => {
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", ""]) assert.equal(signInAgainHref(bad), "/login?next=%2Fhome&session=ended", JSON.stringify(bad));
});

test("the other action goes to the Library or Home", () => {
  assert.equal(lostDestination("gone", "library", "/sources/abc"), "/library");
  assert.equal(lostDestination("gone", "home", "/upload"), "/home");
});

// --- the component, per reason ---------------------------------------------------------------------------------------

test("unreachable (the default) renders exactly what it always did", () => {
  const h = renderToStaticMarkup(createElement(ConnectionLost, { onRetry: () => {} }));
  assert.equal(text(h), "We couldn't reach the server. Check your connection and try again. Try again");
});

test("gone and session render their own sentence and action, never the connection sentence", () => {
  const gone = text(renderToStaticMarkup(createElement(ConnectionLost, { reason: "gone", thing: "quiz", back: "library" })));
  assert.equal(gone, "This quiz isn't here any more. Go to Library");
  const cards = text(renderToStaticMarkup(createElement(ConnectionLost, { reason: "gone", thing: "flashcards", plural: true, back: "library" })));
  assert.equal(cards, "These flashcards aren't here any more. Go to Library");
  const home = text(renderToStaticMarkup(createElement(ConnectionLost, { reason: "gone", thing: "document", back: "home" })));
  assert.equal(home, "This document isn't here any more. Go to Home");
  const session = text(renderToStaticMarkup(createElement(ConnectionLost, { reason: "session", thing: "quiz", back: "library" })));
  assert.equal(session, "You've been signed out. Sign in again");
  for (const h of [gone, cards, home, session]) assert.doesNotMatch(h, /couldn't reach the server|Try again/);
});

// A component with no hooks can be called as a function; the button's handler is found in what it returns.
function pressButton(props) {
  const tree = ConnectionLost(props);
  let found = null;
  (function walk(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (isValidElement(node)) {
      if (typeof node.props?.onClick === "function") found = node.props.onClick;
      walk(node.props?.children);
    }
  })(tree);
  assert.ok(found, "a button");
  found();
}

test("pressing it: Try again retries, the way back navigates to the Library or Home, Sign in again navigates to the sign-in screen with this page", () => {
  globalThis.window = { location: { pathname: "/sources/abc123" } };
  try {
    const where = [];
    let retried = 0;
    pressButton({ reason: "unreachable", onRetry: () => (retried += 1), navigate: (h) => where.push(h) });
    pressButton({ reason: "gone", thing: "quiz", back: "library", onRetry: () => (retried += 1), navigate: (h) => where.push(h) });
    pressButton({ reason: "gone", thing: "document", back: "home", navigate: (h) => where.push(h) });
    pressButton({ reason: "session", thing: "quiz", back: "library", onRetry: () => (retried += 1), navigate: (h) => where.push(h) });
    assert.equal(retried, 1, "only a failed read retries: nothing comes back for a deleted row or a dead session");
    assert.deepEqual(where, ["/library", "/home", "/login?next=%2Fsources%2Fabc123&session=ended"]);
  } finally {
    delete globalThis.window;
  }
});

test("with no `navigate` given (every real screen), the button really navigates the browser: to the Library, Home, or the sign-in address for this page", () => {
  const assigned = [];
  globalThis.window = { location: { pathname: "/sources/abc123", assign: (h) => assigned.push(h) } };
  try {
    pressButton({ reason: "gone", thing: "quiz", back: "library" });
    pressButton({ reason: "gone", thing: "document", back: "home" });
    pressButton({ reason: "session", thing: "quiz", back: "library" });
    assert.deepEqual(assigned, ["/library", "/home", "/login?next=%2Fsources%2Fabc123&session=ended"]);
  } finally {
    delete globalThis.window;
  }
});

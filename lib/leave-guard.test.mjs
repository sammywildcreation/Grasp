/**
 * The leave guard (Record, 11 Nov 2026). Sam pressed "Stop and transcribe" and got "Your recording is not saved yet": the guard fired at GRASP'S OWN history move, not at
 * anything he did. Stop means transcribe; the guard is for the reader trying to leave. The real-browser reproduction is `npm run check:recording-ui` (a recorder that
 * hands a recording to a saving screen, exactly as the upload screen does); these pin the rules with a fake browser.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createLeaveGuard } from "./leave-guard.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

/** A fake browser: records what the guard does to it, and lets the test play the browser's part (the popstate a history.back() causes, later). */
function fakeBrowser({ confirmAnswer = false } = {}) {
  const listeners = { win: {}, doc: {} };
  const add = (bucket) => (type, fn) => ((listeners[bucket][type] ??= new Set()).add(fn));
  const remove = (bucket) => (type, fn) => listeners[bucket][type]?.delete(fn);
  const log = { pushes: [], backs: 0, confirms: [], deferred: [] };
  const env = {
    win: { addEventListener: add("win"), removeEventListener: remove("win") },
    doc: { addEventListener: add("doc"), removeEventListener: remove("doc") },
    history: {
      state: null,
      pushState(s) { log.pushes.push(s); env.history.state = s; },
      back() { log.backs++; },
    },
    location: { href: "http://x/upload", origin: "http://x", pathname: "/upload", search: "" },
    confirm(m) { log.confirms.push(m); return confirmAnswer; },
    defer(fn) { log.deferred.push(fn); },
  };
  const runDeferred = () => { while (log.deferred.length) log.deferred.shift()(); };
  const popstate = (state) => { env.history.state = state; for (const fn of [...(listeners.win.popstate ?? [])]) fn({ state }); };
  const count = (bucket, type) => listeners[bucket][type]?.size ?? 0;
  const listenersOf = (bucket, type) => listeners[bucket][type] ?? new Set();
  return { env, log, runDeferred, popstate, count, listenersOf };
}

test("a guard held by one thing turns the listeners and the history entry on, once", () => {
  const b = fakeBrowser();
  const g = createLeaveGuard(b.env);
  g.acquire("m");
  assert.equal(b.log.pushes.length, 1);
  assert.equal(b.count("win", "beforeunload") + b.count("win", "popstate") + b.count("doc", "click"), 3);
  g.acquire("m2");
  assert.equal(b.log.pushes.length, 1, "a second holder does not push a second entry");
  assert.equal(g.state().holders, 2);
});

test("THE HAND-OFF: one holder releases and another acquires in the same moment, and nothing is pushed, removed or asked", () => {
  const b = fakeBrowser();
  const g = createLeaveGuard(b.env);
  const releaseRecorder = g.acquire("recording");
  releaseRecorder(); // the recorder goes away at Stop...
  g.acquire("saving"); // ...and the saving screen takes over in the same commit
  b.runDeferred();
  assert.equal(g.state().installed, true, "the guard never let go");
  assert.equal(b.log.backs, 0, "no history.back(): there is nothing for any listener to mistake for the reader");
  assert.equal(b.log.pushes.length, 1, "and no second entry");
  assert.equal(b.log.confirms.length, 0);
});

test("GRASP'S OWN HISTORY MOVE IS NOT THE READER'S: letting go takes the entry out and the popstate that follows asks nothing, even if another guard has started since", () => {
  const b = fakeBrowser();
  const g = createLeaveGuard(b.env);
  const release = g.acquire("recording");
  release();
  b.runDeferred(); // nobody took over: the guard ends and takes its own entry out
  assert.equal(b.log.backs, 1);
  assert.equal(g.state().pendingPops, 1, "it knows a popstate is coming and that it is its own");
  // The OLD failure: a new holder installs before the browser delivers that popstate, and used to read it as Back.
  g.acquire("saving");
  b.popstate({ pageState: "the page's own" }); // the browser delivers the popstate Grasp caused
  assert.equal(b.log.confirms.length, 0, "NOT ASKED: it was Grasp's own move");
  assert.equal(g.state().pendingPops, 0, "exactly one popstate was ignored");
});

test("and the reader's OWN Back, after that, is still asked about", () => {
  const b = fakeBrowser();
  const g = createLeaveGuard(b.env);
  g.acquire("You are still recording.");
  b.popstate({ pageState: "the page's own" }); // Back from the sentinel
  assert.deepEqual(b.log.confirms, ["You are still recording."]);
  assert.equal(b.log.pushes.length, 2, "staying puts the sentinel back");
  assert.equal(b.log.backs, 0);
});

test("leaving for real: the reader says leave, the guard goes back once and stops asking", () => {
  const b = fakeBrowser({ confirmAnswer: true });
  const g = createLeaveGuard(b.env);
  g.acquire("m");
  b.popstate({ pageState: "own" });
  assert.equal(b.log.confirms.length, 1);
  assert.equal(b.log.backs, 1);
  b.popstate({ pageState: "previous page" }); // the back it just made
  assert.equal(b.log.confirms.length, 1, "not asked twice");
});

test("a click on an in-app link is asked about; the same page, another site, a new tab and a modified click are not", () => {
  const b = fakeBrowser();
  const g = createLeaveGuard(b.env);
  g.acquire("m");
  const clickListener = [...b.listenersOf("doc", "click")][0];
  const click = (href, over = {}) => {
    const a = { getAttribute: () => href, hasAttribute: () => false, target: over.target ?? "" };
    const out = { prevented: false, stopped: false };
    clickListener({ button: 0, defaultPrevented: false, target: { closest: () => a }, preventDefault() { out.prevented = true; }, stopPropagation() { out.stopped = true; }, ...over });
    return out;
  };
  const before = b.log.confirms.length;
  assert.deepEqual(click("/library"), { prevented: true, stopped: true }, "refused: stays, and the router never sees the click");
  assert.equal(b.log.confirms.length, before + 1);
  for (const [href, over] of [["/upload", {}], ["http://other.site/x", {}], ["/library", { target: "_blank" }], ["/library", { metaKey: true }], ["/library", { button: 1 }], ["#top", {}]]) {
    const c = b.log.confirms.length;
    assert.deepEqual(click(href, over), { prevented: false, stopped: false }, `${href} ${JSON.stringify(over)}`);
    assert.equal(b.log.confirms.length, c, "and not asked");
  }
  const yes = fakeBrowser({ confirmAnswer: true });
  const g2 = createLeaveGuard(yes.env);
  g2.acquire("m");
  const out = { prevented: false };
  [...yes.listenersOf("doc", "click")][0]({ button: 0, defaultPrevented: false, target: { closest: () => ({ getAttribute: () => "/library", hasAttribute: () => false, target: "" }) }, preventDefault() { out.prevented = true; }, stopPropagation() {} });
  assert.equal(out.prevented, false, "if the reader says leave, the click goes through");
});

test("the hook is ONE guard for the page, and the recorder and the upload screen both hold it", () => {
  const hook = read("./use-leave-guard.ts");
  assert.equal([...hook.matchAll(/createLeaveGuard\(/g)].length, 1, "one controller, shared");
  assert.match(hook, /return guard\(\)\.acquire\(message\);/);
  assert.match(read("../components/Recorder.tsx"), /useLeaveGuard\(live \|\| phase === "finishing", RECORD_COPY\.leave\)/);
  assert.match(read("../components/DocumentUpload.tsx"), /useLeaveGuard\(unsaved, RECORD_COPY\.leaveSaving\)/);
});

test("no history.back() is made anywhere except by the guard's own two reasons: taking its entry out (counted) and the reader choosing to leave", () => {
  const g = read("./leave-guard.ts").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.equal([...g.matchAll(/history\.back\(\)/g)].length, 2);
  assert.match(g, /ignoredPops\+\+;\s+env\.history\.back\(\);/);
  assert.match(g, /leaving = true;\s+env\.history\.back\(\);/);
  for (const f of ["../components/Recorder.tsx", "../components/DocumentUpload.tsx", "../components/RecordingScreens.tsx"]) assert.ok(!/history\.back\(/.test(read(f)), f);
});

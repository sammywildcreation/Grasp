/**
 * The selection held for the phone's "Read from selection" button.
 *
 * The risk this exists for: a touch on the bottom bar can collapse the selection before the
 * click handler runs. These tests replay that order of events against the pure store.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createSelectionCapture } from "./selection-capture.ts";

const T = { from: 120, to: 180 };

test("a published selection is held", () => {
  const c = createSelectionCapture();
  c.publish(T);
  assert.deepEqual(c.getState().target, T);
});

test("THE RANGE SURVIVES THE TAP: touch, the collapse the touch causes, then the click", () => {
  const c = createSelectionCapture();
  c.publish(T);
  c.pressStart(); // pointerdown on the button
  c.collapsed(); // the phone collapses the selection
  c.publish(null); // and a settle finds nothing
  assert.deepEqual(c.getState().target, T, "still held after the collapse");
  assert.deepEqual(c.take(), T, "the click reads what was held");
});

test("the same sequence WITHOUT protecting the press loses the range (the bug this prevents)", () => {
  const c = createSelectionCapture();
  c.publish(T);
  c.collapsed();
  assert.equal(c.take(), null);
});

test("the reader clearing the selection on purpose clears it, so the button returns to normal", () => {
  const c = createSelectionCapture();
  c.publish(T);
  c.collapsed();
  assert.equal(c.getState().target, null);
  c.publish(T);
  c.publish(null);
  assert.equal(c.getState().target, null);
});

test("take hands it over once and lets go", () => {
  const c = createSelectionCapture();
  c.publish(T);
  assert.deepEqual(c.take(), T);
  assert.equal(c.take(), null);
  assert.equal(c.getState().target, null);
});

test("a press that ends with the selection gone and no click lets go of it", () => {
  const c = createSelectionCapture();
  c.publish(T);
  c.pressStart();
  c.collapsed();
  c.pressEnd(true); // pointer left the button; selection is collapsed
  assert.equal(c.getState().target, null);
  assert.equal(c.isPressing(), false);
});

test("a press that ends with the selection still live keeps it", () => {
  const c = createSelectionCapture();
  c.publish(T);
  c.pressStart();
  c.pressEnd(false);
  assert.deepEqual(c.getState().target, T);
});

test("after the press, a collapse clears again (protection is not permanent)", () => {
  const c = createSelectionCapture();
  c.publish(T);
  c.pressStart();
  c.pressEnd(false);
  c.collapsed();
  assert.equal(c.getState().target, null);
});

test("a new selection replaces the old one", () => {
  const c = createSelectionCapture();
  c.publish(T);
  c.publish({ from: 5, to: 9 });
  assert.deepEqual(c.getState().target, { from: 5, to: 9 });
});

test("subscribers hear a change, and not a repeat of the same selection", () => {
  const c = createSelectionCapture();
  let n = 0;
  const off = c.subscribe(() => n++);
  c.publish(T);
  c.publish({ ...T });
  assert.equal(n, 1);
  c.collapsed();
  assert.equal(n, 2);
  off();
  c.publish(T);
  assert.equal(n, 2);
});

test("the snapshot is stable between changes (useSyncExternalStore needs that)", () => {
  const c = createSelectionCapture();
  c.publish(T);
  assert.equal(c.getState(), c.getState());
  const before = c.getState();
  c.publish({ ...T });
  assert.equal(c.getState(), before);
});

// --- the wiring, pinned as source (the touch behaviour is driven in a real browser) -----------------

const body = readFileSync(new URL("../components/SourceBody.tsx", import.meta.url), "utf8");
const menu = readFileSync(new URL("../components/SelectionMenu.tsx", import.meta.url), "utf8");

test("the phone button reads what was held, never getSelection at click time", () => {
  const m = body.match(/const mobileReadAloud = \(([\s\S]*?)\n  \);\n/);
  assert.ok(m, "mobileReadAloud exists");
  assert.match(m[1], /selectionCapture\.take\(\)/);
  assert.doesNotMatch(m[1], /getSelection\(\)\??\.(toString|getRangeAt|isCollapsed)\b(?![\s\S]*pressEnd)/);
  assert.match(m[1], /speak\(spoken, target\.from\)/);
});

test("the press is protected from the first touch", () => {
  assert.match(body, /onPointerDown=\{\(\) => \{[\s\S]*?selectionCapture\.pressStart\(\)/);
  assert.match(body, /onPointerUp=\{endPress\}/);
  assert.match(body, /onPointerCancel=\{endPress\}/);
});

test("Stop wins over a selection while reading", () => {
  assert.match(body, /const fromSelection = speech\.status === "idle" && held\.target !== null/);
});

test("only the phone's bar uses it; the desktop Read Aloud is the one it was", () => {
  assert.match(body, /\{searching \? null : mobileReadAloud\}/);
  assert.match(body, /readAloud=\{readAloud\}/);
  const desktop = body.match(/const readAloud = \(([\s\S]*?)\n  \);\n/)[1];
  assert.doesNotMatch(desktop, /selectionCapture/);
});

test("the menu places the selection only on a phone, and hides itself there", () => {
  assert.match(menu, /if \(!isPhone\(\)\) return;/);
  assert.match(menu, /min-width: 1024px/);
  assert.match(menu, /className="max-lg:hidden"/);
  assert.match(menu, /selectionCapture\.collapsed\(\)/);
});

test("a reader that never held the selection cannot clear it by finding nothing", () => {
  const c = createSelectionCapture();
  const a = {}, b = {};
  c.publish(T, a);
  c.publish(null, b);
  assert.deepEqual(c.getState().target, T);
  c.publish(null, a);
  assert.equal(c.getState().target, null);
});

test("the reader that holds it can replace it, and then owns the new one", () => {
  const c = createSelectionCapture();
  const a = {}, b = {};
  c.publish(T, a);
  c.publish({ from: 1, to: 2 }, b);
  c.publish(null, a);
  assert.deepEqual(c.getState().target, { from: 1, to: 2 });
});

test("more wiring: collapse is forwarded, mouse press keeps the selection, the owner is the pane", () => {
  assert.match(menu, /selectionCapture\.collapsed\(\);\s*return;/);
  assert.match(body, /onMouseDown=\{\(e\) => e\.preventDefault\(\)\}[\s\S]*?onClick=\{\(\) => \{\s*if \(speech\.status !== "idle"\)/);
  assert.match(menu, /: null, pane\);/);
  assert.match(body, /searching \|\| fromSelection \? null : viewPair/);
  assert.match(body, /searching \|\| fromSelection \|\| !pdfUrl \? null/);
});

test("clearing what is already clear tells nobody", () => {
  const c = createSelectionCapture();
  let n = 0;
  c.subscribe(() => n++);
  c.collapsed();
  c.publish(null);
  c.take();
  assert.equal(n, 0);
});

test("starting from a selection asks follow mode back on, as the desktop menu does", () => {
  const m = body.match(/const mobileReadAloud = \(([\s\S]*?)\n  \);\n/)[1];
  assert.match(m, /selectionCapture\.take\(\);\s*window\.dispatchEvent\(new CustomEvent\(READ_FOLLOW_EVENT\)\)/);
});

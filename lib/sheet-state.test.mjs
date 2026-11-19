import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  citationTapped,
  closeFromBar,
  contentVisible,
  DRAG_CLOSE_PX,
  dragClose,
  dragOutcome,
  escapePressed,
  expand,
  FLICK_MIN_PX,
  holdsATool,
  minimise,
  pressChip,
  showsBar,
  showsOverlay,
  TAP_SLOP_PX,
  wasDrag,
} from "./sheet-state.ts";

const STATES = ["closed", "expanded", "minimised"];

test("the overlay exists only while expanded, the bar only while minimised", () => {
  assert.deepEqual(STATES.map(showsOverlay), [false, true, false]);
  assert.deepEqual(STATES.map(showsBar), [false, false, true]);
});

test("the content is visible only while expanded, and the chips mark a tool until closed", () => {
  assert.deepEqual(STATES.map(contentVisible), [false, true, false]);
  assert.deepEqual(STATES.map(holdsATool), [false, true, true]);
});

test("minimise (chevron, overlay, Escape) only ever goes expanded to minimised, and never closes", () => {
  assert.equal(minimise("expanded"), "minimised");
  assert.equal(minimise("minimised"), "minimised");
  assert.equal(minimise("closed"), "closed");
  assert.equal(escapePressed("expanded"), "minimised");
  assert.notEqual(escapePressed("expanded"), "closed");
});

test("expand only ever goes minimised to expanded", () => {
  assert.equal(expand("minimised"), "expanded");
  assert.equal(expand("expanded"), "expanded");
  assert.equal(expand("closed"), "closed");
});

test("the x closes from the bar and does nothing from anywhere else", () => {
  assert.equal(closeFromBar("minimised"), "closed");
  assert.equal(closeFromBar("expanded"), "expanded");
  assert.equal(closeFromBar("closed"), "closed");
});

test("dragging down closes, from either state", () => {
  assert.equal(dragClose(), "closed");
});

test("a citation chip drops an expanded sheet to the bar, and leaves the other states alone", () => {
  assert.equal(citationTapped("expanded"), "minimised");
  assert.equal(citationTapped("minimised"), "minimised");
  assert.equal(citationTapped("closed"), "closed");
});

test("there is no half state: the only three states are closed, expanded and minimised", () => {
  const src = readFileSync(new URL("./sheet-state.ts", import.meta.url), "utf8");
  assert.match(src, /type SheetState = "closed" \| "expanded" \| "minimised"/);
  assert.doesNotMatch(src, /"half"/);
});

test("a chip from closed opens the sheet onto the tool's home", () => {
  assert.deepEqual(pressChip("closed", false), { state: "expanded", navigate: true });
  assert.deepEqual(pressChip("closed", true), { state: "expanded", navigate: true });
});

test("a chip while expanded does nothing at all", () => {
  assert.deepEqual(pressChip("expanded", true), { state: "expanded", navigate: false });
  assert.deepEqual(pressChip("expanded", false), { state: "expanded", navigate: false });
});

test("the held tool's chip from the bar restores the sheet without navigating, a different tool swaps", () => {
  assert.deepEqual(pressChip("minimised", true), { state: "expanded", navigate: false });
  assert.deepEqual(pressChip("minimised", false), { state: "expanded", navigate: true });
});

test("a full round trip loses nothing: expand, minimise, expand lands where it started", () => {
  let s = pressChip("closed", false).state;
  assert.equal(s, "expanded");
  s = minimise(s);
  s = expand(s);
  assert.equal(s, "expanded");
  s = citationTapped(s);
  assert.equal(s, "minimised");
  s = expand(s);
  assert.equal(s, "expanded");
});

test("every state reaches every other by the documented route and no other", () => {
  const reach = (from) => new Set([minimise(from), expand(from), closeFromBar(from), dragClose(), citationTapped(from), pressChip(from, true).state]);
  assert.deepEqual([...reach("expanded")].sort(), ["closed", "expanded", "minimised"]);
  // From closed, the only way out is a chip; nothing else moves it.
  assert.deepEqual([minimise("closed"), expand("closed"), closeFromBar("closed"), citationTapped("closed")], ["closed", "closed", "closed", "closed"]);
});

test("a drag past the threshold closes, a short slow one snaps back", () => {
  assert.equal(dragOutcome(DRAG_CLOSE_PX, 900), "close");
  assert.equal(dragOutcome(DRAG_CLOSE_PX - 1, 900), "snap-back");
  assert.equal(dragOutcome(0, 100), "snap-back");
  assert.equal(dragOutcome(-200, 100), "snap-back");
});

test("a fast flick closes below the distance threshold, a slow one does not", () => {
  assert.equal(dragOutcome(FLICK_MIN_PX, 40), "close");
  assert.equal(dragOutcome(FLICK_MIN_PX, 400), "snap-back");
  assert.equal(dragOutcome(FLICK_MIN_PX - 1, 1), "snap-back");
  assert.equal(dragOutcome(60, 0), "snap-back");
});

test("small movement is a tap and its click is honoured; larger movement is a drag", () => {
  assert.equal(wasDrag(TAP_SLOP_PX), false);
  assert.equal(wasDrag(TAP_SLOP_PX + 1), true);
  assert.equal(wasDrag(-(TAP_SLOP_PX + 1)), true);
});

test("the distances are pinned, so tuning them is a decision and not an accident", () => {
  // 100px of slow drag closes; 90px does not; 45px closes only if it is quick. Tested in px, not through the constants.
  assert.equal(dragOutcome(100, 3000), "close");
  assert.equal(dragOutcome(90, 3000), "snap-back");
  assert.equal(dragOutcome(45, 60), "close");
  assert.equal(dragOutcome(45, 600), "snap-back");
  assert.equal(DRAG_CLOSE_PX, 96);
});

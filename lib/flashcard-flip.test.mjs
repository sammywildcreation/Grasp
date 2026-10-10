import test from "node:test";
import assert from "node:assert/strict";
import { canRate, createFlipController, flip, initialFlip, landed } from "./flashcard-flip.ts";

function harness(face = "front") {
  const timers = [];
  const calls = { reveal: 0, rated: [] };
  const c = createFlipController({
    face,
    duration: () => 350,
    schedule: (fn, ms) => {
      const t = { fn, ms, live: true };
      timers.push(t);
      return () => (t.live = false);
    },
    onReveal: () => calls.reveal++,
    onRate: (r) => calls.rated.push(r),
  });
  const land = () => timers.filter((t) => t.live).forEach((t) => ((t.live = false), t.fn()));
  return { c, calls, timers, land };
}

test("a rating fired while the card is turning is refused and records nothing", () => {
  const { c, calls } = harness();
  c.flip();
  assert.equal(c.getSnapshot().turning, true);
  assert.equal(c.rate({ kind: "got_it" }), false);
  assert.deepEqual(calls.rated, []);
});

test("a rating on the front, before any turn, is refused", () => {
  const { c, calls } = harness();
  assert.equal(c.rate({ kind: "got_it" }), false);
  assert.deepEqual(calls.rated, []);
});

test("once the back has landed, a rating goes through", () => {
  const { c, calls, land } = harness();
  c.flip();
  land();
  assert.equal(canRate(c.getSnapshot()), true);
  assert.equal(c.rate({ kind: "bring_back", delay: 10 }), true);
  assert.deepEqual(calls.rated, [{ kind: "bring_back", delay: 10 }]);
});

test("turning back to the front, even mid-turn, closes grading", () => {
  const { c, calls, land } = harness();
  c.flip(); land();
  c.flip();
  assert.equal(c.rate({ kind: "got_it" }), false);
  land();
  assert.equal(c.getSnapshot().face, "front");
  assert.equal(c.rate({ kind: "got_it" }), false);
  assert.deepEqual(calls.rated, []);
});

test("five turns back and forth tell the caller the answer was shown once, and nothing else", () => {
  const { c, calls, land } = harness();
  for (let i = 0; i < 5; i++) { c.flip(); land(); c.flip(); land(); }
  assert.equal(calls.reveal, 1);
  assert.deepEqual(calls.rated, []);
});

test("a turn under way is not interrupted or queued by another press", () => {
  const { c, timers } = harness();
  c.flip();
  c.flip();
  c.flip();
  assert.equal(timers.length, 1);
  assert.equal(c.getSnapshot().face, "back");
});

test("a card that opens already revealed does not report a reveal when turned", () => {
  const { c, calls, land } = harness("back");
  assert.equal(canRate(c.getSnapshot()), true);
  c.flip(); land(); c.flip(); land();
  assert.equal(calls.reveal, 0);
});

test("the pure steps", () => {
  assert.deepEqual(flip(initialFlip()), { face: "back", turning: true });
  const t = flip(initialFlip());
  assert.equal(flip(t), t);
  assert.deepEqual(landed(t), { face: "back", turning: false });
  assert.equal(canRate(t), false);
});

test("dispose cancels the pending landing", () => {
  const { c, timers } = harness();
  c.flip();
  c.dispose();
  assert.equal(timers[0].live, false);
});

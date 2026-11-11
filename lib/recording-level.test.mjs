/**
 * The level rule (Record, 11 Nov 2026): what "we can hear you" and "barely picking anything up" mean, in numbers. The same rule is checked against real speech
 * through a real microphone path in `npm run check:recording`; these pin the rule itself.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  createLevelTracker, FLOOR_DB, HEAR_DB, HEAR_WINDOW_MS, levelToUnit, FLAT_SPREAD_DB, LOW_GRACE_MS, LOW_PEAK_DB, LOW_WINDOW_MS, METER_MAX_DB, METER_MIN_DB, rmsDb,
} from "./recording-level.ts";

test("rmsDb: full scale is 0 dB, half amplitude is -6 dB, silence and nothing are the floor, never -Infinity", () => {
  assert.ok(Math.abs(rmsDb([1, -1, 1, -1])) < 1e-9);
  assert.ok(Math.abs(rmsDb([0.5, -0.5, 0.5, -0.5]) - -6.0206) < 1e-3);
  assert.equal(rmsDb([0, 0, 0]), FLOOR_DB);
  assert.equal(rmsDb([]), FLOOR_DB);
  assert.ok(Number.isFinite(rmsDb([1e-12])) && rmsDb([1e-12]) >= FLOOR_DB);
});

test("the meter: linear in dB between its ends, clamped, and never NaN", () => {
  assert.equal(levelToUnit(METER_MIN_DB), 0);
  assert.equal(levelToUnit(METER_MAX_DB), 1);
  assert.equal(levelToUnit(-200), 0);
  assert.equal(levelToUnit(0), 1);
  assert.ok(Math.abs(levelToUnit((METER_MIN_DB + METER_MAX_DB) / 2) - 0.5) < 1e-9);
  assert.equal(levelToUnit(NaN), 0);
  assert.equal(levelToUnit(-Infinity), 0);
});

/** Feed a level that alternates between `db` and `db - drop` every 100 ms (a signal that VARIES, as speech does; a constant is flat). */
const feedVar = (t, from, to, db, drop = 20) => { let k = 0; for (let at = from; at <= to; at += 100) t.push(at, k++ % 2 ? db - drop : db); };

/** Feed a level every 100 ms from `from` to `to` ms. */
const feed = (t, from, to, db) => { for (let at = from; at <= to; at += 100) t.push(at, db); };

test("HEARD: something at least HEAR_DB loud in the last two seconds; and not once it has been quiet for longer than that", () => {
  const t = createLevelTracker();
  feed(t, 0, 1000, -70);
  assert.equal(t.heard(1000), false, "quiet");
  t.push(1100, HEAR_DB);
  assert.equal(t.heard(1100), true, "at the line is heard");
  assert.equal(t.heard(1100 + HEAR_WINDOW_MS), true, "still inside the window");
  feed(t, 1200, 4000, -70);
  assert.equal(t.heard(1100 + HEAR_WINDOW_MS + 200), false, "and gone once the window has passed");
  const u = createLevelTracker();
  u.push(0, HEAR_DB - 0.1);
  assert.equal(u.heard(0), false, "just under the line is not heard");
});

test("LOW: not before a full window of recording has passed, and then only if the LOUDEST thing in the window is under LOW_PEAK_DB", () => {
  const t = createLevelTracker();
  feed(t, 0, LOW_WINDOW_MS - 100, -70);
  assert.equal(t.low(LOW_WINDOW_MS - 100), false, "too early: a recording that has just begun has not had time to be loud");
  feed(t, LOW_WINDOW_MS, LOW_WINDOW_MS + 100, -70);
  assert.equal(t.low(LOW_WINDOW_MS + 100), true, "a whole window of nothing");
  const loud = createLevelTracker();
  feed(loud, 0, 3000, -70);
  feed(loud, 3100, 4400, LOW_PEAK_DB + 0.5); // a spoken phrase
  feed(loud, 4500, LOW_WINDOW_MS + 2000, -70);
  assert.equal(loud.low(LOW_WINDOW_MS + 2000), false, "a phrase inside the window means we ARE hearing something: speech is mostly pauses");
  assert.ok(LOW_GRACE_MS <= LOW_WINDOW_MS, "the window is the longer of the two, so it is what decides the first warning");
});

test("LOW is STRICT: a peak exactly on the line is not low (it is heard well enough), and one a hair under it is", () => {
  const on = createLevelTracker();
  feedVar(on, 0, LOW_WINDOW_MS + 100, LOW_PEAK_DB);
  assert.equal(on.low(LOW_WINDOW_MS + 100), false);
  const under = createLevelTracker();
  feedVar(under, 0, LOW_WINDOW_MS + 100, LOW_PEAK_DB - 0.01);
  assert.equal(under.low(LOW_WINDOW_MS + 100), true);
});

test("LOW latches: it stays up until the input has been heard properly, not until one loud sample falls in the window", () => {
  const t = createLevelTracker();
  feed(t, 0, LOW_WINDOW_MS + 500, -70);
  assert.equal(t.low(LOW_WINDOW_MS + 500), true);
  // One sample that beats the low line but is not a proper hearing (between LOW_PEAK_DB and HEAR_DB): the window now has a louder sample, the latch holds.
  const at = LOW_WINDOW_MS + 600;
  t.push(at, (LOW_PEAK_DB + HEAR_DB) / 2 > HEAR_DB ? HEAR_DB - 1 : (LOW_PEAK_DB + HEAR_DB) / 2);
  assert.equal(t.low(at), true, "still warning: the browser's gain is still catching up");
  // Heard properly: it clears.
  feedVar(t, at + 100, at + 2500, HEAR_DB + 5, 25);
  assert.equal(t.low(at + 2500), false, "and clears once speech is clearly heard");
});

test("reset forgets everything, so a new recording starts without the last one's warning", () => {
  const t = createLevelTracker();
  feed(t, 0, LOW_WINDOW_MS + 500, -70);
  assert.equal(t.low(LOW_WINDOW_MS + 500), true);
  t.reset();
  assert.equal(t.low(LOW_WINDOW_MS + 600), false);
  assert.equal(t.heard(LOW_WINDOW_MS + 600), false);
  feed(t, 0, LOW_WINDOW_MS - 100, -70);
  assert.equal(t.low(LOW_WINDOW_MS - 100), false, "and the grace starts again");
  // The latch is forgotten too: after a reset, a signal that is not low (above the line) but not clearly heard either must not inherit "still warning".
  const u = createLevelTracker();
  feed(u, 0, LOW_WINDOW_MS + 500, -70);
  assert.equal(u.low(LOW_WINDOW_MS + 500), true);
  u.reset();
  feedVar(u, 0, LOW_WINDOW_MS + 2000, (LOW_PEAK_DB + HEAR_DB) / 2 + 0.4); // above the low line, under the heard line
  assert.equal(u.low(LOW_WINDOW_MS + 2000), false, "nothing carried over from the last recording");
});

test("the numbers are ordered so the rule means what it says: 'low' is quieter than 'heard', and both sit above the meter's floor", () => {
  assert.ok(LOW_PEAK_DB < HEAR_DB);
  assert.ok(METER_MIN_DB < LOW_PEAK_DB && HEAR_DB < METER_MAX_DB);
  assert.ok(LOW_WINDOW_MS >= 4000 && LOW_WINDOW_MS <= 10000, "within seconds, but not on a breath");
});

test("a paused recording's clock does not advance, and the tracker only knows the clock it is given", () => {
  // The component pushes recorded time, so a pause is simply a gap in `at`: ten real minutes of pause change nothing.
  const t = createLevelTracker();
  feed(t, 0, 2000, -70);
  assert.equal(t.low(2000), false);
  feed(t, 2100, LOW_WINDOW_MS + 500, -70);
  assert.equal(t.low(LOW_WINDOW_MS + 500), true);
});

test("FLAT: a signal that does not vary is low however loud it is, because automatic gain lifts a covered mic's hiss to an ordinary level (Sam's hand over the mic)", () => {
  const t = createLevelTracker();
  feed(t, 0, LOW_WINDOW_MS + 500, -25); // a loud, steady hiss: gain has done its work, nobody is speaking
  assert.equal(t.low(LOW_WINDOW_MS + 500), true);
  const speech = createLevelTracker();
  feedVar(speech, 0, LOW_WINDOW_MS + 500, -25, FLAT_SPREAD_DB + 4); // varies by more than the line: speech
  assert.equal(speech.low(LOW_WINDOW_MS + 500), false);
  const edge = createLevelTracker();
  feedVar(edge, 0, LOW_WINDOW_MS + 500, -25, FLAT_SPREAD_DB - 1);
  assert.equal(edge.low(LOW_WINDOW_MS + 500), true, "just under the line is flat");
});

test("FLAT is measured, not guessed: the line sits between the flat cases (3.7 dB covered, 3.2 empty) and the quietest speech (11.7 across a room), through Chrome's own processing", () => {
  assert.ok(FLAT_SPREAD_DB > 2 * 3.7 && FLAT_SPREAD_DB < 11.7);
});

test("FLAT is STRICT, ignores an odd click, and refuses to call anything flat from a handful of readings", () => {
  const onLine = createLevelTracker();
  feedVar(onLine, 0, LOW_WINDOW_MS + 500, -25, FLAT_SPREAD_DB);
  assert.equal(onLine.low(LOW_WINDOW_MS + 500), false, "a spread exactly on the line is speech enough");
  // A covered mic still picks up the odd bump (a knock, a breath): a few loud readings in the window do not make it speech.
  const clicks = createLevelTracker();
  for (let at = 0, k = 0; at <= LOW_WINDOW_MS + 500; at += 100, k++) clicks.push(at, k % 30 === 0 ? -5 : -25);
  assert.equal(clicks.low(LOW_WINDOW_MS + 500), true, "three bumps in sixty readings are not speech");
  // A tab whose timers were throttled sends a few readings, not sixty: that is not evidence of anything.
  const sparse = createLevelTracker();
  for (const at of [0, 1500, 3000, 4500, 6100]) sparse.push(at, -25);
  assert.equal(sparse.low(6100), false);
});

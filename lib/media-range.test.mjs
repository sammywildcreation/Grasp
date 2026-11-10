/**
 * The range a reader picks on an audio source (10 Nov 2026): the times, the rules, and the one draft that the fields and the handles share.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import {
  MIN_RANGE_MS, checkRange, dragged, draftOf, draftState, formatRangeTime, fractionOf, fullDraft, parseRangeTime, rangeFromColumns,
  rangeProblemLine, sameRange, settled, timeAt, typed,
} from "./media-range.ts";

const DURATION = 80_000;

test("a time is m:ss, mm:ss or h:mm:ss, and nothing else is guessed", () => {
  assert.equal(parseRangeTime("0:20"), 20_000);
  assert.equal(parseRangeTime("00:20"), 20_000);
  assert.equal(parseRangeTime("1:20"), 80_000);
  assert.equal(parseRangeTime("12:05"), 725_000);
  assert.equal(parseRangeTime("1:02:09"), 3_729_000);
  assert.equal(parseRangeTime("  1:20  "), 80_000, "outer space is not a mistake");
  for (const bad of ["", "90", "1.5", "1:5", "1:60", "1:2:3", "1:70:00", "-1:20", "1:20.5", "a:bc", "1:", ":20", "0:20 pm", "1::20", "1:20:30:40"]) {
    assert.equal(parseRangeTime(bad), null, `"${bad}" is not a time`);
  }
  assert.equal(parseRangeTime("0:59"), 59_000);
  assert.equal(parseRangeTime("1:00:00"), 3_600_000);
});

test("a bare number is NOT seconds: 90 could as well be 90 minutes, and a wrong guess is a wrong range", () => {
  assert.equal(parseRangeTime("90"), null);
  assert.equal(parseRangeTime("5"), null);
});

test("a time is shown as a clock does, rounded DOWN", () => {
  assert.equal(formatRangeTime(0), "0:00");
  assert.equal(formatRangeTime(20_000), "0:20");
  assert.equal(formatRangeTime(20_999), "0:20");
  assert.equal(formatRangeTime(80_000), "1:20");
  assert.equal(formatRangeTime(3_600_000), "1:00:00");
  assert.equal(formatRangeTime(3_729_000), "1:02:09");
  assert.equal(formatRangeTime(-5), "0:00");
  assert.equal(formatRangeTime(NaN), "0:00");
  for (const ms of [0, 1000, 59_000, 60_000, 3_599_000, 3_600_000, 7_199_000]) assert.equal(parseRangeTime(formatRangeTime(ms)), ms, `${ms} survives a trip through the field`);
});

test("a range can be applied only if it is whole, not negative, 'to' is AFTER 'from', and it is inside the file", () => {
  assert.deepEqual(checkRange(20_000, 50_000, DURATION), { ok: true, range: { startMs: 20_000, endMs: 50_000 } });
  assert.deepEqual(checkRange(0, DURATION, DURATION), { ok: true, range: { startMs: 0, endMs: DURATION } }, "the whole file is inside the file");
  assert.equal(checkRange(30_000, 30_000, DURATION).problem, "to_not_after_from", "equal cannot be applied");
  assert.equal(checkRange(50_000, 20_000, DURATION).problem, "to_not_after_from", "before cannot be applied");
  assert.equal(checkRange(20_000, DURATION + 1, DURATION).problem, "outside", "one millisecond past the end");
  assert.equal(checkRange(90_000, 100_000, DURATION).problem, "outside");
  assert.equal(checkRange(-1, 5_000, DURATION).problem, "negative");
  assert.equal(checkRange(0.5, 5_000, DURATION).problem, "not_whole");
  assert.equal(checkRange(0, NaN, DURATION).problem, "not_whole");
  assert.equal(checkRange(0, 5_000, null).problem, "outside", "a file whose length is not known cannot hold a range");
  assert.equal(checkRange(0, 5_000, NaN).problem, "outside");
});

test("sameRange compares both ends, and two nulls are the same", () => {
  assert.equal(sameRange(null, null), true);
  assert.equal(sameRange({ startMs: 1, endMs: 2 }, { startMs: 1, endMs: 2 }), true);
  assert.equal(sameRange({ startMs: 1, endMs: 2 }, { startMs: 1, endMs: 3 }), false);
  assert.equal(sameRange({ startMs: 1, endMs: 2 }, { startMs: 0, endMs: 2 }), false);
  assert.equal(sameRange({ startMs: 1, endMs: 2 }, null), false);
  assert.equal(sameRange(null, { startMs: 1, endMs: 2 }), false);
});

test("a range read back from the two columns: both set and sane, or none", () => {
  assert.deepEqual(rangeFromColumns(20_000, 50_000), { startMs: 20_000, endMs: 50_000 });
  assert.equal(rangeFromColumns(null, null), null);
  assert.equal(rangeFromColumns(20_000, null), null, "one on its own is no range");
  assert.equal(rangeFromColumns(null, 50_000), null);
  assert.equal(rangeFromColumns(50_000, 20_000), null);
  assert.equal(rangeFromColumns(5, 5), null);
  assert.equal(rangeFromColumns(-1, 5), null);
  assert.equal(rangeFromColumns("20", "50"), null, "text is not a time");
  assert.equal(rangeFromColumns(undefined, undefined), null);
});

test("Select Part starts with the whole file: both handles at the ends, narrowed from there", () => {
  assert.deepEqual(fullDraft(80_000), { fromText: "0:00", toText: "1:20", fromMs: 0, toMs: 80_000 });
  assert.deepEqual(fullDraft(80_900), { fromText: "0:00", toText: "1:20", fromMs: 0, toMs: 80_000 }, "to the second, as the fields can say");
  assert.deepEqual(draftOf({ startMs: 20_000, endMs: 50_000 }), { fromText: "0:20", toText: "0:50", fromMs: 20_000, toMs: 50_000 });
});

test("TYPING: a text that is a time moves its handle; half a time leaves the handle where it was", () => {
  let d = fullDraft(DURATION);
  d = typed(d, "from", "0:2");
  assert.equal(d.fromText, "0:2", "what was typed is what is shown while it is typed");
  assert.equal(d.fromMs, 0, "and the handle has not moved: it is not a time yet");
  d = typed(d, "from", "0:20");
  assert.equal(d.fromMs, 20_000, "now it is");
  d = typed(d, "to", "0:50");
  assert.deepEqual([d.fromMs, d.toMs], [20_000, 50_000]);
  d = typed(d, "to", "");
  assert.equal(d.toText, "");
  assert.equal(d.toMs, 50_000, "an emptied field does not send its handle to zero");
  let e = typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "from", "");
  assert.equal(e.fromText, "");
  assert.equal(e.fromMs, 20_000, "nor does an emptied From");
  e = typed(e, "from", "x");
  assert.equal(e.fromMs, 20_000, "nor does text that is not a time");
});

test("a range is at least a SECOND long, written out here so the constant cannot move with the tests that use it", () => {
  assert.equal(MIN_RANGE_MS, 1000);
  const start = { fromText: "0:20", toText: "0:50", fromMs: 20_000, toMs: 50_000 };
  assert.equal(dragged(start, "from", 70_000, DURATION).fromMs, 49_000, "from stops a second short of to");
  assert.equal(dragged(start, "to", 10_000, DURATION).toMs, 21_000, "to stops a second past from");
});

test("DRAGGING: snaps to the second, stays in the file, cannot cross the other handle, and rewrites its field", () => {
  const start = { fromText: "0:20", toText: "0:50", fromMs: 20_000, toMs: 50_000 };
  assert.deepEqual(dragged(start, "from", 30_400, DURATION), { ...start, fromMs: 30_000, fromText: "0:30" }, "snapped to the second, field rewritten");
  assert.equal(dragged(start, "from", -5_000, DURATION).fromMs, 0, "not before the start");
  assert.equal(dragged(start, "from", 70_000, DURATION).fromMs, 50_000 - MIN_RANGE_MS, "not onto or past the other handle");
  assert.equal(dragged(start, "to", 10_000, DURATION).toMs, 20_000 + MIN_RANGE_MS, "to stays a second past from");
  assert.equal(dragged(start, "to", 999_000, DURATION).toMs, DURATION, "and not past the end");
  assert.equal(dragged(start, "to", 999_000, DURATION).toText, "1:20");
  assert.equal(dragged(start, "to", 60_499, DURATION).toMs, 60_000, "rounds to the NEAREST second");
  assert.equal(dragged(start, "to", 60_500, DURATION).toMs, 61_000);
});

test("a field left half-typed goes back to saying where its handle is", () => {
  const typedHalf = typed(fullDraft(DURATION), "to", "1:");
  assert.equal(typedHalf.toText, "1:");
  assert.deepEqual(settled(typedHalf, "to"), { ...typedHalf, toText: "1:20" });
  assert.deepEqual(settled(typed(fullDraft(DURATION), "from", "x"), "from").fromText, "0:00");
  assert.equal(settled(fullDraft(DURATION), "to").toText, "1:20", "a field already right is left alone");
});

test("IN STEP: after any sequence of typing and dragging, a field that is a time IS where its handle stands, and the handles stay in the file", () => {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const texts = ["", "0", "0:", "0:0", "0:05", "0:20", "0:59", "1:00", "1:20", "1:21", "2:00", "x", "0:61", "5:00:00"];
  for (let run = 0; run < 400; run++) {
    let d = fullDraft(DURATION);
    for (let step = 0; step < 25; step++) {
      const which = rnd() < 0.5 ? "from" : "to";
      const r = rnd();
      if (r < 0.45) d = typed(d, which, texts[Math.floor(rnd() * texts.length)]);
      else if (r < 0.9) d = dragged(d, which, Math.floor(rnd() * 100_000) - 10_000, DURATION);
      else d = settled(d, which);
      // The fields and the handles are one thing.
      const f = parseRangeTime(d.fromText);
      const t = parseRangeTime(d.toText);
      if (f !== null) assert.equal(d.fromMs, f, `from: ${JSON.stringify(d)}`);
      if (t !== null) assert.equal(d.toMs, t, `to: ${JSON.stringify(d)}`);
      assert.ok(Number.isInteger(d.fromMs) && Number.isInteger(d.toMs));
      assert.ok(d.fromMs >= 0 && d.toMs >= 0);
    }
    // A DRAG alone can never cross or leave the file, from any state.
    const dragOnly = dragged(dragged(fullDraft(DURATION), "from", rnd() * 200_000, DURATION), "to", rnd() * 200_000 - 50_000, DURATION);
    assert.ok(dragOnly.toMs - dragOnly.fromMs >= MIN_RANGE_MS && dragOnly.toMs <= DURATION && dragOnly.fromMs >= 0, JSON.stringify(dragOnly));
  }
});

test("a draft is ready only when BOTH fields are times and the pair is a range inside the file", () => {
  const ok = draftState(draftOf({ startMs: 20_000, endMs: 50_000 }), DURATION);
  assert.deepEqual(ok, { kind: "ready", range: { startMs: 20_000, endMs: 50_000 } });
  assert.deepEqual(draftState(typed(fullDraft(DURATION), "from", "0:2"), DURATION), { kind: "incomplete" }, "half a time is not a time");
  assert.deepEqual(draftState(typed(fullDraft(DURATION), "to", ""), DURATION), { kind: "incomplete" }, "both are required");
  assert.deepEqual(draftState(typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "0:20"), DURATION), { kind: "invalid", problem: "to_not_after_from" });
  assert.deepEqual(draftState(typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "0:10"), DURATION), { kind: "invalid", problem: "to_not_after_from" });
  assert.deepEqual(draftState(typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "9:00"), DURATION), { kind: "invalid", problem: "outside" });
  assert.deepEqual(draftState(draftOf({ startMs: 20_000, endMs: 50_000 }), null), { kind: "invalid", problem: "outside" }, "no known length: nothing to check against");
});

test("the track maths: where a time stands, and the time under a pointer, clamped to the track", () => {
  assert.equal(fractionOf(40_000, 80_000), 0.5);
  assert.equal(fractionOf(-5, 80_000), 0);
  assert.equal(fractionOf(99_999, 80_000), 1);
  assert.equal(fractionOf(5, 0), 0, "an empty track has no fractions");
  assert.equal(timeAt(100, 200, 80_000), 40_000);
  assert.equal(timeAt(-10, 200, 80_000), 0);
  assert.equal(timeAt(500, 200, 80_000), 80_000);
  assert.equal(timeAt(5, 0, 80_000), 0);
  for (const ms of [0, 12_000, 40_000, 79_000]) assert.ok(Math.abs(timeAt(fractionOf(ms, 80_000) * 300, 300, 80_000) - ms) < 1, "a round trip lands where it started");
});

test("what a reader is told names the source's own noun, and says which way a range is wrong", () => {
  assert.equal(rangeProblemLine("outside", "audio"), "That reaches past the end of the audio.");
  assert.equal(rangeProblemLine("outside", "video"), "That reaches past the end of the video.");
  assert.equal(rangeProblemLine("outside", "recording"), "That reaches past the end of the recording.");
  assert.equal(rangeProblemLine("to_not_after_from", "audio"), "To has to be after From.");
  for (const p of ["not_whole", "negative"]) assert.match(rangeProblemLine(p, "audio"), /1:30/, "an example of what to type");
  for (const p of ["outside", "to_not_after_from", "not_whole", "negative"]) assert.ok(!/page|document/i.test(rangeProblemLine(p, "audio")), p);
});

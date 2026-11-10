/**
 * A range scopes generation (10 Nov 2026): the rule for which segments are in, and the one filter that applies it where the transcript
 * becomes units. Everything downstream (chunks, slots, coverage, citations) is unchanged and therefore is not tested again here.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import {
  RANGE_SLACK_MS, buildTranscriptUnits, inScope, sameScope, scopeFromColumns, TRANSCRIPT_UNIT_WINDOW_MS,
} from "./transcript-units.ts";
import { rangeFromColumns } from "../../../lib/media-range.ts";

const seg = (start_ms, end_ms, text = `words ${start_ms}`) => ({ text, start_ms, end_ms });
const R = { startMs: 30_000, endMs: 90_000 };

test("THE RULE: a segment is in only if wholly inside the range, give or take the slack at each edge; the edges are exact", () => {
  assert.equal(RANGE_SLACK_MS, 1500);
  // Wholly inside, and exactly on the edges.
  assert.equal(inScope(seg(40_000, 50_000), R), true);
  assert.equal(inScope(seg(30_000, 90_000), R), true, "exactly the range");
  // Starting before the range: inside the slack is in, a millisecond past it is out.
  assert.equal(inScope(seg(28_500, 40_000), R), true, "exactly the slack early");
  assert.equal(inScope(seg(28_499, 40_000), R), false, "one millisecond more");
  assert.equal(inScope(seg(29_000, 35_000), R), true);
  assert.equal(inScope(seg(28_000, 36_000), R), false, "2.0 s early, though 6 s of it is inside: out, whole, never cut to fit");
  // Ending after the range.
  assert.equal(inScope(seg(80_000, 91_500), R), true, "exactly the slack late");
  assert.equal(inScope(seg(80_000, 91_501), R), false, "one millisecond more");
  assert.equal(inScope(seg(88_000, 92_000), R), false);
  // Wholly outside, and a segment that spans the whole range (it reaches past both edges: out).
  assert.equal(inScope(seg(0, 20_000), R), false);
  assert.equal(inScope(seg(100_000, 120_000), R), false);
  assert.equal(inScope(seg(0, 200_000), R), false, "a segment longer than the range is not 'inside' it");
  // No range: everything.
  assert.equal(inScope(seg(0, 1), null), true);
  assert.equal(inScope(seg(5_000_000, 6_000_000), null), true);
});

test("a segment is NEVER cut: what is in keeps its own times and its own words, whole", () => {
  const segs = [seg(28_500, 36_000, "A whole sentence that starts a moment early."), seg(36_000, 60_000, "The middle."), seg(60_000, 91_500, "One that ends a moment late.")];
  const units = buildTranscriptUnits(segs, { durationMs: 200_000, range: R });
  assert.equal(units.length, 1);
  assert.equal(units[0].start_ms, 28_500, "starts where its first segment starts, not at the range's start");
  assert.equal(units[0].end_ms, 91_500, "ends where its last segment ends, not at the range's end");
  assert.equal(units[0].text, "A whole sentence that starts a moment early. The middle. One that ends a moment late.", "every word of every segment in, none of any segment out");
});

test("NO RANGE is exactly what it always was: the same units for any transcript, with the option absent, null or undefined", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let run = 0; run < 100; run++) {
    const segs = [];
    let t = 0;
    for (let i = 0; i < 80; i++) { const len = 2_000 + Math.floor(rnd() * 20_000); segs.push(seg(t, t + len, `Spoken line ${i}`)); t += len + Math.floor(rnd() * 3_000); }
    const baseline = buildTranscriptUnits(segs, { durationMs: t });
    assert.deepEqual(buildTranscriptUnits(segs, { durationMs: t, range: null }), baseline);
    assert.deepEqual(buildTranscriptUnits(segs, { durationMs: t, range: undefined }), baseline);
    assert.deepEqual(buildTranscriptUnits(segs, { durationMs: t, range: { startMs: 0, endMs: t } }).flatMap((u) => u.text), baseline.flatMap((u) => u.text), "the whole file as a range keeps every word");
  }
});

test("EVERY CITATION lands inside the range, within the slack: no unit starts or ends beyond it, over random transcripts and ranges", () => {
  let seed = 99;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let units = 0;
  for (let run = 0; run < 300; run++) {
    const segs = [];
    let t = 0;
    for (let i = 0; i < 120; i++) { const len = 500 + Math.floor(rnd() * 25_000); segs.push(seg(t, t + len, `<Line ${i}.>`)); t += len + Math.floor(rnd() * 2_000); }
    const a = Math.floor(rnd() * t);
    const range = { startMs: a, endMs: a + 1_000 + Math.floor(rnd() * (t - a)) };
    const out = buildTranscriptUnits(segs, { durationMs: t, range });
    for (const u of out) {
      units++;
      assert.ok(u.start_ms >= range.startMs - RANGE_SLACK_MS, `starts ${u.start_ms}, before ${range.startMs} - slack`);
      assert.ok(u.end_ms <= Math.min(range.endMs + RANGE_SLACK_MS, t), `ends ${u.end_ms}, after ${range.endMs} + slack`);
    }
    // And nothing inside was dropped: every segment that is in the range is in some unit's text.
    const text = out.map((u) => u.text).join(" ");
    for (const s of segs) if (inScope(s, range) && s.start_ms < t) assert.ok(text.includes(s.text), `${s.text} is in the range and was left out`);
    for (const s of segs) if (!inScope(s, range)) assert.ok(!text.includes(s.text), `${s.text} is out of the range and got in`);
  }
  assert.ok(units > 300, "the property was exercised");
});

test("units of a range are cut as units always are: about two minutes of WHOLE segments, from the first one in", () => {
  const segs = Array.from({ length: 60 }, (_, i) => seg(i * 10_000, (i + 1) * 10_000, `Segment ${i}`));
  const out = buildTranscriptUnits(segs, { durationMs: 600_000, range: { startMs: 120_000, endMs: 360_000 } });
  assert.deepEqual(out.map((u) => [u.n, u.start_ms, u.end_ms]), [[1, 120_000, 240_000], [2, 240_000, 360_000]], "numbered from 1, as a unit always is");
  assert.ok(out.every((u) => u.end_ms - u.start_ms <= TRANSCRIPT_UNIT_WINDOW_MS));
});

test("a range that holds no segment makes no units, which is 'no text': the refusal already in place", () => {
  const segs = [seg(0, 10_000), seg(10_000, 20_000)];
  assert.deepEqual(buildTranscriptUnits(segs, { durationMs: 20_000, range: { startMs: 1_000, endMs: 4_000 } }), []);
  assert.deepEqual(buildTranscriptUnits(segs, { durationMs: 20_000, range: { startMs: 500_000, endMs: 600_000 } }), []);
});

test("the range is read from the two columns the way the screen reads them: both set and sane, or none", () => {
  for (const [a, b] of [[20_000, 50_000], [null, null], [20_000, null], [null, 50_000], [50_000, 20_000], [5, 5], [-1, 5], ["20", "50"], [undefined, undefined], [0, 1], [0.5, 9]]) {
    const here = scopeFromColumns(a, b);
    const there = rangeFromColumns(a, b);
    assert.deepEqual(here, there, `${a},${b}: the function and the browser must agree on what a range is`);
  }
});

test("scopes compare by both ends, and no scope equals only no scope", () => {
  assert.equal(sameScope(null, null), true);
  assert.equal(sameScope({ startMs: 1, endMs: 2 }, { startMs: 1, endMs: 2 }), true);
  assert.equal(sameScope({ startMs: 1, endMs: 2 }, { startMs: 1, endMs: 3 }), false);
  assert.equal(sameScope({ startMs: 0, endMs: 2 }, { startMs: 1, endMs: 2 }), false);
  assert.equal(sameScope({ startMs: 1, endMs: 2 }, null), false);
  assert.equal(sameScope(null, { startMs: 1, endMs: 2 }), false);
});

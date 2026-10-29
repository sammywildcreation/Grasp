import test from "node:test";
import assert from "node:assert/strict";
import { formatMediaTime, segmentAt } from "./media-time.ts";

test("times read as a clock does, rounding down", () => {
  assert.equal(formatMediaTime(0), "0:00");
  assert.equal(formatMediaTime(999), "0:00");
  assert.equal(formatMediaTime(1000), "0:01");
  assert.equal(formatMediaTime(247_000), "4:07");
  assert.equal(formatMediaTime(3_599_999), "59:59");
  assert.equal(formatMediaTime(3_600_000), "1:00:00");
  assert.equal(formatMediaTime(3_729_000), "1:02:09");
});

test("nonsense is zero, never NaN on screen", () => {
  assert.equal(formatMediaTime(Number.NaN), "0:00");
  assert.equal(formatMediaTime(-5), "0:00");
  assert.equal(formatMediaTime(Infinity), "0:00");
});

test("the segment being spoken is the last one that has started", () => {
  const segs = [{ start_ms: 0 }, { start_ms: 6000 }, { start_ms: 9000 }];
  assert.equal(segmentAt(segs, 0), segs[0]);
  assert.equal(segmentAt(segs, 5999), segs[0]);
  assert.equal(segmentAt(segs, 6000), segs[1]);
  assert.equal(segmentAt(segs, 99999), segs[2]);
  assert.equal(segmentAt([], 10), null);
  assert.equal(segmentAt([{ start_ms: 500 }], 100), null);
});

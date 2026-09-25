import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPageRange, formatPagesCovered } from "./page-range.ts";

test("page ranges are never wider than what was measured", async (t) => {
  await t.test("a single page", () => {
    assert.equal(formatPageRange([3]), "3");
    assert.equal(formatPagesCovered([3]), "page 3");
  });

  await t.test("a contiguous run collapses", () => {
    assert.equal(formatPageRange([1, 2]), "1–2");
    assert.equal(formatPagesCovered([1, 2]), "pages 1–2");
  });

  await t.test("a gap is never bridged", () => {
    // The whole point: {1,2,9} must not print as 1-9.
    assert.equal(formatPageRange([1, 2, 9]), "1–2 and 9");
  });

  await t.test("three runs read as a list", () => {
    assert.equal(formatPageRange([1, 4, 5, 9]), "1, 4–5 and 9");
  });

  await t.test("order and duplicates do not matter", () => {
    assert.equal(formatPageRange([9, 2, 1, 2]), "1–2 and 9");
  });

  await t.test("nothing covered says nothing", () => {
    assert.equal(formatPageRange([]), "");
    assert.equal(formatPagesCovered([]), "");
  });

  await t.test("junk is dropped rather than printed", () => {
    assert.equal(formatPageRange([1, NaN, 2]), "1–2");
  });
});

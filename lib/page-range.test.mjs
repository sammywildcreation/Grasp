import { test } from "node:test";
import assert from "node:assert/strict";
import { coveringLabel, formatPageRange, formatPageSentence } from "./page-range.ts";

test("page ranges are never wider than what was measured", async (t) => {
  await t.test("a single page", () => {
    assert.equal(formatPageRange([3]), "3");
  });

  await t.test("a contiguous run collapses", () => {
    assert.equal(formatPageRange([1, 2]), "1–2");
  });

  await t.test("a gap is never bridged", () => {
    // The whole point: {1,2,9} must not print as 1-9.
    assert.equal(formatPageRange([1, 2, 9]), "1–2, 9");
  });

  await t.test("runs read as a scannable list, not a sentence", () => {
    assert.equal(formatPageRange([1, 4, 5, 9]), "1, 4–5, 9");
  });

  await t.test("order and duplicates do not matter", () => {
    assert.equal(formatPageRange([9, 2, 1, 2]), "1–2, 9");
  });

  await t.test("nothing covered says nothing", () => {
    assert.equal(formatPageRange([]), "");
  });

  await t.test("junk is dropped rather than printed", () => {
    assert.equal(formatPageRange([1, NaN, 2]), "1–2");
  });
});

test("the sentence form takes an and, the label form does not", async (t) => {
  await t.test("one page", () => {
    assert.equal(formatPageSentence([13]), "Page 13");
  });

  await t.test("the case from the bug", () => {
    assert.equal(formatPageSentence([13, 14, 20]), "Pages 13–14 and 20");
  });

  await t.test("two separate pages", () => {
    assert.equal(formatPageSentence([5, 9]), "Pages 5 and 9");
  });

  await t.test("still never bridges a gap", () => {
    assert.equal(formatPageSentence([1, 2, 9]), "Pages 1–2 and 9");
  });

  await t.test("nothing says nothing", () => {
    assert.equal(formatPageSentence([]), "");
  });
});

test("coveringLabel", async (t) => {
  await t.test("one page of a known length", () => {
    assert.equal(coveringLabel([15], 27), "Covering page 15 of 27");
  });

  await t.test("several pages keep their gaps", () => {
    assert.equal(coveringLabel([13, 14, 20], 27), "Covering pages 13–14 and 20 of 27");
  });

  await t.test("an unknown length is left off, not guessed", () => {
    assert.equal(coveringLabel([15], null), "Covering page 15");
    assert.equal(coveringLabel([15], 0), "Covering page 15");
  });

  await t.test("no pages says nothing", () => {
    assert.equal(coveringLabel([], 27), "");
  });
});

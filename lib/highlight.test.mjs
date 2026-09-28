import { strict as assert } from "node:assert";
import test from "node:test";
import { locateRange, renderedPattern } from "./highlight.ts";

/**
 * Applies a located range to the same array of strings the lengths came from,
 * so a test asserts on the text that would actually be highlighted rather than
 * on four numbers.
 */
function slice(parts, start, end) {
  const at = locateRange(parts.map((p) => p.length), start, end);
  if (!at) return null;
  if (at.startIndex === at.endIndex) {
    return parts[at.startIndex].slice(at.startOffset, at.endOffset);
  }
  const first = parts[at.startIndex].slice(at.startOffset);
  const middle = parts.slice(at.startIndex + 1, at.endIndex).join("");
  const last = parts[at.endIndex].slice(0, at.endOffset);
  return first + middle + last;
}

test("a range inside one node", () => {
  assert.equal(slice(["impact measurement"], 7, 18), "measurement");
});

test("a range split across two nodes — the case this exists for", () => {
  // pdf.js puts each text item in its own span; a phrase routinely starts in
  // one and ends in the next.
  assert.equal(slice(["impact ", "measurement"], 0, 18), "impact measurement");
  assert.equal(slice(["impact ", "measurement"], 3, 10), "act mea");
});

test("a range spanning three or more nodes keeps the middle", () => {
  assert.equal(slice(["out", "puts and out", "comes"], 0, 20), "outputs and outcomes");
});

test("a word split mid-way across spans, which pdf.js really does", () => {
  assert.equal(slice(["measure", "ment"], 0, 11), "measurement");
});

test("empty text nodes are stepped over, not stopped on", () => {
  // pdf.js emits them. A boundary landing on one used to collapse the range.
  assert.equal(slice(["impact", "", " measurement"], 0, 18), "impact measurement");
  assert.equal(slice(["", "impact", ""], 0, 6), "impact");
  assert.equal(slice(["impact", "", ""], 0, 6), "impact");
});

test("a start exactly on a node boundary belongs to the node after it", () => {
  assert.equal(slice(["impact ", "measurement"], 7, 18), "measurement");
  const at = locateRange([7, 11], 7, 18);
  assert.equal(at.startIndex, 1);
  assert.equal(at.startOffset, 0);
});

test("an end exactly on a node boundary belongs to the node before it", () => {
  const at = locateRange([7, 11], 0, 7);
  assert.equal(at.endIndex, 0);
  assert.equal(at.endOffset, 7);
});

test("a range running past the end is clamped, not refused", () => {
  assert.equal(slice(["impact"], 0, 999), "impact");
});

test("nonsense ranges are refused rather than guessed at", () => {
  assert.equal(locateRange([10], 5, 5), null, "zero width");
  assert.equal(locateRange([10], 6, 3), null, "reversed");
  assert.equal(locateRange([10], -1, 4), null, "negative start");
  assert.equal(locateRange([10], 10, 12), null, "starts past the end");
  assert.equal(locateRange([], 0, 4), null, "no nodes");
  assert.equal(locateRange([0, 0], 0, 1), null, "only empty nodes");
});

test("the pattern matches across a break with no whitespace at all", () => {
  // Text nodes are concatenated with no separator, so a phrase broken across
  // two spans arrives as one word. The needle's space has to match nothing.
  assert.match("impactmeasurement", renderedPattern("impact measurement"));
});

test("the pattern matches across real whitespace, including newlines", () => {
  assert.match("impact  \n measurement", renderedPattern("impact measurement"));
  assert.match("impact measurement", renderedPattern("impact measurement"));
});

test("the pattern ignores case", () => {
  assert.match("Impact Measurement", renderedPattern("impact measurement"));
});

test("regex metacharacters in a query are literal", () => {
  // Someone searching for "(a)" or "c++" must not blow up the pattern.
  assert.match("see (a) below", renderedPattern("(a)"));
  assert.match("written in c++", renderedPattern("c++"));
  assert.doesNotMatch("see a below", renderedPattern("(a)"));
});

test("the pattern finds every occurrence, not just the first", () => {
  const found = [..."impact and impact".matchAll(renderedPattern("impact"))];
  assert.equal(found.length, 2);
});

test("a multi-space query collapses to one flexible gap per word", () => {
  assert.match("outputsandoutcomes", renderedPattern("outputs   and   outcomes"));
});

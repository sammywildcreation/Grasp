import { strict as assert } from "node:assert";
import test from "node:test";
import { pickCurrentPage } from "./reader.ts";

const at = (...tops) => tops.map((top, i) => ({ page: i + 1, top }));

test("the current page is the last one whose top has crossed the line", () => {
  // Pages 1 and 2 are above the line, 3 is below: the reader is on 2.
  assert.equal(pickCurrentPage(at(-900, -40, 500), 0), 2);
  assert.equal(pickCurrentPage(at(-900, -800, -10), 0), 3);
});

test("at the very top, before anything has crossed, it is the first page", () => {
  // This is the case an intersection band got wrong: it reported nothing, so
  // the readout was blank until the reader scrolled.
  assert.equal(pickCurrentPage(at(20, 900, 1800), 0), 1);
});

test("a page exactly on the line counts as crossed", () => {
  assert.equal(pickCurrentPage(at(-500, 0, 700), 0), 2);
});

test("the line is not assumed to be zero", () => {
  // It is the bottom of the sticky header, which is measured, not constant.
  assert.equal(pickCurrentPage(at(10, 130, 800), 136), 2);
  assert.equal(pickCurrentPage(at(10, 130, 800), 100), 1);
});

test("order of the input does not decide the answer", () => {
  const pages = [
    { page: 3, top: 500 },
    { page: 1, top: -900 },
    { page: 2, top: -40 },
  ];
  assert.equal(pickCurrentPage(pages, 0), 2);
});

test("at the bottom of the scroll, the last page is current", () => {
  // Page 3's top never reaches the line: there is nothing below it to scroll.
  // Without this the final page of every document is unreachable.
  assert.equal(pickCurrentPage(at(-1400, -700, 200), 0), 2);
  assert.equal(pickCurrentPage(at(-1400, -700, 200), 0, true), 3);
});

test("atEnd takes the highest page, not the last in the array", () => {
  const pages = [
    { page: 2, top: -700 },
    { page: 40, top: 200 },
    { page: 39, top: -100 },
  ];
  assert.equal(pickCurrentPage(pages, 0, true), 40);
});

test("no pages at all is null, not page one", () => {
  // Nothing has laid out yet; claiming page 1 would be a guess.
  assert.equal(pickCurrentPage([], 0), null);
});

/**
 * The enough-text rule for links (14 Nov 2026): a page is worth adding when the generators can make their smallest quiz or deck from it, measured by the generators' own
 * functions. Plain values, so the boundary is exact.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { linkTextVerdict, MIN_LINK_CHUNKS } from "./link-text.ts";
import { EMPTY_PAGE_MAX_CHARS } from "./citations.ts";

const sentence = (n, tag) => `${tag} `.padEnd(n - 1, "x") + ".";
/** A part whose chunks alternate a stub and a 1199-character sentence (a stub cannot join the next sentence: together they are over 1200). */
const stubby = (pairs) => Array.from({ length: pairs }, () => `${sentence(100, "stub")} ${sentence(1199, "big")}`).join(" ");
const askable = (n) => Array.from({ length: n }, (_, i) => `${sentence(1150, `Paragraph ${i + 1} says`)}`).join("\n\n");

test("five askable chunks is the line: the smallest quiz or deck the product offers", () => {
  assert.equal(MIN_LINK_CHUNKS, 5);
  assert.equal(linkTextVerdict(askable(4)).enough, false);
  assert.equal(linkTextVerdict(askable(5)).enough, true);
  assert.equal(linkTextVerdict(askable(4)).chunks, 4);
  assert.equal(linkTextVerdict(askable(8)).enough, true);
});

test("a chunk of EMPTY_PAGE_MAX_CHARS or fewer is not askable, so a page of stubs between long sentences does not count them", () => {
  const v = linkTextVerdict(stubby(3));
  assert.equal(v.chunks, 3, JSON.stringify(v));
  assert.equal(v.enough, false);
  assert.ok(sentence(100, "stub").length <= EMPTY_PAGE_MAX_CHARS);
  assert.equal(linkTextVerdict(stubby(5)).enough, true);
});

test("nothing and a title are not enough", () => {
  assert.deepEqual(linkTextVerdict(""), { enough: false, chunks: 0, words: 0, chars: 0 });
  assert.equal(linkTextVerdict("Rick Astley - Never Gonna Give You Up").enough, false);
});

test("the words are counted as words, and the characters as characters", () => {
  const v = linkTextVerdict("One two three four. " + "five ".repeat(10));
  assert.equal(v.words, 14);
  assert.ok(v.chars > 50);
});

import test from "node:test";
import assert from "node:assert/strict";
import { partWords, wordsFor } from "./part-words.ts";
import { fallbackTitle, pasteState, PASTE_COPY } from "./text-paste.ts";
import { MAX_TEXT_CHARS, TEXT_REFUSALS } from "../supabase/functions/_shared/text-parts.ts";
import { workingCopy } from "./upload-status.ts";

test("partWords says part wherever a sentence said page, in every case and form", () => {
  assert.equal(partWords("Page 3"), "Part 3");
  assert.equal(partWords("Pages 13–14 and 20 had nothing to summarise."), "Parts 13–14 and 20 had nothing to summarise.");
  assert.equal(partWords("This summary covers 4 of 9 pages."), "This summary covers 4 of 9 parts.");
  assert.equal(partWords("each one showing the page it came from"), "each one showing the part it came from");
  assert.equal(partWords("Covering page 15 of 27"), "Covering part 15 of 27");
  assert.equal(partWords("PAGE 2 and PAGES"), "PART 2 and PARTS");
});

test("the browser's own page is kept: 'leave the page' is not a page of the source", () => {
  assert.equal(partWords("This keeps going if you leave the page."), "This keeps going if you leave the page.");
  assert.equal(partWords("Leave the page. Page 4 is long."), "Leave the page. Part 4 is long.");
});

test("a word that merely contains page is left alone", () => {
  assert.equal(partWords("pagination, a homepage and a webpage"), "pagination, a homepage and a webpage");
});

test("a document's sentences are never touched: wordsFor(false) is the identity", () => {
  const s = "Page 3 of 9 pages";
  assert.equal(wordsFor(false)(s), s);
  assert.equal(wordsFor(true)(s), "Part 3 of 9 parts");
});

test("the paste screen: empty text says nothing and cannot be added; a short one cannot and is told why, quietly; a long one is an error", () => {
  assert.deepEqual(pasteState(""), { text: null, canAdd: false, line: null });
  assert.deepEqual(pasteState("   \n "), { text: null, canAdd: false, line: null });
  const short = pasteState("a few words");
  assert.equal(short.canAdd, false);
  assert.deepEqual(short.line, { tone: "hint", text: TEXT_REFUSALS.too_short });
  const long = pasteState("a".repeat(MAX_TEXT_CHARS + 5));
  assert.equal(long.canAdd, false);
  assert.deepEqual(long.line, { tone: "error", text: TEXT_REFUSALS.too_long });
  const ok = pasteState("Plain words. ".repeat(40));
  assert.equal(ok.canAdd, true);
  assert.equal(ok.line, null);
  assert.ok(ok.text && ok.text.length > 200);
});

test("the fallback title is honest: it says what the thing is and when, and claims nothing about its content", () => {
  assert.equal(fallbackTitle(new Date(2026, 10, 13)), "Pasted text · 13 Nov");
});

test("Sam's placeholder is verbatim, and the working screen for a pasted text never says page", () => {
  assert.equal(PASTE_COPY.placeholder, "Paste or type your text here — notes, an article, a transcript.");
  for (const status of ["uploading", "processing"]) {
    const c = workingCopy(status, "text");
    assert.ok(!/\bpages?\b/i.test(`${c.title} ${c.line}`));
  }
  assert.equal(workingCopy("processing", "document").line, "Grasp is going through it page by page.");
});

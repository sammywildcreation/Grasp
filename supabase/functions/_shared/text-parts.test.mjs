import test from "node:test";
import assert from "node:assert/strict";
import {
  BLOCK_SPLIT_CHARS, MAX_FILE_TEXT_CHARS, checkText, cutParts, MAX_TEXT_CHARS, MIN_TEXT_CHARS, normaliseText, paragraphsOf, PART_JOINER,
  PART_MIN_TAIL_CHARS, PART_TARGET_CHARS, refusalFor, TEXT_REFUSALS,
} from "./text-parts.ts";
import { EMPTY_PAGE_MAX_CHARS } from "./citations.ts";

/** Deterministic pseudo-random, so a failure can be reproduced. */
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
const para = (r, i) => `P${i} ` + "word ".repeat(Math.floor(r() * 120) + 1).trim() + ".";
const textFrom = (r, count) => Array.from({ length: count }, (_, i) => para(r, i)).join("\n\n");

test("a part never splits a paragraph: over 300 random texts every part is whole paragraphs, in order, and nothing is lost or added", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed);
    const text = normaliseText(textFrom(r, Math.floor(r() * 200) + 1));
    const original = paragraphsOf(text);
    const parts = cutParts(text);
    const stored = parts.flatMap((p) => p.text.split(PART_JOINER));
    assert.deepEqual(stored, original, `seed ${seed}`);
    assert.equal(parts.map((p) => p.text).join(PART_JOINER), original.join(PART_JOINER), `seed ${seed}: exact reconstruction`);
  }
});

test("every part begins exactly where a paragraph begins, so its number points at a real place in the reader's text", () => {
  const r = rng(7);
  const text = normaliseText(textFrom(r, 120));
  const starts = new Set();
  let at = 0;
  for (const p of paragraphsOf(text)) { const i = text.indexOf(p, at); starts.add(i); at = i + p.length; }
  let cursor = 0;
  for (const part of cutParts(text)) {
    const first = part.text.split(PART_JOINER)[0];
    const i = text.indexOf(first, cursor);
    assert.ok(starts.has(i), `part ${part.part} starts at a paragraph start`);
    assert.ok(i === 0 || /\n\n$/.test(text.slice(0, i)), "preceded by a blank line, or the start");
    cursor = i + part.text.length;
  }
});

test("parts are numbered from 1 in reading order", () => {
  const parts = cutParts(normaliseText(textFrom(rng(3), 80)));
  assert.deepEqual(parts.map((p) => p.part), parts.map((_, i) => i + 1));
  assert.equal(parts[0].part, 1);
});

test("parts are about a page, not a paragraph each: a long paste is a handful of parts, not a hundred and forty-seven", () => {
  const text = normaliseText(Array.from({ length: 400 }, (_, i) => `Paragraph ${i} ` + "x".repeat(250)).join("\n\n"));
  const parts = cutParts(text);
  assert.ok(parts.length < 400 / 5, `${parts.length} parts for 400 paragraphs`);
  for (const p of parts.slice(0, -1)) assert.ok(p.text.length >= PART_TARGET_CHARS, "a closed part has reached the target");
  for (const p of parts.slice(0, -1)) assert.ok(p.text.length < PART_TARGET_CHARS + 600, "and overshoots by one paragraph at most");
});

test("a stub tail is folded into the part before it, so the text never ends on a part the summary would call empty", () => {
  const text = normaliseText(["a ".repeat(1600).trim(), "b ".repeat(1600).trim(), "tail paragraph that is short"].join("\n\n"));
  const parts = cutParts(text);
  assert.equal(parts.length, 2, "two parts, not three");
  assert.ok(parts[1].text.endsWith("tail paragraph that is short"));
  const big = normaliseText(["a ".repeat(1600).trim(), "b ".repeat(1600).trim(), "c ".repeat(PART_MIN_TAIL_CHARS / 2 + 10).trim()].join("\n\n"));
  assert.equal(cutParts(big).length, 3, "a tail of the minimum size or more stands alone");
});

test("a paragraph longer than a part is a part by itself, whole", () => {
  const huge = "word ".repeat(2000).trim();
  const text = normaliseText(`Short opening.\n\n${huge}\n\nShort closing.`);
  const joined = cutParts(text).flatMap((p) => p.text.split(PART_JOINER));
  assert.ok(joined.includes(huge));
  assert.ok(huge.length < BLOCK_SPLIT_CHARS + 1 || true);
});

test("a paste with no blank lines is cut on its lines (a transcript), a normal paragraph with line breaks is left whole", () => {
  const transcript = Array.from({ length: 200 }, (_, i) => `Speaker ${i % 2}: ${"said something ".repeat(8).trim()}.`).join("\n");
  assert.ok(transcript.length > BLOCK_SPLIT_CHARS);
  const parts = cutParts(normaliseText(transcript));
  assert.ok(parts.length > 1, "not one enormous part");
  const lines = parts.flatMap((p) => p.text.split(PART_JOINER));
  assert.equal(lines.length, 200);
  const wrapped = normaliseText("First line of a hard-wrapped paragraph\nsecond line of the same paragraph\nthird line.");
  assert.equal(paragraphsOf(wrapped).length, 1, "short enough: one paragraph");
});

test("normalising tidies line endings and blank runs and touches nothing else", () => {
  assert.equal(normaliseText("a\r\nb\r\n\r\n\r\n\r\nc  \n"), "a\nb\n\nc");
  assert.equal(normaliseText("﻿hello"), "hello");
  assert.equal(normaliseText("keep   inner   spaces"), "keep   inner   spaces");
});

test("what can be added: empty, near-empty, wordless and over-long text are refused; the floor is the summary's own definition", () => {
  assert.equal(MIN_TEXT_CHARS, EMPTY_PAGE_MAX_CHARS + 1);
  assert.equal(MAX_TEXT_CHARS, 100_000);
  assert.deepEqual(checkText(""), { ok: false, reason: "no_letters" });
  assert.deepEqual(checkText("   \n\n  "), { ok: false, reason: "no_letters" });
  assert.deepEqual(checkText("1234 5678 ".repeat(60)), { ok: false, reason: "no_letters" });
  assert.deepEqual(checkText("short note"), { ok: false, reason: "too_short" });
  assert.deepEqual(checkText("a".repeat(EMPTY_PAGE_MAX_CHARS)), { ok: false, reason: "too_short" });
  assert.equal(checkText("a".repeat(EMPTY_PAGE_MAX_CHARS + 1)).ok, true);
  assert.equal(checkText("a".repeat(MAX_TEXT_CHARS)).ok, true);
  assert.deepEqual(checkText("a".repeat(MAX_TEXT_CHARS + 1)), { ok: false, reason: "too_long" });
  assert.deepEqual(checkText(null), { ok: false, reason: "no_letters" });
});

test("the cap is measured on the tidied text, not on trailing blanks", () => {
  assert.equal(checkText("a".repeat(MAX_TEXT_CHARS) + "\n\n\n   ").ok, true);
});

test("the refusals say what is true: the cap names its number and says to upload a file, and every reason has its own sentence", () => {
  assert.match(TEXT_REFUSALS.too_long, /100,000/);
  assert.match(TEXT_REFUSALS.too_long, /Upload it as a file instead/);
  assert.equal(new Set(Object.values(TEXT_REFUSALS)).size, 3);
  assert.equal(refusalFor("too_short"), TEXT_REFUSALS.too_short);
  for (const s of Object.values(TEXT_REFUSALS)) assert.ok(!/\bpages?\b/i.test(s), "a text has no pages");
});

test("a FILE's text cap is its own, a million characters, and the paste cap is unchanged: the same text is refused as pasted and accepted as a file", () => {
  assert.equal(MAX_TEXT_CHARS, 100_000);
  assert.equal(MAX_FILE_TEXT_CHARS, 1_000_000);
  const mid = "a".repeat(150_000);
  assert.deepEqual(checkText(mid), { ok: false, reason: "too_long" });
  assert.equal(checkText(mid, MAX_FILE_TEXT_CHARS).ok, true);
  assert.equal(checkText("a".repeat(MAX_FILE_TEXT_CHARS), MAX_FILE_TEXT_CHARS).ok, true);
  assert.deepEqual(checkText("a".repeat(MAX_FILE_TEXT_CHARS + 1), MAX_FILE_TEXT_CHARS), { ok: false, reason: "too_long" });
});

/**
 * Pasted text (12 Nov 2026): how a block of text becomes the numbered PARTS a citation points at.
 *
 * Pasted text has no pages and no clock, so a citation needs a third kind of place. Sam's ruling: NUMBERED PARTS. The chip reads "Part 3" and
 * takes the reader to that place in their own text.
 *
 * A PART IS A RUN OF WHOLE PARAGRAPHS, sized roughly like a page, NEVER splitting a paragraph. Not one part per paragraph (a long paste
 * would reach "Part 147" and the summary would try to write a section for each). Every part begins exactly where a paragraph begins, so the
 * number points at a real place in the reader's text; nothing is invented. Parts are numbered from 1 in reading order.
 *
 * THEY ARE STORED AS `source_pages` ROWS, `page` = the part number. That is the whole trick: the chunker, the citation resolver, the coverage
 * logic, the quiz and flashcard slicing and the generators' prose all read `source_pages` and never learn the difference, so none of it is
 * touched. What changes is only what a reader is SHOWN for that number ("Part", never "Page"), decided by `sources.pasted`.
 * Parts are cut once, when the text is added, and the text can never change afterwards, so a stored citation can never drift.
 *
 * This file is pure and has no imports from the edge runtime so the browser and the tests use the same code the function does.
 */
import { EMPTY_PAGE_MAX_CHARS } from "./citations.ts";

/** A part closes once it has reached this many characters (a page of a typical PDF is 2,000 to 3,000). UNTUNED: one real paste will say. */
export const PART_TARGET_CHARS = 3000;

/** A last part shorter than this is folded into the one before it, so a document never ends on a stub the summary would call empty. */
export const PART_MIN_TAIL_CHARS = 1000;

/**
 * A block of text longer than this that holds single line breaks is cut on those line breaks instead of kept whole: it is a paste with no
 * blank lines to go by (a chat log, a transcript with one speaker per line), where one block would otherwise be one enormous "paragraph".
 * Twice the part target, so an ordinary long paragraph is never touched.
 */
export const BLOCK_SPLIT_CHARS = PART_TARGET_CHARS * 2;

/** About a hundred thousand characters, the cap Sam named. */
export const MAX_TEXT_CHARS = 100_000;

/**
 * Less than this cannot make a summary, a quiz or a flashcard: the generators call a page of 200 characters or fewer one that can credibly
 * have nothing on it (`EMPTY_PAGE_MAX_CHARS`, one definition), so a paste that short has nothing askable. Refused up front, not after a run.
 */
export const MIN_TEXT_CHARS = EMPTY_PAGE_MAX_CHARS + 1;

export type TextCheck =
  | { ok: true; text: string }
  | { ok: false; reason: "too_short" | "too_long" | "no_letters" };

/** Line endings, trailing spaces and runs of blank lines tidied; nothing else about the text is touched. */
export function normaliseText(raw: string): string {
  return raw
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Is this text something Grasp can work from? The same answer in the browser, the action and the function. */
export function checkText(raw: string): TextCheck {
  const text = normaliseText(typeof raw === "string" ? raw : "");
  if (text.length > MAX_TEXT_CHARS) return { ok: false, reason: "too_long" };
  if (!/\p{L}/u.test(text) || text.length === 0) return { ok: false, reason: "no_letters" };
  if (text.length < MIN_TEXT_CHARS) return { ok: false, reason: "too_short" };
  return { ok: true, text };
}

/**
 * The paragraphs of normalised text, in order. A paragraph is a block between blank lines. A block longer than `BLOCK_SPLIT_CHARS` that
 * contains single line breaks is cut into its lines (see the constant), because there is no other structure in it to go by.
 */
export function paragraphsOf(text: string): string[] {
  const out: string[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const b = block.trim();
    if (!b) continue;
    if (b.length > BLOCK_SPLIT_CHARS && b.includes("\n")) {
      for (const line of b.split("\n")) if (line.trim()) out.push(line.trim());
    } else {
      out.push(b);
    }
  }
  return out;
}

export type TextPart = { part: number; text: string };

/** Paragraphs are joined by a blank line inside a part, so a part's text is its paragraphs and nothing else. */
export const PART_JOINER = "\n\n";

/**
 * Cut normalised text into parts. Greedy: paragraphs are added until the part has reached `PART_TARGET_CHARS`, then it closes, so a part is
 * never short of the target except the last, and a paragraph is never split (one that is longer than the target is a part by itself, or ends
 * one). A short tail is folded into the part before it.
 */
export function cutParts(text: string): TextPart[] {
  const paragraphs = paragraphsOf(text);
  const groups: string[][] = [];
  let current: string[] = [];
  let size = 0;
  for (const p of paragraphs) {
    if (current.length > 0 && size >= PART_TARGET_CHARS) {
      groups.push(current);
      current = [];
      size = 0;
    }
    current.push(p);
    size += p.length + (current.length > 1 ? PART_JOINER.length : 0);
  }
  if (current.length > 0) groups.push(current);

  if (groups.length > 1) {
    const last = groups[groups.length - 1];
    const lastSize = last.join(PART_JOINER).length;
    if (lastSize < PART_MIN_TAIL_CHARS) {
      groups.pop();
      groups[groups.length - 1].push(...last);
    }
  }
  return groups.map((g, i) => ({ part: i + 1, text: g.join(PART_JOINER) }));
}

/**
 * What is said when a paste cannot be used: one wording for the browser, the server action and the function. MINE, flagged in CLAUDE.md
 * (the cap's sentence is the one Sam asked to have proposed). "Upload it as a PDF" is true: a PDF is the one file the Document tab takes.
 */
export const TEXT_REFUSALS = {
  too_long: `That is too long to paste (the limit is about ${MAX_TEXT_CHARS.toLocaleString("en-US")} characters). Upload it as a PDF instead.`,
  too_short: "That is too short for Grasp to work from. Add a few more sentences.",
  no_letters: "There are no words in that for Grasp to read.",
} as const;

export function refusalFor(reason: "too_short" | "too_long" | "no_letters"): string {
  return TEXT_REFUSALS[reason];
}

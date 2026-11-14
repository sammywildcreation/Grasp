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

/** About a hundred thousand characters: the cap on what is PASTED (nobody pastes a book, and a browser text box holding more is miserable). Uploaded files have their own, below. */
export const MAX_TEXT_CHARS = 100_000;

/**
 * The cap on the text of an UPLOADED Word or text file (13 Nov 2026, Sam's ruling: pasting and uploading are different acts). One million characters, chosen from
 * measurement so it is above normal use and the real guard is what people meet: real PDFs through Grasp's own extractor give 594 to 760 characters a page on
 * slide-like and mixed documents (a 152-page one is 93,828 characters, a 470-page one 357,091) and about 2,500 on dense prose, so a 400-page prose book is
 * about a million. Past this the run would also be a very large generation bill for one source. For a Word file the memory guard (`MAX_DOCUMENT_XML_BYTES`) usually
 * bites first (about 500,000 characters at ordinary markup), so this number is what a plain text file meets.
 */
export const MAX_FILE_TEXT_CHARS = 1_000_000;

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
export function checkText(raw: string, max: number = MAX_TEXT_CHARS): TextCheck {
  const text = normaliseText(typeof raw === "string" ? raw : "");
  if (text.length > max) return { ok: false, reason: "too_long" };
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

/** How a source with parts got here: typed or pasted into the box, or brought as a file (.txt or .docx). The words differ; the rules do not. */
export type TextVia = "paste" | "file";

/**
 * What is said when a paste cannot be used: one wording for the browser, the server action and the function. MINE, flagged in CLAUDE.md
 * (the cap's sentence is the one Sam asked to have proposed). "Upload it as a PDF" is true: a PDF is the one file the Document tab takes.
 */
export const TEXT_REFUSALS = {
  too_long: `That is too long to paste (the limit is about ${MAX_TEXT_CHARS.toLocaleString("en-US")} characters). Upload it as a file instead.`,
  too_short: "That is too short for Grasp to work from. Add a few more sentences.",
  no_letters: "There are no words in that for Grasp to read.",
} as const;

/**
 * The same refusals for a FILE (a .txt or .docx, 13 Nov 2026), plus the ones only a file can earn. MINE, flagged. Each says what is wrong and what
 * to do, and the two that blame the file (`not_text`, `not_docx`) never blame the reader.
 */
export const FILE_REFUSALS = {
  too_long: `This has more text than Grasp can take from one file (the limit is about ${MAX_FILE_TEXT_CHARS.toLocaleString("en-US")} characters). Try splitting it into smaller files.`,
  /** A Word file whose insides are too big for Grasp to open (the real, measured memory guard), however few words it seems to hold. */
  too_big: "This Word file is too large for Grasp to open. Try saving it again without extra formatting, or split it into smaller files.",
  too_short: "There is too little text in this file for Grasp to work from.",
  no_letters: "There are no words in this file for Grasp to read.",
  /** A file named .txt that is not text (a picture, a PDF, a zip, an unreadable encoding). */
  not_text: "This doesn't look like a text file, so Grasp can't read it.",
  /** A file named .docx that is not a Word file. */
  not_docx: "This isn't a Word (.docx) file, so Grasp can't read it. Save it as .docx from Word, or paste the text instead.",
  /** An older Word file (.doc) or a password-protected one: both are the same old container, which Grasp does not open. */
  old_word: "This is an older or password-protected Word file, which Grasp can't open. Save a copy as .docx without a password, or paste the text instead.",
  /** A Word file with no words in it at all: empty, or only pictures. */
  docx_empty: "There is no text in this Word file. Grasp does not read words inside images.",
} as const;

export type FileRefusal = keyof typeof FILE_REFUSALS;

export function refusalFor(reason: "too_short" | "too_long" | "no_letters", via: TextVia = "paste"): string {
  return via === "file" ? FILE_REFUSALS[reason] : TEXT_REFUSALS[reason];
}

/**
 * Byte guards on what is brought as a file, before anything is read. WORD 20 MB. TEXT 5 MB (14 Nov 2026, Sam's ruling): measured, a text file peaks at about 12 times its
 * size in memory (the decoded string, then `normaliseText`'s chained copies), so 20 MB peaked near 247 MB, very likely over what the runtime allows, and a big text file would
 * have CRASHED instead of being refused; 5 MB peaks near 100 MB. 5 MB is above any text under the million-character cap (at most about 4 MB in any encoding), so no
 * reader loses anything. The character cap above is what matters for the text itself.
 */
export const MAX_TXT_BYTES = 5 * 1024 * 1024;
export const MAX_DOCX_BYTES = 20 * 1024 * 1024;

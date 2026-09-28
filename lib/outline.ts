/**
 * The index, and how much it can be trusted.
 *
 * Three sources, in descending order of how much they are actually *the
 * document's* structure:
 *
 *   outline   the PDF's own bookmarks, written by whoever made the file.
 *   headings  inferred by `parsePageText` from the extracted text.
 *   pages     no structure at all, just the page list.
 *
 * **They must not look the same on screen.** The heading rule is deliberately
 * tight — it is documented as missing single-word headings like
 * "Introduction", because inventing a heading puts words on screen that are
 * not in the document. That is the right trade, and it means an inferred index
 * has holes. A reader scanning one and not finding a section needs to know
 * whether the document has no such section or whether Grasp merely failed to
 * spot it. So `kind` travels with the entries and the menu says which it is.
 */
import { parsePageText } from "./document-text";
import type { PageText } from "./search";

export type IndexEntry = { title: string; page: number; level: number };

export type IndexKind = "outline" | "headings" | "pages";

export type SourceIndex = { kind: IndexKind; entries: IndexEntry[] };

/** Rows straight out of `sources.outline`, which is `jsonb` and so is unknown. */
export function parseStoredOutline(value: unknown): IndexEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: IndexEntry[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") continue;
    const { title, page, level } = row as Record<string, unknown>;
    if (typeof title !== "string" || !title.trim()) continue;
    if (typeof page !== "number" || !Number.isFinite(page) || page < 1) continue;
    entries.push({
      title: title.trim(),
      page: Math.floor(page),
      level: typeof level === "number" && level > 0 ? Math.floor(level) : 0,
    });
  }
  return entries;
}

/**
 * Headings the extractor recovered, in reading order.
 *
 * Every entry is a real line of the document — `parsePageText` only promotes a
 * line it is confident about — so this under-reports rather than inventing.
 * Levels are flat: the text gives no nesting to recover.
 */
export function inferHeadings(pages: PageText[]): IndexEntry[] {
  const entries: IndexEntry[] = [];
  for (const { page, text } of [...pages].sort((a, b) => a.page - b.page)) {
    for (const block of parsePageText(text)) {
      if (block.type === "heading") {
        entries.push({ title: block.text, page, level: 0 });
      }
    }
  }
  return entries;
}

/** One entry per page, for a document with no recoverable structure at all. */
export function pageList(pages: PageText[]): IndexEntry[] {
  return [...pages]
    .sort((a, b) => a.page - b.page)
    .map(({ page }) => ({ title: `Page ${page}`, page, level: 0 }));
}

/**
 * The best index available, and which kind it is.
 *
 * A stored outline wins whenever it has entries. `[]` and `null` both fall
 * through — they mean "no outline to show", and which of the two it was is a
 * fact about extraction, not about what the reader can be given.
 */
export function buildIndex(
  storedOutline: unknown,
  pages: PageText[],
): SourceIndex {
  const outline = parseStoredOutline(storedOutline);
  if (outline.length > 0) return { kind: "outline", entries: outline };

  const headings = inferHeadings(pages);
  if (headings.length > 0) return { kind: "headings", entries: headings };

  return { kind: "pages", entries: pageList(pages) };
}

/**
 * What the menu says about itself.
 *
 * The inferred case names the limit rather than hinting at it. "Some headings
 * may be missing" is the honest summary of a rule that is tight on purpose,
 * and it tells a reader who cannot find a section which possibility they are
 * looking at.
 */
export const INDEX_NOTE: Record<IndexKind, string | null> = {
  outline: null,
  headings: "Found in the text. Some headings may be missing.",
  pages: "This document has no headings to list.",
};

/** The heading above the list, which also says what kind of index this is. */
export const INDEX_LABEL: Record<IndexKind, string> = {
  outline: "Contents",
  headings: "Headings",
  pages: "Pages",
};

/** The entry the reader is inside: the last one at or above the current page. */
export function activeEntry(
  entries: IndexEntry[],
  currentPage: number | null,
): number {
  if (currentPage === null) return -1;
  let active = -1;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].page <= currentPage) active = i;
    else break;
  }
  return active;
}

/**
 * The index, and how much it can be trusted.
 *
 * Two sources, in descending order of how much they are actually *the
 * document's* structure:
 *
 *   outline   the PDF's own bookmarks, written by whoever made the file.
 *   headings  inferred by `parsePageText` from the extracted text.
 *
 * And when there is neither, the index says so. **It does not fall back to a
 * page list** (dropped 29 Sep 2026). The right pill already navigates pages;
 * a list of page numbers labelled "index" claims a structure the document does
 * not have, which is the kind of thing this project keeps removing.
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
import { judgeOutline } from "../supabase/functions/_shared/outline";

export type IndexEntry = { title: string; page: number; level: number };

export type IndexKind = "outline" | "headings" | "none";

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
  for (const { page, text, headings } of [...pages].sort((a, b) => a.page - b.page)) {
    for (const block of parsePageText(text, headings)) {
      if (block.type === "heading") {
        entries.push({ title: block.text, page, level: 0 });
      }
    }
  }
  return entries;
}

/**
 * The best index available, and which kind it is.
 *
 * A stored outline wins whenever it has entries. `[]` and `null` both fall
 * through — they mean "no outline to show", and which of the two it was is a
 * fact about extraction, not about what the reader can be given.
 */
/**
 * A title that repeats is a LABEL, not a section (5 Dec 2026, Sam). One real book had 349 inferred headings, 309 of them five labels repeating ("Interpretation" 108
 * times); an Index cannot offer a choice between 108 identical entries. Only the INDEX drops them: those lines are genuinely headings in the running text and keep
 * their heading treatment there (the extractor is untouched).
 *
 * `REPEATED_TITLE_MIN` is 3: a title seen three or more times (case and spacing aside, nothing else folded) is dropped, EVERY occurrence of it, not all-but-the-first.
 * Chosen against five real books, not the one that raised it: at 2, real sections go ("Introduction", "Dark Mode", "Flat UI" each appear twice in a book whose
 * contents page names them); at 3 the entries removed from the other four books were all annotation labels or a promotional line ("Keep clear", "Our ebooks and
 * courses"), and no book had a real section title three times. Only INFERRED headings are filtered: a PDF's own bookmarks are the author's structure and are left alone.
 * Trailing numbers are NOT folded ("Chapter 1", "Chapter 2" are different sections).
 */
export const REPEATED_TITLE_MIN = 3;

const titleKey = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

export function dropRepeatedTitles(entries: IndexEntry[], min = REPEATED_TITLE_MIN): IndexEntry[] {
  const seen = new Map<string, number>();
  for (const e of entries) seen.set(titleKey(e.title), (seen.get(titleKey(e.title)) ?? 0) + 1);
  return entries.filter((e) => (seen.get(titleKey(e.title)) ?? 0) < min);
}

export function buildIndex(
  storedOutline: unknown,
  pages: PageText[],
): SourceIndex {
  const outline = parseStoredOutline(storedOutline);
  // A degenerate outline (every bookmark on one page, most on pages with no text) is dropped here too, by the same rule `extract-document` uses when it stores one,
  // so a source extracted before that rule existed gets it without a re-upload. Falls through to inferred headings.
  const rowPages = pages.map((p) => p.page);
  const useful = outline.length > 0 && judgeOutline(outline, rowPages, Math.max(0, ...rowPages)).ok;
  if (useful) return { kind: "outline", entries: outline };

  const headings = dropRepeatedTitles(inferHeadings(pages));
  if (headings.length > 0) return { kind: "headings", entries: headings };

  return { kind: "none", entries: [] };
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
  none: "No sections found in this document.",
};

/** The heading above the list, which also says what kind of index this is. */
export const INDEX_LABEL: Record<IndexKind, string> = {
  outline: "Contents",
  headings: "Headings",
  none: "Index",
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

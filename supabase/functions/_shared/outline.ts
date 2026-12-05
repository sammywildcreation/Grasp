/**
 * A PDF's own bookmarks, flattened into something an index can render.
 *
 * pdf.js returns the outline as a tree, with each node's destination either a
 * named string or an explicit array. Resolving a destination to a page number
 * is the part that needs the document, so it is injected rather than imported
 * — which also makes the flattening testable without a PDF.
 */

export type OutlineEntry = { title: string; page: number; level: number };

/** What pdf.js hands back. Only the parts this uses are named. */
export type RawOutlineNode = {
  title?: string;
  dest?: unknown;
  items?: RawOutlineNode[];
};

/** Resolves one destination to a 1-based page, or null when it cannot. */
export type ResolvePage = (dest: unknown) => Promise<number | null>;

/** Deeper than this is a table of contents nobody is scanning by eye. */
const MAX_LEVEL = 2;

/**
 * Depth-first, in reading order, with the tree's depth kept as `level`.
 *
 * **An entry whose destination will not resolve is dropped, not guessed at.**
 * A contents line that jumps to the wrong page is worse than one that is
 * missing: the reader trusts it, lands somewhere else, and has no way to tell
 * which entries can be trusted. Same rule as a citation whose chunk id we do
 * not recognise.
 */
export async function flattenOutline(
  nodes: RawOutlineNode[] | null | undefined,
  resolvePage: ResolvePage,
  level = 0,
): Promise<OutlineEntry[]> {
  if (!Array.isArray(nodes) || level > MAX_LEVEL) return [];

  const out: OutlineEntry[] = [];
  for (const node of nodes) {
    const title = (node?.title ?? "").trim();
    if (title) {
      const page = await resolvePage(node?.dest);
      if (page !== null && page > 0) out.push({ title, page, level });
    }
    out.push(...(await flattenOutline(node?.items, resolvePage, level + 1)));
  }
  return out;
}

/**
 * DEGENERATE OUTLINES (5 Dec 2026, Sam's ruling). A real 454-page book had 56 bookmarks that resolved without error and ALL pointed at page 2, which holds no
 * text: an Index of 56 chapters that open nothing. "Drop what will not resolve" cannot catch it, because these resolve. An Index that looks like a working feature until
 * someone taps it is worse than none, so a useless outline is rejected and the reader falls back to inferred headings (or "No sections found").
 *
 * ONE definition, used by `extract-document` when it stores the outline AND by the reader's `buildIndex` (so a source extracted before this still gets it, with no re-upload).
 *
 * What is degenerate, with at least `OUTLINE_MIN_ENTRIES` (3) entries (a smaller outline is never judged):
 *   - `one_page`: every entry resolves to the same page, in a document of at least `OUTLINE_ONE_PAGE_MIN_DOC_PAGES` (5, untuned) pages. A one- or two-page document
 *     can legitimately have all its sections on one page; a long book cannot have every chapter on one.
 *   - `no_row`: MORE THAN HALF the entries resolve to a page that has no row (no text, so nothing to open). One bad entry in a good outline is not this.
 * NOT rejected: a small outline that is merely concentrated (three entries on two pages), or a long one with a few dead entries (those render as plain text, not as links).
 */
export const OUTLINE_MIN_ENTRIES = 3;
export const OUTLINE_ONE_PAGE_MIN_DOC_PAGES = 5;

export type OutlineVerdict =
  | { ok: true }
  | { ok: false; reason: "one_page" | "no_row"; detail: string };

/** Numbers only, never a title: a title can quote the document and this goes in a log. */
export function judgeOutline(
  entries: ReadonlyArray<{ page: number }>,
  pagesWithRows: Iterable<number>,
  totalPages: number,
): OutlineVerdict {
  const n = entries.length;
  if (n < OUTLINE_MIN_ENTRIES) return { ok: true };
  const rows = new Set(pagesWithRows);

  const distinct = new Set(entries.map((e) => e.page));
  if (distinct.size === 1 && totalPages >= OUTLINE_ONE_PAGE_MIN_DOC_PAGES) {
    const only = [...distinct][0];
    return { ok: false, reason: "one_page", detail: `all ${n} entries point at page ${only}${rows.has(only) ? "" : ", which has no text"}, in a ${totalPages}-page document` };
  }

  // With no rows at all there is nothing to judge against: do not reject on an absence of evidence.
  if (rows.size > 0) {
    const dead = entries.filter((e) => !rows.has(e.page)).length;
    if (dead * 2 > n) return { ok: false, reason: "no_row", detail: `${dead} of ${n} entries point at pages with no text` };
  }
  return { ok: true };
}

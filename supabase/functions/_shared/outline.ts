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

/**
 * Page numbers a summary actually covers, written out.
 *
 * The rule this exists to keep: never show a range that has not been measured.
 * Coverage comes from the pages the accepted sections cite, and those are not
 * necessarily contiguous — a middle batch can fail while the ones either side
 * succeed. Printing "1–9" for pages {1,2,9} would be a plausible-looking lie
 * of exactly the kind the citation rule exists to prevent.
 */
export function formatPageRange(pages: number[]): string {
  const sorted = [...new Set(pages)].filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return "";

  const runs: [number, number][] = [];
  for (const page of sorted) {
    const last = runs[runs.length - 1];
    if (last && page === last[1] + 1) last[1] = page;
    else runs.push([page, page]);
  }

  // En dash for a span, because it is a range and not a subtraction.
  const parts = runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`));
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "page 3" or "pages 1–2", matching the count actually covered. */
export function formatPagesCovered(pages: number[]): string {
  const unique = new Set(pages.filter(Number.isFinite));
  if (unique.size === 0) return "";
  return `${unique.size === 1 ? "page" : "pages"} ${formatPageRange(pages)}`;
}

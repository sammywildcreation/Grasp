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
  // Comma-separated rather than "a, b and c": this is read after a
  // "Missing:" label, where it is a list to scan and not a sentence.
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ");
}


/**
 * The same runs, joined for a sentence rather than a label.
 *
 * "Pages 13, 14 and 20 had nothing to summarise" is prose, so it takes an
 * "and"; "Missing: 13, 14, 20" is a list to scan, so it does not. Same ranges
 * either way — neither ever bridges a gap it did not measure.
 */
export function formatPageSentence(pages: number[]): string {
  const sorted = [...new Set(pages)].filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return "";

  const parts = formatPageRange(sorted).split(", ");
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;

  return `${sorted.length === 1 ? "Page" : "Pages"} ${list}`;
}

/**
 * What the coverage sweep is working on, for the line under a summary that is
 * still being written: "Covering page 15 of 27".
 *
 * The pages are exactly the ones in the current call, taken from the row the
 * server wrote before making it — never inferred here. The total is the
 * document's own length and is left off when it is not known, rather than
 * guessed.
 */
export function coveringLabel(pages: number[], total: number | null): string {
  const sentence = formatPageSentence(pages);
  if (!sentence) return "";
  const lower = sentence[0].toLowerCase() + sentence.slice(1);
  return `Covering ${lower}${total ? ` of ${total}` : ""}`;
}

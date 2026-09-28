/**
 * The reader's spine: which page is being read, and how to ask for another.
 *
 * `scrollToSourcePage` in source-view.ts is already the shared "go to page N"
 * — page chips use it, and search and the index will too. What was missing is
 * the other direction: knowing which page the reader is actually on, so the
 * toolbar can say so and so a jump has something to jump from.
 *
 * The DOM glue lives in SourceBody, which owns the scroller. These are the
 * decisions inside it, kept pure so they can be tested: both have edge cases
 * that are easy to get wrong and invisible when they are.
 */

/**
 * The page the reader is on: the last one whose top has crossed the reading
 * line.
 *
 * The line is where a page lands when something scrolls to it — just under the
 * sticky header. So "page 7 is current" means page 7's top is at or above that
 * line and page 8's is not yet.
 *
 * **This replaced an intersection band, which was the wrong shape.** A band
 * from the header's bottom down a fixed percentage of the pane inverts to a
 * negative height whenever the header is taller than that percentage — and
 * then nothing intersects it, ever, so the readout stayed blank until a scroll
 * happened to drag a page through. Geometry with a silent failure mode, where
 * a comparison would do.
 *
 * Two ends, both of which the line alone gets wrong:
 *
 * - **At the very top**, nothing has crossed yet, and the answer is the first
 *   page rather than nothing.
 * - **At the very bottom**, the last page's top may never reach the line —
 *   there is no content below it left to scroll. Without `atEnd` the final
 *   page of every document is unreachable by the readout: it reports the
 *   second-to-last and stays there however far you scroll.
 */
export function pickCurrentPage(
  pages: { page: number; top: number }[],
  line: number,
  atEnd = false,
): number | null {
  if (pages.length === 0) return null;

  if (atEnd) {
    return pages.reduce((highest, p) => (p.page > highest.page ? p : highest)).page;
  }

  let current: number | null = null;
  let closest = -Infinity;
  for (const { page, top } of pages) {
    if (top <= line && top > closest) {
      closest = top;
      current = page;
    }
  }
  if (current !== null) return current;

  return pages.reduce((lowest, p) => (p.page < lowest.page ? p : lowest)).page;
}

/**
 * What a reader typed into the jump box, as a page number or nothing.
 *
 * Deliberately strict about what it accepts and forgiving about what it does
 * with it: "12abc" is a typo, not page 12, and guessing at it would send
 * someone somewhere they did not ask for. But a real number outside the
 * document is a reader overshooting, and clamping to the nearest real page is
 * what they meant.
 */
export function parsePageInput(
  raw: string,
  pageCount: number | null,
): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;

  const page = Number(trimmed);
  if (page < 1) return null;
  if (pageCount === null) return page;
  return Math.min(page, pageCount);
}

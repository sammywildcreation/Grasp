/**
 * How far a document's extraction has got, for the bar (5 Dec 2026). `extract-document` reads a long PDF in batches and writes two numbers to the source row between them:
 * `extract_cursor` (the next page to read) and `page_count` (the total, known from the first batch). Pages read over the total is the one honest figure there is: it is
 * a count of work done, not a guess at time left. Whole percent, rounded down so it never reads 100 before the last page is staged. Null while the total is unknown
 * (the first batch has not finished), when the bar stays indeterminate.
 */
export function percentRead(cursor: number | null | undefined, total: number | null | undefined): number | null {
  if (typeof cursor !== "number" || typeof total !== "number" || !Number.isInteger(cursor) || !Number.isInteger(total) || total < 1) return null;
  const read = Math.min(Math.max(cursor - 1, 0), total);
  return Math.floor((read / total) * 100);
}

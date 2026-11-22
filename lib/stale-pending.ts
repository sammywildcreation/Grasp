/**
 * A source that is still `pending` an hour after it was made has no job behind it (22 Nov 2026, Sam's ruling).
 *
 * `createUpload` and its siblings insert the row BEFORE the file is sent, so an upload that never completes (the tab closed while offline, a
 * crash) leaves a row that looks like a real source and opens to nothing. Rather than a server-side sweep (machinery to own for ever), the lists
 * simply stop returning it: this is a READ filter, applied where a person is shown their sources (Library, Home's snippet, the sidebar's Recent).
 *
 * THE PREDICATE: `status = 'pending'` AND `created_at` more than `STALE_PENDING_MS` ago. A row is `pending` only between its insert and the moment
 * the job claims it, which is seconds after the file is up, so a `pending` row that old is not an upload in flight.
 * THE WINDOW: one hour. Long enough for a slow upload of a large file on mobile data (the upload token itself lives two hours), short enough that an
 * orphan is gone from the list by the time anyone would come back to look for it.
 *
 * What it cannot tell apart: an orphan (no file) from a row whose file is up and whose job never started (`not_started`). It has no file check to
 * make (Storage is not in the query), so both leave the list after the window. The failure screen's Try again handles the second while the person is
 * still on it, and `PENDING_RETRY_AFTER_MS` lets the source page itself offer the retry.
 */
export const STALE_PENDING_MS = 60 * 60 * 1000;

/** How old a `pending` row must be before the source page offers to start its job. Younger than this, an upload is probably still arriving. */
export const PENDING_RETRY_AFTER_MS = 2 * 60 * 1000;

/** The cutoff as an ISO string: rows made at or after this are always shown. */
export function staleCutoff(now: number): string {
  return new Date(now - STALE_PENDING_MS).toISOString();
}

/** The PostgREST `or=` filter that hides a stale pending row: anything not pending, or made since the cutoff. */
export function visibleSourcesFilter(now: number = Date.now()): string {
  return `status.neq.pending,created_at.gte.${staleCutoff(now)}`;
}

/** Whether the source page should offer to start the job of a `pending` row. */
export function shouldOfferStart(status: string | null | undefined, createdAt: string | null | undefined, now: number = Date.now()): boolean {
  if (status !== "pending" || !createdAt) return false;
  const made = Date.parse(createdAt);
  return Number.isFinite(made) && now - made > PENDING_RETRY_AFTER_MS;
}

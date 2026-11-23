/**
 * A source that is `pending` past two minutes is STUCK (23 Nov 2026, Sam's ruling; it REPLACES the 22 Nov read filter that hid such rows after an hour).
 *
 * `createUpload` and its siblings insert the row BEFORE the file is sent, so an upload that never finishes leaves a row that looks real. Hiding it
 * could not tell an orphan (no file) from a row whose file IS up and whose job never started, and the second is the person's own upload. So nothing is
 * hidden any more: every source shows, a stuck one SAYS so (`STUCK_LABEL`, neutral), and the question "is the file up?" is asked for the ONE source somebody
 * opens (`lib/source-file.ts`), never for a row in a list.
 *
 * THE PREDICATE: `status = 'pending'` and made more than `PENDING_RETRY_AFTER_MS` ago. A row is `pending` only between its insert and the moment the job
 * claims it, which is seconds after the file is up; younger than two minutes an upload is probably still arriving, so a young row is unchanged.
 */
export const PENDING_RETRY_AFTER_MS = 2 * 60 * 1000;

/** The label a stuck row carries in the lists. Plain and neutral: a Library full of red rows reads as a broken app, and the explanation is one tap away. */
export const STUCK_LABEL = "Didn't finish";

/** The label a FAILED source carries in the lists (23 Nov 2026, Sam's words): the same neutral chip as `STUCK_LABEL`, never red. */
export const FAILED_LABEL = "Couldn't read it";

/** Whether a source's job ended in failure. A stuck row is `pending`, a failed one is `failed`: never both. */
export function isFailed(status: string | null | undefined): boolean {
  return status === "failed";
}

/** Whether a source is stuck: `pending`, and old enough not to be an upload still arriving. */
export function isStuck(status: string | null | undefined, createdAt: string | null | undefined, now: number = Date.now()): boolean {
  if (status !== "pending" || !createdAt) return false;
  const made = Date.parse(createdAt);
  return Number.isFinite(made) && now - made > PENDING_RETRY_AFTER_MS;
}

/**
 * When is an audio source's transcript still being made, and when does a page that was rendered on a half-finished one have to
 * look again? (9 Nov 2026.)
 *
 * The page is rendered once, on the server. A transcript lands first and its chapters are written seconds later, and the row only
 * says `ready` after the chapters step. A reader who opens the source in between (from the Library, the sidebar, another tab) was
 * handed a snapshot with the words and no chapters, and the Chapters tab told them Grasp "couldn't divide" the audio: a claim about
 * a step that had not finished, shown as though it had failed, and never corrected until they reloaded. The summary panel has watched
 * its row from the start; the reader now does the same.
 */

export type TranscriptStatus = "pending" | "processing" | "ready" | "failed" | "paused";

/**
 * Is the transcript, or its chapters, still on their way? A row says so itself. A source with NO row yet (a source whose work has not
 * been claimed) is pending exactly when the source is: no row on a finished source is a source with nothing, and that is not "pending".
 */
export function isTranscriptPending(status: string | null | undefined, sourceStatus: string | null | undefined): boolean {
  if (status === "pending" || status === "processing") return true;
  if (status == null) return sourceStatus === "pending" || sourceStatus === "processing";
  return false;
}

/** A status that will not change by itself: the page rendered before it has nothing more to wait for, and should be fetched again. */
export const isTranscriptSettled = (status: string): boolean => status === "ready" || status === "failed" || status === "paused";

/**
 * A row arrived from the watcher: should the page be fetched again? Once per wait: an event and a poll can both deliver the same
 * settled row, and two refreshes of a page with a player on it would be one too many.
 */
export const shouldRefreshForRow = (rowStatus: string, alreadyRefreshed: boolean): boolean =>
  isTranscriptSettled(rowStatus) && !alreadyRefreshed;

/**
 * What the reader does with each row the watcher delivers: fetch the page again, once, when the wait is over. The component calls
 * this and nothing else, so the decision is the one the tests drive through the real watcher. `reset` is a new wait.
 */
export function createRefreshOnce(refresh: () => void) {
  let done = false;
  return {
    onRow(row: { status: string }) {
      if (!shouldRefreshForRow(row.status, done)) return;
      done = true;
      refresh();
    },
    reset() {
      done = false;
    },
  };
}

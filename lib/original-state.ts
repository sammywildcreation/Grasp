/**
 * What becomes of the PLAYBACK file of an audio source (audio slice two, 7 Nov 2026; the file changed 9 Nov 2026).
 *
 * NAMING: this column family (`original_state`, `original_state_at`) and these identifiers were born when the second file WAS the
 * reader's original. Since 9 Nov 2026 it is a LISTENING COPY the browser makes (`LISTEN` in `lib/squeeze.ts`), because the original was
 * capped by the storage plan and a long file transcribed and then never played. The names were kept on purpose (renaming a column and
 * every reader of it is a migration for no behaviour); read "original" below as "the playback file".
 *
 * The browser uploads a small copy for transcription first and the listening copy afterwards, in the background. So the playback file
 * can be in four situations the page has to tell apart, and tell the truth about: there (or nothing to wait for), still on its way, left
 * behind (the reader closed the tab), or failed. A source in any of the last three is not broken: the transcript, chapters, summary,
 * quiz and flashcards all read the transcript. Only playback needs the file.
 */

/** Mirrors `sources.original_state`. Null: nothing to wait for (a document, or audio made before the two-file upload). */
export type OriginalState = "uploading" | "ready" | "failed" | null;

/**
 * How long an upload that is not running IN THIS TAB may have been going before the page calls it left behind. A page reloaded a
 * minute into an upload that another tab is still carrying must not tell the reader it failed; a source whose reader closed the
 * tab yesterday must not say "uploading" for ever. Ten minutes is the line between the two (untuned): past it the page offers the
 * file again, and choosing it again is harmless if the other upload is still alive (the same bytes to the same path).
 */
export const ORIGINAL_UPLOAD_GRACE_MS = 10 * 60 * 1000;

export type PlaybackState = "playable" | "uploading" | "left_behind" | "failed";

export function playbackState(a: {
  state: OriginalState;
  /** `sources.original_state_at`, an ISO time, or null. */
  stateAt: string | null;
  now: number;
  /** This tab holds the upload (`lib/original-upload.ts`). */
  activeHere: boolean;
}): PlaybackState {
  if (a.state === null || a.state === "ready") return "playable";
  if (a.state === "failed") return "failed";
  if (a.activeHere) return "uploading";
  const at = a.stateAt ? Date.parse(a.stateAt) : NaN;
  if (!Number.isFinite(at)) return "left_behind";
  return a.now - at <= ORIGINAL_UPLOAD_GRACE_MS ? "uploading" : "left_behind";
}

/** Can the reader be given something to press to bring the playback file back? Yes whenever it is not there and not on its way. */
export const canAddOriginalAgain = (p: PlaybackState): boolean => p === "left_behind" || p === "failed";

/**
 * The words, which are MINE and flagged (nothing was drawn). Honest about what still works, and about what the reader can do.
 */
export const ORIGINAL_COPY = {
  uploadingTitle: "Playback is still being prepared",
  uploadingBody:
    "You can read the transcript and use the summary, quiz and flashcards now. Playback will be ready when it finishes. Keep this tab open until then.",
  missingTitle: "This audio can't be played yet",
  missingBody:
    "Its copy for playback didn't finish, so there is nothing to play. The transcript, chapters, summary, quiz and flashcards all still work.",
  chooseAgain: "Choose the file again",
  notTheSameFile: "That doesn't look like the file you uploaded. Choose the same one.",
  retryFailed: "That didn't upload. Try again.",
} as const;

/** What the notice above the player says for a playback state, and whether it offers the file again. Null when there is nothing to say. */
export function noticeFor(p: PlaybackState): { title: string; body: string; canAddAgain: boolean } | null {
  if (p === "playable") return null;
  if (p === "uploading") return { title: ORIGINAL_COPY.uploadingTitle, body: ORIGINAL_COPY.uploadingBody, canAddAgain: false };
  return { title: ORIGINAL_COPY.missingTitle, body: ORIGINAL_COPY.missingBody, canAddAgain: true };
}

/** The file a reader chooses again must be the one they brought (`sources.size_bytes` is the size of THEIR file): the same size is the cheap check that catches the wrong one. */
export const isSameFile = (chosen: { size: number }, originalBytes: number | null): boolean =>
  originalBytes === null || chosen.size === originalBytes;

export type UploadStatus = "idle" | "uploading" | "processing" | "ready" | "failed";

/**
 * What the upload screen shows once a source row exists. A source is born `pending` and the job flips it to
 * `processing` only when it claims the work, so for a stretch after the upload (and again whenever a catch-up read or a
 * poll lands before the claim's write) the row legitimately says `pending`. That is "not started yet", not "nothing is
 * happening": the file is already up. The screen used to copy the row's status into its own state, so `pending` fell
 * through every branch of the render to the empty picker — the flicker. The row can only move the screen to a state the
 * screen has a view for; anything else leaves it where it is.
 */
export function nextUploadStatus(current: UploadStatus, rowStatus: string): UploadStatus {
  if (rowStatus === "ready" || rowStatus === "failed" || rowStatus === "processing") return rowStatus;
  return current;
}

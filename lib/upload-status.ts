import type { MediaNoun } from "./source-noun";

/** `squeezing` is the browser getting an audio file ready, before anything is uploaded (audio slice two). */
export type UploadStatus = "idle" | "squeezing" | "uploading" | "processing" | "ready" | "failed";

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

/** A finished source opens its own page, whatever its kind: the reader for a document, the player for audio. */
export function readyDestination(sourceId: string): string {
  return `/sources/${sourceId}`;
}

/** The words on the working screen. The product never says "processing" (Sam, 29 Oct 2026). */
export function workingCopy(status: "squeezing" | "uploading" | "processing", kind: "document" | "text" | MediaNoun): { title: string; line: string } {
  // Ruled copy (7 Nov 2026): a real percentage runs under it, because a silent minute is how people close the tab.
  if (status === "squeezing") return { title: "Getting your file ready", line: "Squeezing it down so it uploads quickly." };
  // No supporting line (Sam, 1 Dec 2026): "this part is quick" was untrue on a bad connection, and the percentage under the title says everything.
  if (status === "uploading") return { title: "Uploading", line: "" };
  // Pasted text (12 Nov 2026). Nothing here says "page": a pasted text has parts. MINE, flagged.
  if (kind === "text") return { title: "Reading your text", line: "Grasp is reading it through and giving it a name." };
  if (kind !== "document") {
    // The noun is the source's own (`source-noun.ts`). "A long audio takes a few minutes" reads awkwardly with the word
    // substituted literally (Sam's ruling); FLAGGED rather than reworded.
    return { title: `Listening to your ${kind}`, line: `Grasp is writing down every word. A long ${kind} takes a few minutes.` };
  }
  return { title: "Reading your document", line: "Grasp is going through it page by page." };
}

/** Shown when a failed source carries no reason of its own; a specific reason keeps its own wording. */
export const DOCUMENT_FAILED_FALLBACK = "Grasp couldn't read this document.";

"use client";

/**
 * Making and uploading an audio source's LISTENING COPY, in the background (audio slice two, changed 9 Nov 2026).
 *
 * It used to upload the reader's ORIGINAL, which the storage plan caps at 50 MB: a long file transcribed fine and then never played.
 * Now the browser makes a copy of its own, at a quality that is comfortable for speech and a size that always fits (`LISTEN` in
 * `lib/squeeze.ts`), and that is what the player plays. The reader keeps their own file.
 *
 * Not a component and not tied to one: it must keep going when the new-source screen unmounts (the reader is taken to the source as
 * soon as transcription is done, usually before this has finished), so it lives at module level and reports into the database when it
 * ends. The small copy that goes to transcription is made and uploaded FIRST by the upload screen; this is the second file, behind it.
 *
 * What it guarantees: whichever way it ends, the source row says so (`original_state`: the column keeps the name it was born with and
 * now describes the playback file). If the reader leaves before it ends, the row still says 'uploading' and the source page offers to
 * make it again (`lib/original-state.ts`): recoverable, not broken. It should now almost never fire the failed path; it stays as the net.
 */
import { createClient } from "@/lib/supabase/client";
import { finishOriginalUpload } from "@/app/(app)/actions";
import { LISTEN, makeListeningCopy } from "@/lib/squeeze";

export type ListeningTicket = { path: string; token: string };

const active = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Is THIS tab carrying the listening copy of this source? */
export const isPreparingListeningCopy = (sourceId: string): boolean => active.has(sourceId);

export function subscribeListeningCopies(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Leaving the tab ends the work; the reader is warned while it runs. The row will say 'uploading' and the page will offer the file again. */
function warnBeforeLeaving(e: BeforeUnloadEvent) {
  if (active.size === 0) return;
  e.preventDefault();
  e.returnValue = "";
}
let warning = false;

/**
 * Makes the listening copy from the reader's file, uploads it, and records how it went. Never throws: the result is the row's state.
 */
export async function prepareListeningCopy(sourceId: string, file: Blob, ticket: ListeningTicket): Promise<"ready" | "failed"> {
  active.add(sourceId);
  if (!warning && typeof window !== "undefined") {
    window.addEventListener("beforeunload", warnBeforeLeaving);
    warning = true;
  }
  notify();
  let bytes = 0;
  let ok = false;
  try {
    const copy = await makeListeningCopy(file);
    bytes = copy.blob.size;
    const { error } = await createClient()
      .storage.from("sources")
      .uploadToSignedUrl(ticket.path, ticket.token, copy.blob, { upsert: true, contentType: LISTEN.mimeType });
    ok = !error;
  } catch {
    ok = false;
  }
  let state: "ready" | "failed" = ok ? "ready" : "failed";
  try {
    // The server checks the object is really there, and exactly the size that was sent, before it says 'ready'.
    const res = await finishOriginalUpload(sourceId, ok, bytes);
    if (res.ok) state = res.state;
  } catch {
    // The row keeps saying 'uploading'; the page will call it left behind and offer the file again.
  }
  active.delete(sourceId);
  if (active.size === 0 && warning && typeof window !== "undefined") {
    window.removeEventListener("beforeunload", warnBeforeLeaving);
    warning = false;
  }
  notify();
  return state;
}

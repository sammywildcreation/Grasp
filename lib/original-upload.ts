"use client";

/**
 * The background upload of an audio source's ORIGINAL (audio slice two). Not a component and not tied to one: it must keep going
 * when the new-source screen unmounts (the reader is taken to the source as soon as transcription is done, usually long before a
 * large original has finished), so it lives at module level and reports into the database when it ends.
 *
 * What it guarantees: whichever way it ends, the source row says so (`original_state`). If the reader leaves before it ends, the
 * row still says 'uploading' and the source page offers to add the original again (`lib/original-state.ts`): recoverable, not broken.
 */
import { createClient } from "@/lib/supabase/client";
import { finishOriginalUpload } from "@/app/(app)/actions";

export type OriginalTicket = { path: string; token: string };

const active = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Is THIS tab carrying the upload of this source's original? */
export const isUploadingOriginal = (sourceId: string): boolean => active.has(sourceId);

export function subscribeOriginalUploads(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Leaving the tab ends the upload; the reader is warned while one is running. The row will say 'uploading' and the page will offer the file again. */
function warnBeforeLeaving(e: BeforeUnloadEvent) {
  if (active.size === 0) return;
  e.preventDefault();
  e.returnValue = "";
}
let warning = false;

/**
 * Uploads the original and records how it went. Never throws: the result is the row's state.
 */
export async function uploadOriginal(sourceId: string, file: Blob, ticket: OriginalTicket): Promise<"ready" | "failed"> {
  active.add(sourceId);
  if (!warning && typeof window !== "undefined") {
    window.addEventListener("beforeunload", warnBeforeLeaving);
    warning = true;
  }
  notify();
  let ok = false;
  try {
    const { error } = await createClient().storage.from("sources").uploadToSignedUrl(ticket.path, ticket.token, file, { upsert: true });
    ok = !error;
  } catch {
    ok = false;
  }
  let state: "ready" | "failed" = ok ? "ready" : "failed";
  try {
    // The server checks the object is really there, and the right size, before it says 'ready'.
    const res = await finishOriginalUpload(sourceId, ok);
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

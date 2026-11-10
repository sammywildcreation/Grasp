"use client";

/**
 * Where a video lives: on the reader's own machine, and nowhere else (video, 10 Nov 2026, Sam's ruling).
 *
 * A video is never uploaded. A 400 MB upload on mobile data is an abandoned upload, and Grasp is a study tool, not a storage locker. The
 * file the reader chose plays straight from disk, through a `blob:` URL that points at the File itself: nothing is read into memory or
 * sent anywhere, playback is instant, and seeking is the browser's own byte-range read of a local file.
 *
 * This module is the memory of WHICH file belongs to WHICH source, for as long as this tab is open: the upload screen registers the file
 * the moment it has been chosen, and the source page it lands on finds it here. It is module state (not React state, not storage)
 * because it must outlive the upload screen and be read by a page that mounts afterwards, and because a File cannot be persisted: a
 * reload, a new tab or a later visit finds nothing here, and the page says so and offers "Choose the file again".
 *
 * What it holds is bounded by what the reader chose: a handful of File handles (a File is a reference, not the bytes) and their object
 * URLs, which are revoked when a source is forgotten.
 */

type Entry = { file: File; url: string };

const entries = new Map<string, Entry>();
/** Sources whose local file this browser could not play (a codec it lacks): the page then falls back to the sound and says so. */
const unplayable = new Set<string>();
const listeners = new Set<() => void>();
// The snapshot React compares must change when, and only when, something does.
let version = 0;
const bump = () => {
  version++;
  listeners.forEach((l) => l());
};

export function subscribeLocalMedia(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const localMediaVersion = (): number => version;

/** The `blob:` URL of this source's local file, or null: not chosen in this tab, or one this browser could not play. */
export function localMediaUrl(sourceId: string): string | null {
  return entries.get(sourceId)?.url ?? null;
}
export const localMediaUnplayable = (sourceId: string): boolean => unplayable.has(sourceId);

export function rememberLocalFile(sourceId: string, file: File): void {
  const old = entries.get(sourceId);
  if (old) URL.revokeObjectURL(old.url);
  unplayable.delete(sourceId);
  entries.set(sourceId, { file, url: URL.createObjectURL(file) });
  bump();
}

export function forgetLocalFile(sourceId: string): void {
  const old = entries.get(sourceId);
  if (old) URL.revokeObjectURL(old.url);
  entries.delete(sourceId);
  unplayable.delete(sourceId);
  bump();
}

/** The browser's own player refused the local file: forget it (so the sound plays instead) and remember that it was refused. */
export function markLocalUnplayable(sourceId: string): void {
  const old = entries.get(sourceId);
  if (old) URL.revokeObjectURL(old.url);
  entries.delete(sourceId);
  unplayable.add(sourceId);
  bump();
}

/**
 * How long the browser says this video is, from its metadata, in ms; null when it cannot read it (so it could not play it either).
 * A throwaway element with `preload="metadata"`: the file is not decoded, only its header read.
 */
export function readVideoDurationMs(file: Blob, timeoutMs = 8000): Promise<number | null> {
  return new Promise((resolve) => {
    const el = document.createElement("video");
    const url = URL.createObjectURL(file);
    let done = false;
    const finish = (v: number | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    el.preload = "metadata";
    el.onloadedmetadata = () => finish(Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : null);
    el.onerror = () => finish(null);
    el.src = url;
  });
}

/** A length that differs from the stored one by more than this is not the same video (a container's metadata rounds; a different file does not). */
export const SAME_VIDEO_DURATION_TOLERANCE_MS = 1500;

export type SameVideo = { ok: true } | { ok: false; reason: "different_file" | "cannot_play" };

/**
 * Is the file chosen again the one that was brought? `sources.size_bytes` is the size of the reader's own file and `duration_ms` the
 * length the transcript found, so the same size AND (when the browser can say) the same length is the cheap check that catches the wrong
 * one. Pure: the duration is read by the caller. A null length means this browser cannot read the video at all, which is its own answer.
 */
export function sameVideo(
  chosen: { size: number },
  stored: { sizeBytes: number | null; durationMs: number | null },
  chosenDurationMs: number | null,
): SameVideo {
  if (stored.sizeBytes !== null && chosen.size !== stored.sizeBytes) return { ok: false, reason: "different_file" };
  if (chosenDurationMs === null) return { ok: false, reason: "cannot_play" };
  if (stored.durationMs !== null && Math.abs(chosenDurationMs - stored.durationMs) > SAME_VIDEO_DURATION_TOLERANCE_MS) {
    return { ok: false, reason: "different_file" };
  }
  return { ok: true };
}

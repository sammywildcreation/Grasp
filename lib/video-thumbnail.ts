/**
 * A video's thumbnail: ONE frame, a few seconds in, a few tens of kilobytes (video, 10 Nov 2026).
 *
 * The video is never uploaded (Sam's ruling), so this frame is the only picture Grasp keeps. It is taken in the reader's browser from the
 * file they chose, with the browser's own video decoder through Mediabunny's `CanvasSink`: the same library, the same lazy reading of the
 * Blob in slices, as the audio squeeze, and no second decoder to download.
 *
 * WHY NOT 0:00. The first frame of most videos is black or a fade-in. The frame is taken `THUMBNAIL_AT_SECONDS` in, and a frame that
 * is still nearly black (a long intro, a title card that fades) is passed over for a later candidate; if every candidate is dark the
 * brightest is kept. A short clip is sampled inside itself (a tenth of the way in at most), never past its end.
 *
 * It never throws and never blocks an upload: a video whose picture this browser cannot decode simply has no thumbnail, and the source
 * works for everything else (`hasPicture` says whether the file HAS a picture at all, which is a different question from whether this
 * browser could read it).
 */

/** The width the picture is kept at: the player draws it at 632px on desktop, and the Library row and Home card are smaller. */
export const THUMBNAIL_WIDTH = 640;
/** JPEG quality. Untuned; the measured size of a real frame is in CLAUDE.md. */
export const THUMBNAIL_QUALITY = 0.72;
/** "A few seconds in, not at 0:00." */
export const THUMBNAIL_AT_SECONDS = 3;
/** A frame whose mean brightness (0 to 255) is under this is "still black" and a later one is tried. */
export const DARK_MEAN = 14;

export type ThumbnailResult =
  | { hasPicture: false; blob: null }
  | { hasPicture: true; blob: Blob | null; width?: number; height?: number };

/** The moments to try, in order, for a video of `durationSeconds`: pure, so the rule is tested without a browser. */
export function candidateTimes(durationSeconds: number): number[] {
  const d = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0;
  if (d === 0) return [0];
  // A short clip is sampled inside itself: never more than a tenth of the way in, never past the end.
  const first = Math.min(THUMBNAIL_AT_SECONDS, d * 0.1);
  const later = [8, 15, 30].map((t) => Math.min(t, d * 0.9));
  const out = [first, ...later].map((t) => Math.max(0, Math.round(t * 1000) / 1000));
  return out.filter((t, i) => out.indexOf(t) === i);
}

/** Mean brightness of an RGBA pixel buffer, 0 to 255 (Rec. 601 luma). Pure. */
export function meanBrightness(rgba: ArrayLike<number>): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    sum += 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    n++;
  }
  return n === 0 ? 0 : sum / n;
}

export const isDark = (mean: number): boolean => mean < DARK_MEAN;

/** Pick the frame to keep among sampled ones: the first that is not dark, else the brightest. `null` when there is none. Pure. */
export function pickFrame<T extends { mean: number }>(frames: T[]): T | null {
  if (frames.length === 0) return null;
  return frames.find((f) => !isDark(f.mean)) ?? frames.reduce((a, b) => (b.mean > a.mean ? b : a));
}

const toBlob = (canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob | null> =>
  "convertToBlob" in canvas
    ? canvas.convertToBlob({ type: "image/jpeg", quality: THUMBNAIL_QUALITY }).catch(() => null)
    : new Promise((resolve) => (canvas as HTMLCanvasElement).toBlob((b) => resolve(b), "image/jpeg", THUMBNAIL_QUALITY));

export async function extractThumbnail(file: Blob): Promise<ThumbnailResult> {
  let input: import("mediabunny").Input | null = null;
  try {
    const { Input, BlobSource, ALL_FORMATS, CanvasSink } = await import("mediabunny");
    input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) return { hasPicture: false, blob: null };
    if (!(await track.canDecode())) return { hasPicture: true, blob: null };

    const seconds = (await input.getDurationFromMetadata([track])) ?? (await track.computeDuration());
    const sink = new CanvasSink(track, { width: THUMBNAIL_WIDTH, fit: "contain" });
    const frames: { mean: number; canvas: HTMLCanvasElement | OffscreenCanvas }[] = [];
    for (const t of candidateTimes(seconds)) {
      const wrapped = await sink.getCanvas(t);
      if (!wrapped) continue;
      const canvas = wrapped.canvas as HTMLCanvasElement | OffscreenCanvas;
      // Brightness from a small copy: the whole frame is 640 wide and nothing needs more than a sample.
      const probe = new OffscreenCanvas(32, Math.max(1, Math.round((32 * canvas.height) / canvas.width)));
      const ctx = probe.getContext("2d");
      if (!ctx) {
        frames.push({ mean: 255, canvas });
        break;
      }
      ctx.drawImage(canvas as CanvasImageSource, 0, 0, probe.width, probe.height);
      const mean = meanBrightness(ctx.getImageData(0, 0, probe.width, probe.height).data);
      frames.push({ mean, canvas });
      if (!isDark(mean)) break;
    }
    const kept = pickFrame(frames);
    if (!kept) return { hasPicture: true, blob: null };
    const blob = await toBlob(kept.canvas);
    return { hasPicture: true, blob, width: kept.canvas.width, height: kept.canvas.height };
  } catch {
    // The file may well have a picture; this browser could not read it. Never an error to the reader: no thumbnail. Only an AFFIRMATIVE "there
    // is no video track" (above) turns a video into audio: a failure to look is not evidence that there is nothing to see.
    return { hasPicture: true, blob: null };
  } finally {
    input?.dispose();
  }
}

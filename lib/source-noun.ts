/**
 * What a source is CALLED to the reader. Defined here once, chosen by the source's kind, and used everywhere a sentence
 * names the thing the reader brought (Sam's ruling, 7 Nov 2026).
 *
 * Grasp's source types are Document, Audio/Video, Record and Link. A file the reader UPLOADS is audio or video. A
 * RECORDING is made inside Grasp with the Record tab (not built yet). We had been calling every audio source "a recording",
 * which it is not. So:
 *
 *     audio      -> "audio"      ("this audio")
 *     video      -> "video"      ("this video")
 *     recording  -> "recording"  ("this recording")
 *
 * `null` is a document (or a link, read as text): the existing document words, unchanged.
 *
 * Identifiers elsewhere (`recordingDb`, `transcript-units`) still say "recording" for "any source with a transcript and
 * times". That is an internal name and never reaches a reader; every sentence a reader can see is built from `MediaNoun`.
 */
export type MediaNoun = "audio" | "video" | "recording";

/** Every kind that is timed media. The order is the one the reader meets them in. */
export const MEDIA_NOUNS: readonly MediaNoun[] = ["audio", "video", "recording"];

export function mediaNoun(kind: string | null | undefined): MediaNoun | null {
  return kind === "audio" || kind === "video" || kind === "recording" ? kind : null;
}

/** "document", or the media noun: what a sentence that says "your document" says for this source. */
export const thingOf = (media: MediaNoun | null): string => media ?? "document";

/** "Audio", "Video", "Recording": a noun that starts a heading. */
export const capitalised = (noun: string): string => noun.charAt(0).toUpperCase() + noun.slice(1);

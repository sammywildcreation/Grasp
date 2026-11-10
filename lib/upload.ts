/**
 * Upload limits.
 *
 * These live outside app/(app)/actions.ts deliberately. That file is
 * "use server", and such a file may only export async functions — exporting a
 * constant from it does not fail that one export, it breaks the entire module,
 * so every action in the file returns 500. That is what happened here, and it
 * looked like a hung upload rather than a broken import.
 *
 * Anything shared between the client and a server action belongs in a plain
 * module like this one.
 */

/** The upload screen says "PDF, up to 50MB." */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** DOCX and TXT go back when they work. */
export const ACCEPTED_MIME_TYPES = new Set(["application/pdf"]);

/**
 * Groq's free-tier ceiling per file (https://console.groq.com/docs/speech-to-text). The Edge Function carries the same number as
 * `MAX_AUDIO_BYTES` in _shared/transcription.ts; a test fails if they drift.
 *
 * Since audio slice two (7 Nov 2026) this is NOT a limit on what a reader may bring: the browser squeezes audio to a speech-bitrate copy
 * (`lib/squeeze.ts`) and it is that copy that must fit. A reader meets the LENGTH limit (two hours) instead. It still bounds the old
 * single-file route, and the squeezed file the Edge Function downloads.
 */
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

/** What a browser calls each common audio type, and the extension Groq reads the format from. */
const AUDIO_MIME_EXTENSIONS: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mpga": "mpga",
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/vnd.wave": "wav",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
  "audio/ogg": "ogg",
  "application/ogg": "ogg",
};
const AUDIO_EXTENSIONS = new Set(["mp3", "mpga", "m4a", "wav", "flac", "ogg"]);

/**
 * Video (10 Nov 2026). The three containers a browser reads and a phone or a screen recorder makes: MP4 (and its M4V twin), QuickTime
 * MOV, and WebM. The squeeze already reads them (it opens every container with `ALL_FORMATS` and takes the primary AUDIO track), so no
 * second path exists: video is audio with a picture, and the picture is handled apart (`lib/video-thumbnail.ts`, `lib/local-media.ts`).
 * "audio/mp4" stays audio and "video/mp4" is video: the type is trusted first. A file that says video and turns out to have no picture
 * is stored as audio (`createAudioUpload`), because that is what it is.
 */
const VIDEO_MIME_EXTENSIONS: Record<string, string> = {
  "video/mp4": "mp4",
  "video/x-m4v": "m4v",
  "video/quicktime": "mov",
  "video/webm": "webm",
};
const VIDEO_EXTENSIONS = new Set(["mp4", "m4v", "mov", "webm"]);

/** The `accept` list for the audio-and-video file picker: types and extensions, because some browsers report neither. */
export const AUDIO_ACCEPT = [
  ...Object.keys(AUDIO_MIME_EXTENSIONS),
  ...[...AUDIO_EXTENSIONS].map((e) => `.${e}`),
  ...Object.keys(VIDEO_MIME_EXTENSIONS),
  ...[...VIDEO_EXTENSIONS].map((e) => `.${e}`),
].join(",");

export type UploadClass = { kind: "document"; ext: "pdf" } | { kind: "audio"; ext: string } | { kind: "video"; ext: string };

/** Audio and video are brought the same way (squeezed here, transcribed there); only a document is not. */
export const isTimedUpload = (kind: UploadClass["kind"]): kind is "audio" | "video" => kind === "audio" || kind === "video";

/**
 * What an upload is, from what the browser said it was. The type is trusted first; an empty or unknown type (m4a and
 * flac often arrive as neither) falls back to the extension. Anything else is not accepted, and nothing is guessed.
 */
export function classifyUpload(name: string, mimeType: string): UploadClass | null {
  if (ACCEPTED_MIME_TYPES.has(mimeType)) return { kind: "document", ext: "pdf" };
  const byType = AUDIO_MIME_EXTENSIONS[mimeType.toLowerCase()];
  if (byType) return { kind: "audio", ext: byType };
  const videoByType = VIDEO_MIME_EXTENSIONS[mimeType.toLowerCase()];
  if (videoByType) return { kind: "video", ext: videoByType };
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  if (AUDIO_EXTENSIONS.has(ext)) return { kind: "audio", ext };
  if (VIDEO_EXTENSIONS.has(ext)) return { kind: "video", ext };
  return null;
}

/**
 * The size ceiling for what a reader brings. A document has one (50MB). Audio and video have NONE: it is squeezed in the browser, and the limit
 * is how long it is (`MAX_AUDIO_DURATION_MS` in `lib/squeeze.ts`).
 */
export const maxBytesFor = (kind: UploadClass["kind"]) =>
  kind === "audio" || kind === "video" ? Number.POSITIVE_INFINITY : MAX_UPLOAD_BYTES;

/** The same question about a stored `sources.kind` (a string from the database). "recording" is the Record tab's kind and is not built. */
export const isTimedKind = (kind: string | null | undefined): boolean => kind === "audio" || kind === "video";

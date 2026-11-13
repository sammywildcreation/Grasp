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

import { MAX_DOCX_BYTES, MAX_TXT_BYTES } from "../supabase/functions/_shared/text-parts";

/** A PDF's ceiling. The upload screen says "PDF up to 50MB." */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export { MAX_DOCX_BYTES, MAX_TXT_BYTES };

/**
 * The documents Grasp takes (13 Nov 2026): a PDF, a Word file and a text file. Only a PDF has real pages. A .docx and a .txt have PARTS (runs of
 * whole paragraphs), exactly as pasted text does, and go down the same path (`ingest-text`); a PDF goes down `extract-document`, untouched.
 */
export const ACCEPTED_MIME_TYPES = new Set(["application/pdf"]);

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TEXT_MIME = "text/plain";

/** The `accept` list of the Document picker: types and extensions, because some browsers report a .docx as a zip and a .txt as nothing. */
export const DOCUMENT_ACCEPT = ["application/pdf", DOCX_MIME, TEXT_MIME, ".pdf", ".docx", ".txt"].join(",");

/** Whether an uploaded document has parts (a Word or text file) rather than pages (a PDF). The one place this is decided for an upload. */
export const documentHasParts = (upload: UploadClass): boolean => upload.kind === "document" && upload.ext !== "pdf";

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
  // A WebM that says it is audio is audio: the pills need to tell a webm that holds a picture from one that does not, and the type is the only
  // honest signal before the file is opened. (A bare ".webm" with no type is still taken for video.)
  "audio/webm": "webm",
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

/** The `accept` list for the AUDIO picker: types and extensions, because some browsers report neither. Audio only (the pill says which). */
export const AUDIO_ACCEPT = [...Object.keys(AUDIO_MIME_EXTENSIONS), ...[...AUDIO_EXTENSIONS].map((e) => `.${e}`)].join(",");

/** The `accept` list for the VIDEO picker (and for choosing a video's file again). Video only. */
export const VIDEO_ACCEPT = [...Object.keys(VIDEO_MIME_EXTENSIONS), ...[...VIDEO_EXTENSIONS].map((e) => `.${e}`)].join(",");

export type UploadClass = { kind: "document"; ext: "pdf" | "docx" | "txt" } | { kind: "audio"; ext: string } | { kind: "video"; ext: string };

/** Audio and video are brought the same way (squeezed here, transcribed there); only a document is not. */
export const isTimedUpload = (kind: UploadClass["kind"]): kind is "audio" | "video" => kind === "audio" || kind === "video";

/**
 * What an upload is, from what the browser said it was. The type is trusted first; an empty or unknown type (m4a and
 * flac often arrive as neither) falls back to the extension. Anything else is not accepted, and nothing is guessed.
 */
export function classifyUpload(name: string, mimeType: string): UploadClass | null {
  if (ACCEPTED_MIME_TYPES.has(mimeType)) return { kind: "document", ext: "pdf" };
  if (mimeType === DOCX_MIME) return { kind: "document", ext: "docx" };
  if (mimeType === TEXT_MIME) return { kind: "document", ext: "txt" };
  const byType = AUDIO_MIME_EXTENSIONS[mimeType.toLowerCase()];
  if (byType) return { kind: "audio", ext: byType };
  const videoByType = VIDEO_MIME_EXTENSIONS[mimeType.toLowerCase()];
  if (videoByType) return { kind: "video", ext: videoByType };
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  // A browser may call a .docx a zip, or a .txt nothing at all: the extension is the fallback, as for audio.
  if (ext === "docx") return { kind: "document", ext: "docx" };
  if (ext === "txt") return { kind: "document", ext: "txt" };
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

/** The ceiling for THIS upload: a PDF 50MB, a Word file 20MB, a text file 1MB, audio and video none. */
export function maxBytesForUpload(upload: UploadClass): number {
  if (upload.kind !== "document") return Number.POSITIVE_INFINITY;
  return upload.ext === "docx" ? MAX_DOCX_BYTES : upload.ext === "txt" ? MAX_TXT_BYTES : MAX_UPLOAD_BYTES;
}

/** What is said when a document is over its ceiling. MINE, flagged: the PDF's is the sentence that was always there; the others are the same shape. */
export function documentOverSizeMessage(upload: UploadClass): string {
  return upload.kind === "document" && upload.ext === "docx"
    ? "That file is over 20MB."
    : upload.kind === "document" && upload.ext === "txt"
      ? "That file is over 1MB."
      : "That file is over 50MB.";
}

/** What the Documents box says it takes, and what the limits are, in full: byte caps are enforced and named when met, so the line gives the one a reader meets first. */
export const DOCUMENT_FORMATS = "PDF, DOCX or TXT. PDF up to 50MB; the others up to about 100,000 characters.";

/** What a file the Documents box cannot read is told. MINE, flagged. (The Audio & video tab keeps its own wording.) */
export const DOCUMENT_UNSUPPORTED = "That file type isn't supported. Try a PDF, DOCX or TXT file.";

/** The same question about a stored `sources.kind` (a string from the database): audio, video, and a recording made with the Record tab (11 Nov 2026). */
export const isTimedKind = (kind: string | null | undefined): boolean => kind === "audio" || kind === "video" || kind === "recording";

/**
 * The two pills of the "Audio & video" tab (10 Nov 2026, Sam's frames `Video - upload`: `Upload Video` / `Upload Audio`). Each takes only its own kind and
 * says so if given the other, because the pill is what the reader chose to do and a quiet reinterpretation of it would be a surprise either way.
 *
 * Whether a file IS audio or video is what `classifyUpload` says (the type first, then the extension; nothing guessed). A video-named file that turns
 * out to have no picture is still stored as audio by the upload, as before: the pill is about what the reader brought, the file about what it holds.
 */
export type MediaPill = "video" | "audio";

export type PillVerdict =
  | { ok: true; upload: Extract<UploadClass, { kind: "audio" | "video" }> }
  | { ok: false; reason: "wrong_kind"; actual: MediaPill }
  | { ok: false; reason: "unsupported" };

export function classifyForPill(name: string, mimeType: string, pill: MediaPill): PillVerdict {
  const upload = classifyUpload(name, mimeType);
  if (!upload || upload.kind === "document") return { ok: false, reason: "unsupported" };
  if (upload.kind !== pill) return { ok: false, reason: "wrong_kind", actual: upload.kind };
  return { ok: true, upload };
}

/** The words (MINE, flagged): plain, and they say what to press. */
export const PILL_COPY = {
  video: {
    heading: "a video file",
    formats: "MP4, MOV or WEBM, up to two hours.",
    gotAudio: "That's an audio file. Use Upload Audio for it.",
  },
  audio: {
    heading: "an audio file",
    formats: "MP3, M4A, WAV, FLAC or OGG, up to two hours.",
    gotVideo: "That's a video file. Use Upload Video for it.",
  },
} as const;

/**
 * Recording: the decisions that are not the microphone (11 Nov 2026).
 *
 * WHAT A RECORDING IS TO THE REST OF GRASP: audio. After Stop it is a source of kind "recording" and takes the path an uploaded audio file takes
 * (transcribe-source, the title, the chapters, the player, trim, summary, quiz, flashcards); nothing downstream knows it was made here. The only things
 * written for it are the act of recording (`components/Recorder.tsx`) and what is decided here about what to send.
 */
import { MAX_AUDIO_BYTES } from "./upload";
import { MAX_AUDIO_DURATION_MS } from "./squeeze";

/** The two-hour cap applies to a recording too: it stops by itself there and keeps what it has. */
export const RECORDING_MAX_MS = MAX_AUDIO_DURATION_MS;

/** A few minutes before the cap, a line says it is coming (so a stop at two hours is never a surprise). */
export const RECORDING_WARN_BEFORE_MS = 5 * 60 * 1000;

/**
 * The bitrate asked of the recorder: mono Opus at 24 kbps, the rate the transcription copy is already made at (`SQUEEZE` in lib/squeeze.ts). At this rate
 * two hours is about 21.6 MB before the container's own overhead, under Groq's cap (`MAX_AUDIO_BYTES`), which is what lets the recording itself serve as the
 * transcription copy (see `planTranscription`). A browser may not honour it exactly (Safari records AAC and treats it as a hint), which is why the plan
 * measures the real size rather than trusting this number.
 */
export const RECORDING_BITRATE = 24_000;

/** The margin under Groq's per-file cap a raw recording must keep to be sent as it is: 1 MiB, for container overhead the rate cannot predict. */
export const RAW_TRANSCRIBE_MAX_BYTES = MAX_AUDIO_BYTES - 1024 * 1024;

/**
 * THE ONE SWITCH for "does the recording go to Groq as it was made, or through the squeeze first?". OFF (11 Nov 2026), for two reasons that were found by
 * running a real recording, not assumed:
 *   1. `transcribe-source` REFUSES a bare .webm (`audioFilename`, Sam's ruling of 28 Oct: "no video containers and no bare webm"), and MediaRecorder's output in Chrome
 *      is exactly that, so sending it raw would have failed `unsupported_file` for every Chrome recording. Turning this on means overturning that ruling for
 *      recordings (one extension in one allow-list), which is Sam's to decide, not mine.
 *   2. Groq's acceptance of a MediaRecorder WebM (no duration, no cues) has never been seen with a real key, and the squeezed copy is the input it is known to take.
 * So the recording is SQUEEZED to the transcription copy (about 1% of its length: 235 ms for 24 s measured), and the recording as made is saved FIRST as a safety
 * net (`sources.raw_path`). The cost, said plainly: the raw object and the squeezed one are almost the same size (both about 24 kbps), so a recording uploads about
 * twice; the switch is the way to halve it, once (1) and (2) are settled. True: a recording that fits is the transcription copy as recorded (`planTranscription`).
 */
export const RECORDING_TRANSCRIBES_RAW = false;

/** The container types a MediaRecorder produces, in the order Grasp prefers them: WebM/Opus first (Groq lists webm and ogg, not bare Opus), then Ogg, then MP4. */
export const RECORDER_MIME_PREFERENCE = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"] as const;

/** The first type this browser can record, or "" to let it choose its own. `isTypeSupported` is `MediaRecorder.isTypeSupported`. */
export function pickRecorderMime(isTypeSupported: (t: string) => boolean): string {
  for (const t of RECORDER_MIME_PREFERENCE) if (isTypeSupported(t)) return t;
  return "";
}

/** The file extension Groq reads the format from, for a recorder's MIME type; null for a type it cannot read. */
export function extensionForMime(mime: string): "webm" | "ogg" | "m4a" | null {
  const t = mime.toLowerCase();
  if (t.startsWith("audio/webm") || t.startsWith("video/webm")) return "webm";
  if (t.startsWith("audio/ogg")) return "ogg";
  if (t.startsWith("audio/mp4") || t.startsWith("audio/m4a") || t.startsWith("audio/x-m4a")) return "m4a";
  return null;
}

export type TranscriptionPlan = { from: "raw"; ext: "webm" | "ogg" | "m4a" } | { from: "squeezed"; why: "switch_off" | "too_big" | "unknown_type" | "empty" };

/**
 * What is sent to be transcribed: the squeezed copy (the path uploaded audio takes), unless the switch above is on and the recording as it was made is a type
 * Groq reads and fits under the cap with margin. Decided on the REAL blob, never on the bitrate that was asked for. The recording itself is saved first either way.
 */
export function planTranscription(raw: { size: number; type: string }, useRaw: boolean = RECORDING_TRANSCRIBES_RAW): TranscriptionPlan {
  if (!(raw.size > 0)) return { from: "squeezed", why: "empty" };
  if (!useRaw) return { from: "squeezed", why: "switch_off" };
  const ext = extensionForMime(raw.type);
  if (!ext) return { from: "squeezed", why: "unknown_type" };
  if (raw.size > RAW_TRANSCRIBE_MAX_BYTES) return { from: "squeezed", why: "too_big" };
  return { from: "raw", ext };
}

/** 56px clock: "00:31", "12:48", and from an hour "1:02:03". */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The name a recording has until Grasp writes a better one from what was said: what the reader said it is about, in their own words, or the moment it was
 * made. Never numbered ("Recording 1" is ruled out). The title step replaces it when the transcript is long enough to name.
 */
export function defaultRecordingTitle(subject: string, when: Date): string {
  const s = subject.replace(/\s+/g, " ").trim();
  if (s) return s.length > 80 ? `${s.slice(0, 79).trimEnd()}…` : s;
  const two = (n: number) => String(n).padStart(2, "0");
  return `Recording, ${when.getDate()} ${MONTHS[when.getMonth()]} ${two(when.getHours())}:${two(when.getMinutes())}`;
}

/** What the "what is this about?" field is clipped to when it is read as the prompt to Groq (the function clips again to its own limit). */
export const SUBJECT_MAX_CHARS = 200;
export const cleanSubject = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, SUBJECT_MAX_CHARS);

/**
 * What is asked of the microphone: one channel (speech needs no more, and it halves the bytes), and the browser's own noise suppression and echo cancellation
 * ON (Sam, 11 Nov 2026: free, standard, and it improves both the recording and the transcript). Gain control stays on too: it is what every other web app gets,
 * and the low-input warning no longer depends on loudness alone (`lib/recording-level.ts`, FLAT), so the three can work together. Nothing is ever cleaned
 * out of a file that is already recorded.
 */
export const RECORDER_AUDIO_CONSTRAINTS = { channelCount: 1, noiseSuppression: true, echoCancellation: true, autoGainControl: true } as const;

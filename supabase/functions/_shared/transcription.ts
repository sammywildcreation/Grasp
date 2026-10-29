/**
 * The pure half of transcription: what to send Groq, how to read what comes back, what to do about a 429, and what a
 * title must look like. No network, no database; the Edge Function is glue around this, and this is tested alone.
 *
 * NOT VERIFIED AGAINST THE REAL GROQ. Groq's page documents the segment fields and says words carry only "word,
 * start, and end"; it does not document the top-level shape of `verbose_json`. The reader below follows the OpenAI-compatible
 * shape (`text`, `language`, `duration`, `segments`, a top-level `words`), is tolerant where the page is silent
 * (`duration` and `words` are optional) and strict where the product depends on it (segments with finite times). The first
 * real call is the proof.
 */

export const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
export const GROQ_MODEL = "whisper-large-v3-turbo";

/** Bump when what is asked of the provider changes, so runs stay comparable. */
export const TRANSCRIBE_VERSION = "transcribe-2026-10-28";

/**
 * Groq's free-tier per-file ceiling (25 MB, https://console.groq.com/docs/speech-to-text). The browser's own check is
 * `MAX_AUDIO_BYTES` in lib/upload.ts; a test fails if the two drift, because the failure is silent in both directions.
 */
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

/** The longest a run waits out a rate limit inside its own budget. Untuned: set by reading real 429s. */
export const SHORT_RETRY_MAX_S = 30;
/** How many short waits one run will sit through before treating the limit as long. */
export const MAX_SHORT_RETRIES = 2;
/** Used only when a 429 arrives with no readable `retry-after`. Groq documents the header on 429s; this is the guard. */
export const DEFAULT_PAUSE_S = 60;

/** Groq's `prompt` is "limited to 224 tokens". Clipped by characters, conservatively, so it is never refused for length. */
export const PROMPT_MAX_CHARS = 500;

/** A title is six words or fewer (Sam). Enforced in code. */
export const TITLE_MAX_WORDS = 6;
/** A transcript this short gives a title nothing to be about. Untuned. */
export const TITLE_MIN_TRANSCRIPT_WORDS = 15;
/** How much of the transcript the title is written from. Untuned: the start of a talk says what it is. */
export const TITLE_INPUT_MAX_CHARS = 6000;
/** A reply ceiling, flat, not derived from the specified length (the truncation lesson in CLAUDE.md). */
export const MAX_TITLE_TOKENS = 1000;
/** No title is longer than this however few words it is. */
export const TITLE_MAX_CHARS = 80;

/* --------------------------------------------------------------------------------------------- the file */

/**
 * Common audio only, for now (Sam, 28 Oct 2026): no video containers and no bare webm. The extension is what Groq reads
 * the format from, so it is kept.
 */
export const AUDIO_EXTENSIONS = ["mp3", "m4a", "wav", "flac", "ogg", "mpga"] as const;

/** `…/original.m4a` becomes `audio.m4a`; anything unrecognised is refused rather than guessed. */
export function audioFilename(storagePath: string): string | null {
  const ext = storagePath.split(".").pop()?.toLowerCase() ?? "";
  return (AUDIO_EXTENSIONS as readonly string[]).includes(ext) ? `audio.${ext}` : null;
}

/** The subject hint, as Groq's `prompt`: it primes vocabulary and proper nouns, which is where transcription fails. */
export function groqPrompt(subjectHint: string | null | undefined): string | null {
  const text = (subjectHint ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > PROMPT_MAX_CHARS ? text.slice(0, PROMPT_MAX_CHARS).trimEnd() : text;
}

/* ------------------------------------------------------------------------------------------ rate limits */

/** `retry-after` is seconds on a 429 (Groq's rate-limits page). Anything else is unreadable, never guessed. */
export function parseRetryAfter(header: string | null | undefined): number | null {
  if (header == null) return null;
  const text = header.trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const seconds = Number(text);
  return Number.isFinite(seconds) ? seconds : null;
}

export type RateLimitDecision =
  | { kind: "wait"; ms: number }
  | { kind: "pause"; seconds: number };

/**
 * A short limit is the per-minute one: wait it out inside the run. A long one is the hourly or daily allowance: stop,
 * keep what exists, and say when. A wait that would run past the worker's budget, or the third short wait in a row, is
 * treated as long too, because a worker cannot hold a request open for ever.
 */
export function decideRateLimit(opts: {
  retryAfterS: number | null;
  shortWaits: number;
  elapsedMs: number;
  budgetMs: number;
}): RateLimitDecision {
  const seconds = opts.retryAfterS ?? DEFAULT_PAUSE_S;
  const ms = Math.ceil(seconds * 1000);
  const fits = opts.elapsedMs + ms <= opts.budgetMs;
  if (opts.retryAfterS !== null && seconds <= SHORT_RETRY_MAX_S && opts.shortWaits < MAX_SHORT_RETRIES && fits) {
    return { kind: "wait", ms };
  }
  return { kind: "pause", seconds };
}

/* ---------------------------------------------------------------------------------------------- the reply */

export type Word = { t: string; start_ms: number; end_ms: number };
export type Segment = {
  id: number;
  text: string;
  start_ms: number;
  end_ms: number;
  /** Per-segment confidence, as the provider reports it. Words have none. */
  avg_logprob: number | null;
  no_speech_prob: number | null;
  compression_ratio: number | null;
  words: Word[];
};
export type Transcription = {
  text: string;
  language: string | null;
  durationMs: number | null;
  segments: Segment[];
};

const ms = (s: unknown): number | null =>
  typeof s === "number" && Number.isFinite(s) && s >= 0 ? Math.round(s * 1000) : null;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Reads a `verbose_json` reply. Returns null when it cannot be read as a transcript: a body with no segments array, or a
 * segment with no usable text or times. It never repairs a malformed segment into a plausible one.
 */
export function readTranscription(payload: unknown): Transcription | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (!Array.isArray(p.segments)) return null;

  const segments: Segment[] = [];
  for (const raw of p.segments) {
    if (!raw || typeof raw !== "object") return null;
    const s = raw as Record<string, unknown>;
    const start = ms(s.start);
    const end = ms(s.end);
    if (typeof s.text !== "string" || start === null || end === null || end < start) return null;
    const text = s.text.trim();
    if (!text) continue; // a silent stretch the model labelled with nothing: no line, no invented text
    segments.push({
      id: segments.length,
      text,
      start_ms: start,
      end_ms: end,
      avg_logprob: num(s.avg_logprob),
      no_speech_prob: num(s.no_speech_prob),
      compression_ratio: num(s.compression_ratio),
      words: [],
    });
  }

  // Words come as one flat list; each belongs to the last segment that had started when it did.
  if (Array.isArray(p.words) && segments.length > 0) {
    for (const raw of p.words) {
      if (!raw || typeof raw !== "object") continue;
      const w = raw as Record<string, unknown>;
      const start = ms(w.start);
      const end = ms(w.end);
      if (typeof w.word !== "string" || start === null || end === null) continue;
      let home = segments[0];
      for (const seg of segments) {
        if (seg.start_ms <= start) home = seg;
        else break;
      }
      home.words.push({ t: w.word.trim(), start_ms: start, end_ms: end });
    }
  }

  const joined = segments.map((s) => s.text).join(" ");
  const text = typeof p.text === "string" && p.text.trim() ? p.text.trim() : joined;
  const lastEnd = segments.length ? segments[segments.length - 1].end_ms : null;
  return {
    text,
    language: typeof p.language === "string" && p.language ? p.language : null,
    durationMs: ms(p.duration) ?? lastEnd,
    segments,
  };
}

/** Nothing was said: no usable line, or no letters at all. Reported as such, never as a transcript. */
export function hasSpeech(t: Transcription): boolean {
  return t.segments.length > 0 && /\p{L}/u.test(t.text);
}

/* ---------------------------------------------------------------------------------------------- the title */

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function titleSystemPrompt() {
  return `You name a recording for the person who made it.

You are given the opening of its transcript. Write a title of at most ${TITLE_MAX_WORDS} words that says what the recording is about, using only what is actually said in it.

Rules:
- Reply with the title alone: no quotation marks, no full stop, no label, no explanation.
- Never write a number or a word like "Untitled".
- If the transcript does not say what the recording is about, reply with exactly NONE.`;
}

/** The transcript's opening, cut at a word boundary. */
export function titleInput(fullText: string): string {
  const text = fullText.replace(/\s+/g, " ").trim();
  if (text.length <= TITLE_INPUT_MAX_CHARS) return text;
  const cut = text.slice(0, TITLE_INPUT_MAX_CHARS);
  const space = cut.lastIndexOf(" ");
  return space > 0 ? cut.slice(0, space) : cut;
}

/** Worth asking at all: a handful of words has no subject. */
export function worthTitling(fullText: string): boolean {
  return wordCount(fullText) >= TITLE_MIN_TRANSCRIPT_WORDS;
}

/**
 * The model's reply, as a title, or null. The rules are enforced HERE and not trusted to the prompt: non-empty, six
 * words or fewer, not NONE, not a placeholder. A reply that breaks one is rejected, never trimmed down to fit, because a
 * seven-word title cut to six is a guess about what the model meant.
 */
export function cleanTitle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let t = raw.trim().split(/\r?\n/)[0] ?? "";
  t = t.replace(/^(title\s*:\s*)/i, "").trim();
  t = t.replace(/^["'“”‘’`*#\s]+|["'“”‘’`*\s]+$/g, "");
  t = t.replace(/[.!?:;,\s]+$/, "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (!/\p{L}/u.test(t)) return null; // no letters is no title: a stray "{}" or "..." must not become a name
  if (/^none$/i.test(t)) return null;
  if (/\buntitled\b/i.test(t)) return null;
  if (wordCount(t) > TITLE_MAX_WORDS) return null;
  if (t.length > TITLE_MAX_CHARS) return null;
  return t;
}

/* -------------------------------------------------------------------------------------------------- chapters */

export type Chapter = { title: string; start_ms: number; end_ms: number; description: string };

/** A reply ceiling, flat (the truncation lesson in CLAUDE.md). A long recording has a few dozen chapters, not thousands. */
export const MAX_CHAPTER_TOKENS = 4000;
/** More transcript than this is not sent: chapters over half a recording would claim to cover all of it. Untuned. */
export const CHAPTERS_INPUT_MAX_CHARS = 250_000;
/** A chapter heading is short; one that is a sentence is the model describing, not naming. Untuned. */
export const CHAPTER_TITLE_MAX_WORDS = 10;
export const CHAPTER_TITLE_MAX_CHARS = 100;
export const CHAPTER_DESCRIPTION_MAX_CHARS = 600;
export const MIN_TRANSCRIPT_WORDS_FOR_CHAPTERS = 60;

export function chaptersSystemPrompt() {
  return `You divide a recording into chapters for the person who made it.

You are given its transcript as numbered lines, each beginning with [start-end] in milliseconds. Group consecutive lines into chapters. For each chapter write:
- title: a heading of at most ${CHAPTER_TITLE_MAX_WORDS} words naming what that stretch is about
- start_ms: the start value copied exactly from the FIRST line of the chapter
- end_ms: the end value copied exactly from the LAST line of the chapter
- description: one or two sentences saying what is covered, using only what is actually said

Rules:
- Copy start_ms and end_ms from the lines you were given. Never calculate, round or invent a time.
- Chapters are in order and never overlap.
- Write only what the transcript says. If it does not say what a stretch is about, leave that stretch out.
- Reply with JSON only: {"chapters":[{"title":"","start_ms":0,"end_ms":0,"description":""}]}
- If there is nothing worth dividing, reply {"chapters":[]}.`;
}

/** The segments as the model reads them. Times are the segment's own, so the model has them to copy. */
export function chaptersInput(segments: { text: string; start_ms: number; end_ms: number }[]): string {
  return segments.map((s, i) => `${i + 1}. [${s.start_ms}-${s.end_ms}] ${s.text}`).join("\n");
}

export function worthChaptering(segments: { text: string }[]): boolean {
  const words = segments.reduce((n, s) => n + wordCount(s.text), 0);
  return words >= MIN_TRANSCRIPT_WORDS_FOR_CHAPTERS;
}

/**
 * The model's reply as chapters, or null when it cannot be trusted. The timestamps are checked HERE: every start must
 * equal the start of a real segment and every end the end of a real segment, in order, without overlap. One chapter that
 * breaks a rule rejects the whole reply, never trimmed and never repaired: a list half of which the reader cannot trust
 * is worse than the honest empty tab. `[]` is a valid answer ("nothing worth dividing") and is returned as `[]`.
 */
export function readChapters(
  raw: unknown,
  segments: { start_ms: number; end_ms: number }[],
): Chapter[] | null {
  if (!raw || typeof raw !== "object") return null;
  const list = (raw as Record<string, unknown>).chapters;
  if (!Array.isArray(list)) return null;
  const starts = new Set(segments.map((s) => s.start_ms));
  const ends = new Set(segments.map((s) => s.end_ms));
  const out: Chapter[] = [];
  let previousEnd = -1;
  for (const item of list) {
    if (!item || typeof item !== "object") return null;
    const c = item as Record<string, unknown>;
    if (typeof c.title !== "string" || typeof c.description !== "string") return null;
    if (typeof c.start_ms !== "number" || typeof c.end_ms !== "number") return null;
    const title = c.title.replace(/\s+/g, " ").trim();
    const description = c.description.replace(/\s+/g, " ").trim();
    if (!title || !/\p{L}/u.test(title) || wordCount(title) > CHAPTER_TITLE_MAX_WORDS || title.length > CHAPTER_TITLE_MAX_CHARS) return null;
    if (!description || description.length > CHAPTER_DESCRIPTION_MAX_CHARS) return null;
    if (!starts.has(c.start_ms) || !ends.has(c.end_ms)) return null;
    if (c.end_ms < c.start_ms) return null;
    if (c.start_ms < previousEnd) return null;
    previousEnd = c.end_ms;
    out.push({ title, start_ms: c.start_ms, end_ms: c.end_ms, description });
  }
  return out;
}

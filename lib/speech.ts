/**
 * Cutting a document into things a speech engine will actually say.
 *
 * **Some browsers truncate a long utterance**, silently, partway through — so
 * the document is spoken in pieces of roughly 200 characters rather than
 * handed over whole. That is a workaround for an engine limit, not a reading
 * decision, which is why the boundaries are chosen to be inaudible: a sentence
 * end where there is one, a word boundary otherwise, and never inside a word.
 *
 * **Chunks carry their offsets, not just their text.** 4a does not need them.
 * 4b highlights the words being spoken, and deriving offsets then would mean
 * chunking a second time and trusting two passes to agree. One pass, and the
 * offsets are exact: `text.slice(chunk.start, chunk.end) === chunk.text`.
 */

export type SpeechChunk = {
  text: string;
  /** Offsets into the original text, so a highlighter can find it later. */
  start: number;
  end: number;
};

/** Long enough not to sound clipped, short enough that engines keep it. */
export const CHUNK_LIMIT = 200;

/** A sentence ends at one of these, followed by space or the end of the text. */
const SENTENCE_END = /[.!?…](?:["'”’)\]]+)?$/;

/**
 * Where to cut `text` so the piece ending there is at most `limit` long.
 *
 * Tries a sentence end first, then a word boundary. Returns the length of the
 * piece, never zero.
 */
function cutAt(text: string, limit: number): number {
  if (text.length <= limit) return text.length;

  const window = text.slice(0, limit + 1);

  // A sentence end inside the window, taking the last one so chunks are as
  // full as they can be — a cut every eight words sounds like a stammer.
  for (let i = limit; i > 0; i--) {
    if (!/\s/.test(window[i])) continue;
    if (SENTENCE_END.test(window.slice(0, i).trimEnd())) return i;
  }

  // No sentence end: the last whitespace, so a word is never split.
  for (let i = limit; i > 0; i--) {
    if (/\s/.test(window[i])) return i;
  }

  // One word longer than the whole limit. Splitting it would make the engine
  // say two non-words, so it goes out oversized and intact.
  const space = text.search(/\s/);
  return space === -1 ? text.length : space;
}

/**
 * The text, in speakable pieces, starting at `from`.
 *
 * `from` is how "resume from here" and "start from this selection" work: the
 * chunking begins there rather than the whole text being chunked and the
 * result sliced, so the first piece always starts exactly where asked.
 */
export function chunkForSpeech(
  text: string,
  { limit = CHUNK_LIMIT, from = 0 }: { limit?: number; from?: number } = {},
): SpeechChunk[] {
  if (limit < 1) return [];

  const chunks: SpeechChunk[] = [];
  let cursor = Math.max(0, Math.min(from, text.length));

  while (cursor < text.length) {
    // Whitespace between chunks belongs to neither: it is not spoken, and
    // leading it into a chunk would make the offsets point at nothing.
    const lead = text.slice(cursor).search(/\S/);
    if (lead === -1) break;
    cursor += lead;

    const rest = text.slice(cursor);
    const length = cutAt(rest, limit);
    const piece = rest.slice(0, length);
    const trimmed = piece.trimEnd();

    if (trimmed.length > 0) {
      chunks.push({
        text: trimmed,
        start: cursor,
        end: cursor + trimmed.length,
      });
    }
    cursor += length;
  }

  return chunks;
}

/** Which chunk a character offset falls in, or -1. */
export function chunkAtOffset(chunks: SpeechChunk[], offset: number): number {
  for (let i = 0; i < chunks.length; i++) {
    if (offset < chunks[i].end) return i;
  }
  return chunks.length > 0 ? chunks.length - 1 : -1;
}

/**
 * What the reader is told, and what the scrubber shows.
 *
 * Progress is chunk position over total — not elapsed time, which no engine
 * reports usefully, and not characters, which would make a short chunk of
 * dialogue look the same length as a dense paragraph.
 */
export type SpeechStatus = "idle" | "speaking" | "paused";

export type SpeechState = {
  status: SpeechStatus;
  /** False when the browser has no speech engine at all. */
  supported: boolean;
  rate: number;
  volume: number;
  /** 0 to 1. */
  progress: number;
  chunkIndex: number;
  chunkCount: number;
  /**
   * True while the read being spoken was started from a place the reader chose
   * (`speak` was given a `from`) rather than from the top. It is what the
   * reading status says about itself — "Reading from your selection" — and it
   * goes false again when the reader drags the scrubber, because from there the
   * read is no longer from their selection.
   */
  fromSelection: boolean;
};

/**
 * The narrow interface the rest of the app speaks to.
 *
 * Web Speech is behind this today because it is free and needs no server. A
 * cloud voice replaces the implementation and nothing above it changes — which
 * is the whole reason the bar, the toolbar button and the highlighter all talk
 * to this and never to `speechSynthesis`.
 */
export interface Speaker {
  /**
   * Speak `text` from offset `from` — exactly there, not snapped to a chunk —
   * and, when `to` is given, stop at that offset instead of the end.
   *
   * `to` is "Read selection". It is an offset into the same text as `from`,
   * so the caller maps a selection to two numbers and the speaker never needs
   * to know what a selection is. A seek or a speed change made while a bounded
   * read is running keeps the bound; a seek by the scrubber does not, because
   * the scrubber measures the whole document and dragging it is asking to
   * read on from there.
   */
  speak(text: string, from?: number, to?: number): void;
  pause(): void;
  resume(): void;
  cancel(): void;
  setRate(rate: number): void;
  setVolume(volume: number): void;
  /** Jump to a fraction of the way through, 0 to 1. */
  seek(fraction: number): void;
  getState(): SpeechState;
  subscribe(listener: () => void): () => void;

  /**
   * Where the voice is, as a character offset into the text given to `speak`.
   *
   * **Deliberately not part of `SpeechState`.** It moves about three times a
   * second, and everything that reads the state through `useSyncExternalStore`
   * — the control bar, the toolbar button — would re-render at that rate for a
   * number it does not use. Subscribers are still notified, but the state
   * object is unchanged, so `Object.is` bails those components out and only
   * the highlighter, which reads this imperatively, does any work.
   */
  getOffset(): number;

  /**
   * True once the engine has reported a real word boundary in the chunk being
   * spoken.
   *
   * Without it there is no way to tell "the voice is at word four" from "the
   * voice started this chunk and has said nothing since", and those are the
   * difference between marking a word and marking one at random. Where it
   * stays false the offset is still the chunk's own start, which is a true if
   * coarser position — see the `onboundary` note in speech-web.
   */
  hasWordOffset(): boolean;
}

export const SPEECH_RATES = [1, 1.5, 2] as const;

/** Progress as the scrubber needs it: 0 at the start, 1 when finished. */
export function progressFor(chunkIndex: number, chunkCount: number): number {
  if (chunkCount <= 0) return 0;
  return Math.min(1, Math.max(0, chunkIndex / chunkCount));
}

/** The character offset a scrubber position means. */
export function offsetForFraction(
  chunks: SpeechChunk[],
  fraction: number,
): number {
  if (chunks.length === 0) return 0;
  const clamped = Math.min(1, Math.max(0, fraction));
  const index = Math.min(chunks.length - 1, Math.floor(clamped * chunks.length));
  return chunks[index].start;
}

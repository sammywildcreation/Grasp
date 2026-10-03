/**
 * The Web Speech implementation of `Speaker`, and the store the UI reads.
 *
 * Free, no key, no server, nothing to deploy — which is what "stay free until
 * there are real users" needs. Everything above it talks to the `Speaker`
 * interface and never to `speechSynthesis`, so a cloud voice later replaces
 * this file and nothing else changes.
 *
 * A module store rather than component state, for the same reason the theme is
 * one: the control bar, the toolbar button and later the highlighter all need
 * this state, and three copies would disagree the moment one of them acted.
 */
import {
  type SpeechChunk,
  type SpeechState,
  type Speaker,
  chunkAtOffset,
  chunkForSpeech,
  offsetForFraction,
  progressFor,
} from "./speech";

/**
 * Chrome stops speaking after roughly fifteen seconds of continuous output —
 * a long-standing desktop bug, not anything we are doing. Pausing and
 * immediately resuming resets its timer. Cheap, inaudible, and the alternative
 * is read-aloud dying a paragraph in with no error anywhere.
 */
const KEEPALIVE_MS = 10_000;

/**
 * `cancel()` immediately followed by `speak()` drops the new utterance in some
 * engines: the cancel is still unwinding when the speak arrives. One frame is
 * enough, and it is a frame rather than a timeout so it stays tied to the
 * browser's own work.
 */
function afterCancel(run: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(run));
}

function supported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function"
  );
}

const IDLE: SpeechState = {
  status: "idle",
  supported: false,
  rate: 1,
  volume: 1,
  progress: 0,
  chunkIndex: 0,
  chunkCount: 0,
  fromSelection: false,
};

let state: SpeechState = { ...IDLE };
const listeners = new Set<() => void>();

/**
 * The whole document, chunked once.
 *
 * **Never re-chunked from a seek point.** Doing that rebuilt the array from
 * wherever the reader jumped to, so progress was measured against the
 * remainder: seeking to the middle reported 0% and every later position was
 * wrong by however far in the jump had been. Chunking is of the document; a
 * position is an index into it.
 */
let source = "";
let chunks: SpeechChunk[] = [];

/**
 * Where the voice actually is, as a character offset into `source`.
 *
 * Fed by `onboundary`, which fires per word. It is what makes an immediate
 * mute possible: cancel and restart from here rather than from the top of a
 * 200-character chunk.
 *
 * **`onboundary` is not universal.** Chrome and Safari fire it reliably;
 * Firefox has historically not fired it for every voice. So it starts each
 * chunk at that chunk's own start, which is a correct if coarser restart
 * point — a restart there repeats up to a sentence rather than a word, and
 * repeating a sentence is still better than a mute that does nothing.
 */
let boundary = 0;

/**
 * Invalidates in-flight utterance callbacks.
 *
 * `cancel()` fires `onend`, so anything that cancels in order to restart —
 * mute, seek, stop — would otherwise have the dying utterance advance the
 * chain a chunk. Each utterance captures the token it was made under and its
 * handlers do nothing once that token is stale.
 */
let token = 0;

/**
 * Whether `boundary` is a word the engine reported, or just a chunk's start.
 *
 * Reset per chunk, because "no boundary yet" is a fact about the utterance
 * being spoken rather than about the engine.
 */
let wordBoundary = false;

/**
 * Where a bounded read stops, as an offset into `source`, or null to read to
 * the end. This is "Read selection": the speaker is handed two offsets and
 * never learns what a selection is.
 *
 * It lives beside `source` rather than in `SpeechState` because nothing on
 * screen reads it — it only decides where the chain of chunks stops.
 */
let stopAt: number | null = null;

let keepalive: number | null = null;

function notify() {
  for (const l of listeners) l();
}

/**
 * Tell subscribers without touching the state object.
 *
 * A word boundary changes where the voice is and nothing else, and everything
 * reading `getState` through `useSyncExternalStore` would re-render three
 * times a second if the object were replaced. Same snapshot, `Object.is` is
 * true, React does nothing — and the highlighter, which reads `getOffset`
 * imperatively, gets its tick.
 */
function emit(next: Partial<SpeechState>) {
  state = { ...state, ...next };
  notify();
}

function stopKeepalive() {
  if (keepalive !== null) {
    window.clearInterval(keepalive);
    keepalive = null;
  }
}

function startKeepalive() {
  stopKeepalive();
  keepalive = window.setInterval(() => {
    // Only while actually speaking: doing this when paused would resume it.
    if (state.status !== "speaking") return;
    window.speechSynthesis.pause();
    window.speechSynthesis.resume();
  }, KEEPALIVE_MS);
}

/** The end of the document, or of a bounded read. */
function finish() {
  stopKeepalive();
  stopAt = null;
  emit({ status: "idle", chunkIndex: chunks.length, progress: 1 });
}

/** Chunk the document, once per document. */
function load(text: string) {
  if (text === source && chunks.length > 0) return;
  source = text;
  chunks = chunkForSpeech(text);
}

/**
 * Speak one chunk and chain the next.
 *
 * `fromOffset` speaks only the tail of the chunk, which is how a mid-chunk
 * restart resumes from a word boundary instead of repeating the paragraph.
 */
function speakFrom(index: number, fromOffset?: number) {
  if (index >= chunks.length) {
    finish();
    return;
  }

  const chunk = chunks[index];
  const start =
    fromOffset !== undefined && fromOffset > chunk.start && fromOffset < chunk.end
      ? fromOffset
      : chunk.start;
  // A bounded read clips the chunk it ends in. The cut is where the selection
  // ends, which is a word boundary because the caller snaps it to one.
  const end = stopAt === null ? chunk.end : Math.min(chunk.end, stopAt);
  const text = source.slice(start, end).trimEnd();
  if (text.length === 0) {
    finish();
    return;
  }
  boundary = start;
  wordBoundary = false;

  const mine = token;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = state.rate;
  utterance.volume = state.volume;

  // charIndex is relative to this utterance, which may be a tail of the chunk.
  //
  // `charLength` is deliberately unread: engines disagree about it, and the
  // highlighter finds the word's extent in the text it already has rather than
  // trusting a number that is 0 in Safari. A position is all that is needed.
  utterance.onboundary = (event) => {
    if (mine !== token) return;
    boundary = start + event.charIndex;
    wordBoundary = true;
    notify();
  };

  utterance.onend = () => {
    if (mine !== token || state.status === "idle") return;
    emit({
      chunkIndex: index + 1,
      progress: progressFor(index + 1, chunks.length),
    });
    speakFrom(index + 1);
  };

  utterance.onerror = () => {
    if (mine !== token) return;
    stopKeepalive();
    emit({ status: "idle" });
  };

  emit({
    status: "speaking",
    chunkIndex: index,
    chunkCount: chunks.length,
    progress: progressFor(index, chunks.length),
  });
  window.speechSynthesis.speak(utterance);
  startKeepalive();
}

/**
 * One chunk at a time rather than queueing them all.
 *
 * `speechSynthesis` will queue, but pause and resume across a queue behave
 * differently in every engine, and a queue gives no reliable "which chunk are
 * we on" — which is exactly what the scrubber shows and what 4b will
 * highlight.
 */
function start(
  text: string,
  from: number,
  fromOffset?: number,
  to?: number,
  // A restart for mute or speed keeps whatever the read already was; only a
  // fresh `speak` or a seek says otherwise.
  fromSelection: boolean = state.fromSelection,
) {
  if (!supported()) return;
  load(text);
  if (chunks.length === 0) {
    emit({ status: "idle", progress: 0, chunkIndex: 0, chunkCount: 0 });
    return;
  }
  // Nothing between the two offsets: there is nothing to say, and starting
  // anyway would read from `from` to the end of the document instead.
  if (to !== undefined && to <= (fromOffset ?? from)) return;

  // An index into the whole document, not a fresh chunking of its tail.
  const index = from > 0 ? Math.max(0, chunkAtOffset(chunks, from)) : 0;

  token++;
  stopAt = to ?? null;
  // The position is known now, not two frames from now. Anything watching the
  // offset — the highlighter, following the reader — would otherwise spend
  // those frames on wherever the voice used to be, and a read started from a
  // new selection would scroll back toward the old one before correcting.
  boundary = fromOffset ?? chunks[index].start;
  wordBoundary = false;
  window.speechSynthesis.cancel();
  emit({
    status: "speaking",
    chunkCount: chunks.length,
    chunkIndex: index,
    progress: progressFor(index, chunks.length),
    fromSelection,
  });
  afterCancel(() => speakFrom(index, fromOffset));
}

/**
 * Stop and pick up again from where the voice actually is.
 *
 * Web Speech fixes rate and volume when an utterance is created, so a change
 * mid-flight can only be honoured by making a new one. Restarting from the
 * last word boundary repeats a word or two; restarting from the chunk start —
 * the fallback where no boundary has fired — repeats up to a sentence.
 */
function restartHere() {
  if (!supported() || chunks.length === 0) return;
  const index = Math.max(0, chunkAtOffset(chunks, boundary));
  start(source, chunks[index].start, boundary, stopAt ?? undefined);
}

export const webSpeaker: Speaker = {
  speak(text, from, to) {
    // `from` twice: once to find the chunk, once as the exact place to begin.
    // Without the second a read started from a selection would begin at the top
    // of the 200-character chunk it falls in, up to a sentence early.
    //
    // Whether a `from` was given at all is what separates "Reading from your
    // selection" from a read of the whole document, so it is decided here and
    // not by the value: a selection at the very top of the page is still one.
    const origin = from ?? 0;
    start(text, origin, origin > 0 ? origin : undefined, to, from !== undefined);
  },

  pause() {
    if (!supported() || state.status !== "speaking") return;
    window.speechSynthesis.pause();
    emit({ status: "paused" });
  },

  resume() {
    if (!supported() || state.status !== "paused") return;
    window.speechSynthesis.resume();
    emit({ status: "speaking" });
  },

  cancel() {
    if (!supported()) return;
    stopKeepalive();
    token++;
    stopAt = null;
    // Status first: onend fires on cancel, and the handler checks this too.
    emit({
      status: "idle",
      progress: 0,
      chunkIndex: 0,
      chunkCount: 0,
      fromSelection: false,
    });
    window.speechSynthesis.cancel();
    boundary = 0;
    wordBoundary = false;
  },

  /**
   * Takes effect on the next chunk, deliberately. An utterance's rate is fixed
   * once it is speaking, and at ~200 characters the wait is a second or two;
   * restarting to save that would repeat a sentence every time the speed
   * changed. `restartHere` exists if that trade is ever worth revisiting.
   */
  setRate(rate) {
    emit({ rate });
  },

  /**
   * Takes effect **now**. A mute that waits for the next chunk keeps making
   * noise after being told not to, which is the one thing a mute cannot do.
   */
  setVolume(volume) {
    const next = Math.min(1, Math.max(0, volume));
    if (next === state.volume) return;
    emit({ volume: next });
    if (state.status !== "idle") restartHere();
  },

  seek(fraction) {
    if (!supported() || chunks.length === 0) return;
    // Dragging the scrubber is asking to read on from there, so this is no
    // longer a read from the reader's selection.
    start(source, offsetForFraction(chunks, fraction), undefined, undefined, false);
  },

  getState() {
    return state;
  },

  getOffset() {
    return boundary;
  },

  hasWordOffset() {
    return wordBoundary;
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/** The server has no speech engine; this is what it renders. */
export function serverSpeechState(): SpeechState {
  return IDLE;
}

/**
 * Called once on the client so `supported` stops being a guess.
 *
 * Runs at import rather than from an effect: `getState` has to return the same
 * object between renders for `useSyncExternalStore`, so it cannot compute this
 * on the way out. The server snapshot says unsupported and the client corrects
 * it on hydration, which is the one frame React is built to handle.
 */
export function detectSpeechSupport() {
  if (state.supported !== supported()) emit({ supported: supported() });
}

if (typeof window !== "undefined") detectSpeechSupport();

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
};

let state: SpeechState = { ...IDLE };
const listeners = new Set<() => void>();

/** Whole text and chunks live outside the state: the UI never renders them. */
let source = "";
let chunks: SpeechChunk[] = [];
let keepalive: number | null = null;

function emit(next: Partial<SpeechState>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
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

/** Speak one chunk, and queue the next when it ends. */
function speakFrom(index: number) {
  if (index >= chunks.length) {
    stopKeepalive();
    emit({ status: "idle", chunkIndex: chunks.length, progress: 1 });
    return;
  }

  const utterance = new SpeechSynthesisUtterance(chunks[index].text);
  utterance.rate = state.rate;
  utterance.volume = state.volume;

  utterance.onend = () => {
    // A cancel fires onend too; only advance if we are still meant to be going.
    if (state.status === "idle") return;
    emit({
      chunkIndex: index + 1,
      progress: progressFor(index + 1, chunks.length),
    });
    speakFrom(index + 1);
  };

  utterance.onerror = () => {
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
function start(text: string, from: number) {
  if (!supported()) return;
  source = text;
  chunks = chunkForSpeech(text, { from });
  if (chunks.length === 0) {
    emit({ status: "idle", progress: 0, chunkIndex: 0, chunkCount: 0 });
    return;
  }
  window.speechSynthesis.cancel();
  emit({ status: "speaking", chunkCount: chunks.length });
  afterCancel(() => speakFrom(0));
}

export const webSpeaker: Speaker = {
  speak(text, from = 0) {
    start(text, from);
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
    // Status first: onend fires on cancel, and the handler checks this to
    // decide whether to advance. Setting it after would speak one more chunk.
    emit({ status: "idle", progress: 0, chunkIndex: 0, chunkCount: 0 });
    window.speechSynthesis.cancel();
    chunks = [];
    source = "";
  },

  /**
   * Takes effect on the next chunk, not this one — an utterance's rate is
   * fixed once it is speaking. At ~200 characters that is a second or two,
   * which is why the chunk size helps here as well.
   */
  setRate(rate) {
    emit({ rate });
  },

  setVolume(volume) {
    emit({ volume: Math.min(1, Math.max(0, volume)) });
  },

  seek(fraction) {
    if (!supported() || chunks.length === 0) return;
    start(source, offsetForFraction(chunks, fraction));
  },

  getState() {
    return state;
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

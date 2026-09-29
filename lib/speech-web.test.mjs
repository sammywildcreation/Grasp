/**
 * The speaking state machine, against a fake engine.
 *
 * Headless Chrome has `speechSynthesis` but no voices, so nothing is ever
 * spoken and no `onend` or `onboundary` ever fires — which is exactly the part
 * of this that broke. A stub engine makes the machine testable: chunks
 * advance when told to, boundaries fire where told, and a restart can be
 * observed rather than listened for.
 */
import { strict as assert } from "node:assert";
import test from "node:test";

const TEXT = Array.from(
  { length: 30 },
  (_, i) =>
    `Section ${i + 1}. Impact measurement is how a venture proves that the change ` +
    `it claims to create is actually happening, and the method matters.`,
).join(" ");

/** Installs a fake engine and returns a freshly imported speaker. */
async function bootSpeaker() {
  const spoken = [];
  let current = null;

  class FakeUtterance {
    constructor(text) {
      this.text = text;
      this.rate = 1;
      this.volume = 1;
    }
  }

  const synth = {
    speak(u) {
      spoken.push({ text: u.text, volume: u.volume, rate: u.rate });
      current = u;
    },
    cancel() {
      // The real engine fires onend when cancelled — the behaviour that made
      // a restart advance the chain a chunk before tokens existed.
      const dying = current;
      current = null;
      dying?.onend?.();
    },
    pause() {},
    resume() {},
  };

  globalThis.window = {
    speechSynthesis: synth,
    SpeechSynthesisUtterance: FakeUtterance,
    setInterval: () => 0,
    clearInterval: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  // afterCancel waits two frames; run them immediately so tests stay linear.
  globalThis.requestAnimationFrame = (fn) => {
    fn();
    return 0;
  };

  // Fresh module per test: the store is module state by design.
  const mod = await import(`./speech-web.ts?t=${Math.random()}`);
  return { speaker: mod.webSpeaker, spoken, engine: synth, currentUtterance: () => current };
}

test("speaking starts at the beginning and reports it", async () => {
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT);
  const s = speaker.getState();
  assert.equal(s.status, "speaking");
  assert.equal(s.chunkIndex, 0);
  assert.equal(s.progress, 0);
  assert.ok(s.chunkCount > 10, "the document should be many chunks");
  assert.ok(spoken.length >= 1, "something was handed to the engine");
});

test("seeking reports the true position, not the start", async () => {
  // The bug Sam hit: the thumb snapped back to 0 on every drag.
  const { speaker } = await bootSpeaker();
  speaker.speak(TEXT);
  const total = speaker.getState().chunkCount;

  speaker.seek(0.5);
  const s = speaker.getState();
  assert.ok(s.progress >= 0.45 && s.progress <= 0.55, `progress was ${s.progress}`);
  assert.equal(s.chunkCount, total, "the chunk count must not change on a seek");
  assert.ok(s.chunkIndex > 0, "chunkIndex should be mid-document");
});

test("seeking does not re-chunk, so later positions stay true", async () => {
  const { speaker } = await bootSpeaker();
  speaker.speak(TEXT);
  const total = speaker.getState().chunkCount;
  for (const f of [0.25, 0.5, 0.75, 0.1]) {
    speaker.seek(f);
    assert.equal(speaker.getState().chunkCount, total, `count changed after seeking to ${f}`);
  }
});

test("a cancelled utterance does not start a second voice", async () => {
  // cancel() fires onend, and onend chains the next chunk. Without the token
  // guard the dying utterance queues a chunk of its own *and* the restart
  // queues the one it meant to — two utterances, two voices.
  //
  // Asserting the reported index does NOT catch this: start() emits the right
  // index immediately afterwards and papers over it. The observable fault is
  // the extra handoff to the engine.
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT);
  const before = spoken.length;
  speaker.seek(0.5);
  assert.equal(
    spoken.length - before,
    1,
    `a seek handed the engine ${spoken.length - before} utterances, not 1`,
  );
});

test("mute takes effect immediately, by restarting", async () => {
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT);
  const before = spoken.length;

  speaker.setVolume(0);

  assert.equal(speaker.getState().volume, 0);
  assert.ok(spoken.length > before, "muting did not hand the engine anything new");
  assert.equal(spoken[spoken.length - 1].volume, 0, "the new utterance is not silent");
  assert.notEqual(speaker.getState().status, "idle", "muting stopped the reading");
});

test("mute restarts from the last word boundary, not the chunk start", async () => {
  const { speaker, spoken, currentUtterance } = await bootSpeaker();
  speaker.speak(TEXT);
  const chunkText = spoken[spoken.length - 1].text;

  // The voice reaches a word some way into the chunk.
  const at = chunkText.indexOf(" ", Math.floor(chunkText.length / 2)) + 1;
  currentUtterance().onboundary({ name: "word", charIndex: at });

  speaker.setVolume(0);
  const restarted = spoken[spoken.length - 1].text;

  assert.ok(
    restarted.length < chunkText.length,
    "restarted from the chunk start, repeating the whole chunk",
  );
  assert.ok(chunkText.endsWith(restarted), "the restart is not a tail of the chunk");
});

test("with no boundary reported, mute falls back to the chunk start", async () => {
  // Firefox has historically not fired onboundary for every voice. Repeating a
  // sentence beats a mute that does nothing.
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT);
  const chunkText = spoken[spoken.length - 1].text;

  speaker.setVolume(0);

  assert.equal(spoken[spoken.length - 1].text, chunkText, "did not restart the chunk");
  assert.equal(spoken[spoken.length - 1].volume, 0);
});

test("setting the same volume twice does not restart anything", async () => {
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT);
  const before = spoken.length;
  speaker.setVolume(1);
  assert.equal(spoken.length, before, "a no-op volume change restarted the audio");
});

test("rate still waits for the next chunk, deliberately", async () => {
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT);
  const before = spoken.length;
  speaker.setRate(2);
  assert.equal(speaker.getState().rate, 2, "the control should look responsive");
  assert.equal(spoken.length, before, "rate restarted the audio; it should not yet");
});

test("cancel stops everything and reports nothing playing", async () => {
  const { speaker } = await bootSpeaker();
  speaker.speak(TEXT);
  speaker.cancel();
  const s = speaker.getState();
  assert.equal(s.status, "idle");
  assert.equal(s.progress, 0);
  assert.equal(s.chunkIndex, 0);
});

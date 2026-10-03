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

test("a word boundary moves the offset and does not replace the state", async () => {
  // The contract 4b's highlighter depends on. A boundary fires about three
  // times a second; if it replaced the state object, every component reading
  // the state through useSyncExternalStore would re-render at that rate for a
  // number none of them use. Same object, Object.is is true, React bails out.
  const { speaker, spoken, currentUtterance } = await bootSpeaker();
  speaker.speak(TEXT);

  const before = speaker.getState();
  const startOffset = speaker.getOffset();
  assert.equal(speaker.hasWordOffset(), false, "no boundary has fired yet");

  let ticks = 0;
  const stop = speaker.subscribe(() => ticks++);
  const chunkText = spoken[spoken.length - 1].text;
  const at = chunkText.indexOf(" ", 10) + 1;
  currentUtterance().onboundary({ name: "word", charIndex: at });
  stop();

  assert.equal(ticks, 1, "subscribers were not told the voice moved");
  assert.equal(speaker.getState(), before, "the state object was replaced");
  assert.equal(speaker.getOffset(), startOffset + at, "the offset did not move");
  assert.equal(speaker.hasWordOffset(), true);
});

test("the offset falls back to the chunk's own start, which is still true", async () => {
  // Firefox has historically not fired onboundary for every voice. A position
  // that is coarse is a position; one that is stale is a highlight in the
  // wrong place.
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT);
  assert.equal(speaker.hasWordOffset(), false);
  assert.equal(speaker.getOffset(), 0, "the first chunk starts at 0");

  const first = spoken[spoken.length - 1].text;
  assert.equal(TEXT.slice(0, first.length), first, "chunk 0 is the head of the text");
});

test("a new chunk forgets the previous chunk's word boundary", async () => {
  const { speaker, spoken, currentUtterance } = await bootSpeaker();
  speaker.speak(TEXT);
  currentUtterance().onboundary({ name: "word", charIndex: 12 });
  assert.equal(speaker.hasWordOffset(), true);

  const before = spoken.length;
  currentUtterance().onend();
  assert.ok(spoken.length > before, "the chain did not advance");
  assert.equal(speaker.hasWordOffset(), false, "stale boundary carried into the next chunk");
  assert.ok(speaker.getOffset() > 12, "the offset did not move on to the new chunk");
});

test("cancel forgets where the voice was", async () => {
  const { speaker, currentUtterance } = await bootSpeaker();
  speaker.speak(TEXT);
  currentUtterance().onboundary({ name: "word", charIndex: 30 });
  speaker.cancel();
  assert.equal(speaker.getOffset(), 0);
  assert.equal(speaker.hasWordOffset(), false);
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

/** Let each utterance finish, in turn, until the speaker stops on its own. */
function runToEnd(speaker, currentUtterance) {
  for (let guard = 0; guard < 200 && speaker.getState().status !== "idle"; guard++) {
    currentUtterance().onend();
  }
}

// ---------------------------------------------------------------------------
// 4c: reading from a selection, and only the selection.
// ---------------------------------------------------------------------------

test("speaking from an offset begins exactly there, not at the top of its chunk", async () => {
  // Without this a read started from a selection begins up to a sentence early.
  const { speaker, spoken } = await bootSpeaker();
  const from = TEXT.indexOf("Impact measurement", 400) + 7;

  speaker.speak(TEXT, from);

  assert.ok(
    TEXT.slice(from).startsWith(spoken[spoken.length - 1].text.slice(0, 20)),
    `began with "${spoken[spoken.length - 1].text.slice(0, 20)}", not at the offset`,
  );
  assert.equal(speaker.getOffset(), from, "the reported position is not the offset asked for");
});

test("a bounded read says the selection and stops", async () => {
  const { speaker, spoken, currentUtterance } = await bootSpeaker();
  const from = TEXT.indexOf("Section 5.");
  const to = TEXT.indexOf("Section 7.");

  speaker.speak(TEXT, from, to);
  runToEnd(speaker, currentUtterance);

  const said = spoken.map((u) => u.text).join(" ");
  assert.equal(speaker.getState().status, "idle", "it did not stop");
  assert.equal(
    said.replace(/\s+/g, " ").trim(),
    TEXT.slice(from, to).replace(/\s+/g, " ").trim(),
    "what was spoken is not what was selected",
  );
});

test("a bound that lands mid-chunk clips that chunk", async () => {
  // The selection ends partway through a chunk. Speaking the rest of the chunk
  // would read text nobody selected.
  const { speaker, spoken, currentUtterance } = await bootSpeaker();
  const to = TEXT.indexOf("proves that", 0);

  speaker.speak(TEXT, 0, to);
  runToEnd(speaker, currentUtterance);

  const said = spoken.map((u) => u.text).join(" ");
  assert.ok(!said.includes("proves"), `read past the end of the selection: "${said}"`);
  assert.ok(said.length > 0);
});

test("an empty or backwards range speaks nothing rather than the whole document", async () => {
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT, 300, 300);
  speaker.speak(TEXT, 300, 100);
  assert.equal(spoken.length, 0);
  assert.equal(speaker.getState().status, "idle");
});

test("an empty range does not interrupt a read already running", async () => {
  const { speaker, spoken } = await bootSpeaker();
  speaker.speak(TEXT);
  const before = spoken.length;
  speaker.speak(TEXT, 300, 300);
  assert.equal(speaker.getState().status, "speaking");
  assert.equal(spoken.length, before, "an invalid request restarted the reading");
});

test("muting during a bounded read keeps the bound", async () => {
  const { speaker, spoken, currentUtterance } = await bootSpeaker();
  const from = TEXT.indexOf("Section 5.");
  const to = TEXT.indexOf("Section 7.");

  speaker.speak(TEXT, from, to);
  speaker.setVolume(0);
  runToEnd(speaker, currentUtterance);

  const said = spoken.map((u) => u.text).join(" ");
  assert.ok(!said.includes("Section 8"), "the mute restart forgot where to stop");
});

test("a seek ends the bound: dragging the scrubber is asking to read on", async () => {
  const { speaker, spoken, currentUtterance } = await bootSpeaker();
  speaker.speak(TEXT, TEXT.indexOf("Section 2."), TEXT.indexOf("Section 3."));
  speaker.seek(0.5);
  runToEnd(speaker, currentUtterance);

  const said = spoken.map((u) => u.text).join(" ");
  assert.ok(said.includes("Section 30"), "the bound survived a seek and stopped the read early");
});

test("an unbounded read after a bounded one reads to the end", async () => {
  const { speaker, spoken, currentUtterance } = await bootSpeaker();
  speaker.speak(TEXT, TEXT.indexOf("Section 2."), TEXT.indexOf("Section 3."));
  speaker.speak(TEXT, TEXT.indexOf("Section 20."));
  runToEnd(speaker, currentUtterance);

  const said = spoken.map((u) => u.text).join(" ");
  assert.ok(said.includes("Section 30"), "a stale bound cut the next read short");
});

test("a read of the whole document is not from a selection", async () => {
  const { speaker } = await bootSpeaker();
  speaker.speak(TEXT);
  assert.equal(speaker.getState().fromSelection, false);
});

test("a read given a place to start is from a selection, even at the very top", async () => {
  // "Read from here" on the first sentence passes 0. The origin is whether a
  // `from` was given, not what it was.
  const { speaker } = await bootSpeaker();
  speaker.speak(TEXT, 0);
  assert.equal(speaker.getState().fromSelection, true);
  speaker.speak(TEXT, 900, 1500);
  assert.equal(speaker.getState().fromSelection, true);
});

test("muting keeps the origin; the scrubber and stopping end it", async () => {
  const { speaker } = await bootSpeaker();
  speaker.speak(TEXT, 900);
  speaker.setVolume(0);
  assert.equal(speaker.getState().fromSelection, true, "a mute restart must not forget it");

  speaker.seek(0.5);
  assert.equal(speaker.getState().fromSelection, false, "a scrub is reading on from there");

  speaker.speak(TEXT, 900);
  speaker.cancel();
  assert.equal(speaker.getState().fromSelection, false);
});

test("a whole-document read after a selection read is not from a selection", async () => {
  const { speaker } = await bootSpeaker();
  speaker.speak(TEXT, 900);
  speaker.speak(TEXT);
  assert.equal(speaker.getState().fromSelection, false);
});

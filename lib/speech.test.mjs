import { strict as assert } from "node:assert";
import test from "node:test";
import {
  chunkAtOffset,
  chunkForSpeech,
  offsetForFraction,
  progressFor,
} from "./speech.ts";

/** A document long enough that a seek lands well inside it. */
const LONG = Array.from(
  { length: 40 },
  (_, i) =>
    `Section ${i + 1}. Impact measurement is how a venture proves that the change ` +
    `it claims to create is actually happening, and the method matters more than the number.`,
).join(" ");

/** Every chunk must be findable again at the offsets it claims. */
function assertOffsetsExact(text, chunks) {
  for (const c of chunks) {
    assert.equal(
      text.slice(c.start, c.end),
      c.text,
      `offsets wrong for ${JSON.stringify(c.text.slice(0, 24))}`,
    );
  }
}

const SENTENCES =
  "Impact measurement is how a venture proves its claims. An output is what you produce. " +
  "An outcome is what changes for the people you produced it for. Impact is the part you " +
  "can attribute to the work rather than to everything else in those people's lives.";

test("short text is one chunk", () => {
  const chunks = chunkForSpeech("Just this.");
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].text, "Just this.");
  assert.deepEqual([chunks[0].start, chunks[0].end], [0, 10]);
});

test("offsets are exact, so 4b can find the text again", () => {
  const chunks = chunkForSpeech(SENTENCES, { limit: 60 });
  assertOffsetsExact(SENTENCES, chunks);
});

test("it breaks at a sentence end when there is one in range", () => {
  const chunks = chunkForSpeech(SENTENCES, { limit: 120 });
  // Every chunk but possibly the last should end a sentence.
  for (const c of chunks.slice(0, -1)) {
    assert.match(c.text, /[.!?…]["'”’)\]]*$/, `does not end a sentence: ${c.text}`);
  }
});

test("it never splits a word", () => {
  const chunks = chunkForSpeech(SENTENCES, { limit: 40 });
  assertOffsetsExact(SENTENCES, chunks);
  for (const c of chunks) {
    const before = SENTENCES[c.start - 1];
    const after = SENTENCES[c.end];
    if (before !== undefined) assert.match(before, /\s/, `starts mid-word: ${c.text}`);
    if (after !== undefined) assert.match(after, /\s/, `ends mid-word: ${c.text}`);
  }
});

test("a single word longer than the limit goes out intact, not cut in half", () => {
  // Splitting it would make the engine pronounce two non-words.
  const long = "Pneumonoultramicroscopicsilicovolcanoconiosis is a word.";
  const chunks = chunkForSpeech(long, { limit: 10 });
  assert.equal(chunks[0].text, "Pneumonoultramicroscopicsilicovolcanoconiosis");
  assertOffsetsExact(long, chunks);
});

test("no chunk is empty or whitespace", () => {
  for (const text of [SENTENCES, "a.  \n\n  b.", "   spaced   out   ", "x"]) {
    for (const c of chunkForSpeech(text, { limit: 12 })) {
      assert.notEqual(c.text.trim(), "", `empty chunk in ${JSON.stringify(text)}`);
      assert.equal(c.text, c.text.trim(), "chunk carries surrounding whitespace");
    }
  }
});

test("whitespace-only text speaks nothing", () => {
  for (const blank of ["", "   ", "\n\n\t "]) {
    assert.deepEqual(chunkForSpeech(blank), []);
  }
});

test("chunks are in order, ascending, and never overlap", () => {
  const chunks = chunkForSpeech(SENTENCES, { limit: 45 });
  for (let i = 1; i < chunks.length; i++) {
    assert.ok(chunks[i].start >= chunks[i - 1].end, "chunks overlap");
    assert.ok(chunks[i].start > chunks[i - 1].start, "chunks are not ascending");
  }
});

test("every word of the text survives chunking", () => {
  // The workaround must not lose anything: spoken words === written words.
  const chunks = chunkForSpeech(SENTENCES, { limit: 37 });
  const spoken = chunks.map((c) => c.text).join(" ").split(/\s+/).filter(Boolean);
  const written = SENTENCES.split(/\s+/).filter(Boolean);
  assert.deepEqual(spoken, written);
});

test("`from` starts exactly where asked, not at a re-chunked boundary", () => {
  const from = SENTENCES.indexOf("An outcome");
  const chunks = chunkForSpeech(SENTENCES, { limit: 60, from });
  assert.equal(chunks[0].start, from);
  assert.ok(chunks[0].text.startsWith("An outcome"));
  assertOffsetsExact(SENTENCES, chunks);
});

test("`from` in the middle of whitespace moves forward to real text", () => {
  const text = "One.     Two.";
  const chunks = chunkForSpeech(text, { from: 5 });
  assert.equal(chunks[0].text, "Two.");
  assert.equal(text.slice(chunks[0].start, chunks[0].end), "Two.");
});

test("`from` out of range is clamped rather than throwing", () => {
  assert.deepEqual(chunkForSpeech(SENTENCES, { from: 10_000 }), []);
  assert.equal(chunkForSpeech(SENTENCES, { from: -50 })[0].start, 0);
});

test("chunkAtOffset finds the chunk a character belongs to", () => {
  const chunks = chunkForSpeech(SENTENCES, { limit: 60 });
  assert.equal(chunkAtOffset(chunks, 0), 0);
  assert.equal(chunkAtOffset(chunks, chunks[1].start), 1);
  assert.equal(chunkAtOffset(chunks, chunks[2].end - 1), 2);
  // Past the end clamps to the last, rather than returning nothing.
  assert.equal(chunkAtOffset(chunks, 10_000), chunks.length - 1);
  assert.equal(chunkAtOffset([], 3), -1);
});

test("progress runs 0 to 1 and never escapes it", () => {
  assert.equal(progressFor(0, 10), 0);
  assert.equal(progressFor(5, 10), 0.5);
  assert.equal(progressFor(10, 10), 1);
  assert.equal(progressFor(99, 10), 1, "clamped above");
  assert.equal(progressFor(-1, 10), 0, "clamped below");
  assert.equal(progressFor(3, 0), 0, "no chunks is no progress, not NaN");
});

test("seeking maps a scrubber position to a chunk's start offset", () => {
  const chunks = chunkForSpeech(SENTENCES, { limit: 60 });
  assert.equal(offsetForFraction(chunks, 0), chunks[0].start);
  assert.equal(offsetForFraction(chunks, 1), chunks[chunks.length - 1].start);
  // Never off the end, whatever a drag reports.
  assert.equal(offsetForFraction(chunks, 5), chunks[chunks.length - 1].start);
  assert.equal(offsetForFraction(chunks, -2), chunks[0].start);
  assert.equal(offsetForFraction([], 0.5), 0);
});

test("a seek lands on a chunk boundary, so speech resumes cleanly", () => {
  const chunks = chunkForSpeech(SENTENCES, { limit: 60 });
  const starts = new Set(chunks.map((c) => c.start));
  for (const f of [0, 0.17, 0.33, 0.5, 0.74, 0.99, 1]) {
    assert.ok(starts.has(offsetForFraction(chunks, f)), `fraction ${f} landed mid-chunk`);
  }
});

test("progress after a seek is the true position in the document", () => {
  // The bug this pins: seeking used to re-chunk from the seek point, so the
  // array was rebuilt and progress was measured against the remainder. The
  // thumb snapped to 0 — and, less visibly, every later position was wrong by
  // however far in the jump had been.
  const all = chunkForSpeech(LONG);
  assert.ok(all.length > 20, "fixture must be long enough to seek inside");

  for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
    const offset = offsetForFraction(all, fraction);
    const index = chunkAtOffset(all, offset);
    const reported = progressFor(index, all.length);

    // Seeking snaps to a chunk start, so the position is exactly the chunk
    // the fraction falls in. Dragging to the far right lands on the START of
    // the last chunk — 39/40, not 1 — because there is still a chunk to read.
    const expected = Math.min(all.length - 1, Math.floor(fraction * all.length));
    assert.equal(index, expected, `seek to ${fraction} chose chunk ${index}`);
    assert.equal(reported, expected / all.length, `seek to ${fraction}`);
    assert.ok(reported <= fraction, "never reports further on than asked for");
  }
});

test("a seek measured against a rebuilt array is wrong — the old behaviour", () => {
  // Kept as the counter-example, so the correct composition above cannot
  // quietly be replaced by the one that looked fine on screen.
  const all = chunkForSpeech(LONG);
  const offset = offsetForFraction(all, 0.5);

  const rebuilt = chunkForSpeech(LONG, { from: offset });
  assert.equal(progressFor(0, rebuilt.length), 0, "rebuilt array reports the start");

  const index = chunkAtOffset(all, offset);
  assert.ok(progressFor(index, all.length) >= 0.49, "whole-document index reports the middle");
});

test("every position in the document maps to a chunk and back", () => {
  const all = chunkForSpeech(LONG);
  for (let i = 0; i < all.length; i++) {
    assert.equal(chunkAtOffset(all, all[i].start), i, `chunk ${i} did not round-trip`);
    assert.equal(chunkAtOffset(all, all[i].end - 1), i, `chunk ${i} end did not round-trip`);
  }
});

test("a mid-chunk restart point still resolves to its own chunk", () => {
  // What mute does: restart from the last word boundary, which is inside a
  // chunk rather than on its edge.
  const all = chunkForSpeech(LONG);
  const chunk = all[7];
  const midway = chunk.start + Math.floor(chunk.text.length / 2);
  assert.equal(chunkAtOffset(all, midway), 7);
  // And the tail spoken from there is real text, not an empty string.
  assert.ok(LONG.slice(midway, chunk.end).trim().length > 0);
});

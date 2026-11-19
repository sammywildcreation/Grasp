import { strict as assert } from "node:assert";
import test from "node:test";
import { capacityBlocksGeneration, capacityLine, MIN_COUNT, reconcileCount } from "./generation-setup.ts";
import { capacityLine as quizLine } from "./quiz-setup.ts";
import { flashcardCapacityLine } from "./flashcard-setup.ts";

test("a document that can carry fewer than the smallest count is a reason generation cannot run", () => {
  for (const c of [0, 1, 2, MIN_COUNT - 1]) assert.equal(capacityBlocksGeneration(c), true, `capacity ${c}`);
});

test("a document that can carry the smallest count or more is not blocked, however few the options", () => {
  for (const c of [MIN_COUNT, 7, 13, 20, 500]) assert.equal(capacityBlocksGeneration(c), false, `capacity ${c}`);
});

test("timed media that can carry one to four is not blocked (it offers what it can); only none is", () => {
  for (const c of [1, 2, 3, MIN_COUNT - 1]) assert.equal(capacityBlocksGeneration(c, true), false, `capacity ${c}`);
  assert.equal(capacityBlocksGeneration(0, true), true);
});

test("the rule agrees with the field: blocked exactly when no count can be held", () => {
  for (const offer of [false, true]) for (let c = 0; c <= 25; c++) {
    assert.equal(capacityBlocksGeneration(c, offer), reconcileCount(5, c, offer) === null, `capacity ${c}, offer ${offer}`);
  }
});

test("the line that goes red is exactly the too-short sentence, and the supports sentence never is", () => {
  const tooShort = quizLine(3);
  assert.match(tooShort, /too short/);
  assert.equal(capacityBlocksGeneration(3), true);
  const supports = quizLine(13);
  assert.match(supports, /supports 13/);
  assert.equal(capacityBlocksGeneration(13), false);
  // for flashcards too
  assert.match(flashcardCapacityLine(3, null), /too short/);
  assert.match(flashcardCapacityLine(13, null), /13 cards/);
  assert.equal(capacityLine(20, { tooShort: "x", supports: () => "y" }), null);
});

test("whenever the line says too short the rule says blocked, for documents, audio, video and a picked part", () => {
  for (const media of [null, "audio", "video", "recording"]) for (const part of [false, true]) {
    for (let c = 0; c <= 25; c++) {
      const q = quizLine(c, media, part), f = flashcardCapacityLine(c, media, part);
      const blocked = capacityBlocksGeneration(c, media !== null);
      assert.equal(/too short/.test(q ?? ""), blocked, `quiz ${media}/${part}/${c}: ${q}`);
      assert.equal(/too short/.test(f ?? ""), blocked, `flashcards ${media}/${part}/${c}: ${f}`);
    }
  }
});

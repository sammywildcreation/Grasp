import test from "node:test";
import assert from "node:assert/strict";
import {
  FLASHCARDS_GENERATING_COPY, FLASHCARDS_FAILED_COPY, FLASHCARDS_REPLACE_FAILED_COPY, flashcardsMeta, showsFlashcardsInHistory, hasDeck,
} from "./flashcard-view.ts";

const NOW = new Date("2026-10-06T12:00:00Z");
const row = (over = {}) => ({ status: "ready", errorCode: null, updatedAt: "2026-10-06T08:00:00Z", progressDone: 10, progressTotal: 10, liveRunId: "r", ...over });

test("the generating copy is the corrected frame's, and counts cards", () => {
  assert.equal(FLASHCARDS_GENERATING_COPY.heading, "Generating Your Flashcards");
  assert.equal(FLASHCARDS_GENERATING_COPY.subtitle, "Writing one card for each part of the document. This keeps going if you leave the page.");
  assert.equal(FLASHCARDS_GENERATING_COPY.count(0, 10), "0 of 10 cards written");
  assert.equal(FLASHCARDS_GENERATING_COPY.count(4, 10), "4 of 10 cards written");
  assert.equal(FLASHCARDS_GENERATING_COPY.cancel, "Cancel");
});

test("the failure screen is the quiz's, headed 'Flashcards didn't generate'", () => {
  assert.equal(FLASHCARDS_FAILED_COPY.title, "Flashcards didn't generate");
  assert.match(FLASHCARDS_FAILED_COPY.body, /^Something failed on our side/);
  assert.equal(FLASHCARDS_REPLACE_FAILED_COPY.note, "That didn't work. Your previous deck is still here.");
});

test("the History row says what exists and nothing about what does not", () => {
  assert.equal(flashcardsMeta(row(), NOW), "Made 4 hours ago · 10 cards");
  assert.equal(flashcardsMeta(row({ progressDone: 1, progressTotal: 1 }), NOW), "Made 4 hours ago · 1 card");
  assert.equal(flashcardsMeta(row({ status: "partial", progressDone: 8, progressTotal: 10 }), NOW), "Made 4 hours ago · 8 of 10 cards");
  assert.equal(flashcardsMeta(row({ status: "processing" }), NOW), "Writing now");
  assert.equal(flashcardsMeta(row({ status: "failed" }), NOW), "Stopped before finishing");
});

test("a deck exists only when something readable is behind the pointer", () => {
  assert.equal(hasDeck(row()), true);
  assert.equal(hasDeck(row({ status: "partial" })), true);
  assert.equal(hasDeck(row({ liveRunId: null })), false);
  assert.equal(hasDeck(row({ status: "processing" })), false, "a run going is not a deck to replace");
  assert.equal(hasDeck(row({ status: "failed" })), false);
  assert.equal(hasDeck(null), false);
});

test("History lists a deck being written, broken or readable, but not a cancelled one with nothing left", () => {
  assert.equal(showsFlashcardsInHistory(null), false);
  assert.equal(showsFlashcardsInHistory(row({ status: "none" })), false);
  assert.equal(showsFlashcardsInHistory(row({ status: "failed", errorCode: "cancelled" })), false);
  assert.equal(showsFlashcardsInHistory(row({ status: "failed", errorCode: "x" })), true);
  assert.equal(showsFlashcardsInHistory(row({ status: "processing" })), true);
  assert.equal(showsFlashcardsInHistory(row()), true);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  FLASHCARD_SETUP_COPY, FLASHCARDS_HISTORY_COPY, scopeLabel, shortDate, deckName, startBody,
} from "./flashcard-setup.ts";
import { THIS_DOCUMENT, topicOptions, capacityLine, canGenerate, canGenerateCount } from "./generation-setup.ts";

const E = (title, page, level = 1) => ({ title, page, level });
const D = (y, m, d) => new Date(y, m - 1, d, 12);

test("the words are Sam's: the redrawn frames, his rulings and the approved sentence", () => {
  assert.equal(FLASHCARD_SETUP_COPY.heading, "Generate Flashcards");
  assert.equal(FLASHCARD_SETUP_COPY.subtitle, "Cards written from this document, each one showing the page it came from.");
  assert.equal(FLASHCARD_SETUP_COPY.countLabel, "How Many Cards?");
  assert.equal(FLASHCARD_SETUP_COPY.generate, "Generate Flashcards");
  assert.equal(FLASHCARD_SETUP_COPY.starting, "Starting…");
  assert.equal(FLASHCARD_SETUP_COPY.count(10), "10 Cards");
  assert.equal(FLASHCARD_SETUP_COPY.replaces, "Generating a new deck replaces the one you have, even if the new one comes out shorter. The old one can't be brought back.");
  assert.equal(FLASHCARDS_HISTORY_COPY.title, "Flashcards History");
  assert.equal(FLASHCARDS_HISTORY_COPY.subtitle, "View your previously generated flashcards");
});

test("there is no Title, no 'about' and nothing in the copy for either", () => {
  for (const k of ["titleLabel", "titlePlaceholder", "aboutLabel", "noHeadings"]) assert.equal(FLASHCARD_SETUP_COPY[k], undefined, k);
});

test("the capacity line uses the flashcards' words and the same rule as the quiz", () => {
  const copy = { tooShort: FLASHCARD_SETUP_COPY.tooShort, supports: FLASHCARD_SETUP_COPY.supports };
  assert.equal(capacityLine(13, copy), "This document supports 13 cards");
  assert.equal(capacityLine(4, copy), "This document is too short for flashcards");
  assert.equal(capacityLine(20, copy), null);
});

test("the scope label: 'Whole document', or the chosen heading VERBATIM", () => {
  const topics = topicOptions([E("Introduction", 1), E("Outputs, outcomes and impact", 3)], 8);
  assert.equal(scopeLabel(topics[0]), "Whole document");
  assert.equal(scopeLabel(THIS_DOCUMENT), "Whole document");
  assert.equal(scopeLabel(topics[2]), "Outputs, outcomes and impact");
});

test("the short date: day and month, no year and no leading zero", () => {
  assert.equal(shortDate(D(2026, 10, 6)), "6 Oct");
  assert.equal(shortDate(D(2026, 1, 31)), "31 Jan");
  assert.equal(shortDate(D(2026, 12, 1)), "1 Dec");
  assert.equal(shortDate(D(2025, 2, 9)), "9 Feb");
});

test("the deck name: '<scope> · <date>'", () => {
  assert.equal(deckName("Whole document", D(2026, 10, 6), null), "Whole document · 6 Oct");
  assert.equal(deckName("Evidence and attribution", D(2026, 10, 6), null), "Evidence and attribution · 6 Oct");
});

test("a same-day repeat within one source takes ' (2)', then ' (3)'", () => {
  const day = D(2026, 10, 6);
  assert.equal(deckName("Whole document", day, "Whole document · 6 Oct"), "Whole document · 6 Oct (2)");
  assert.equal(deckName("Whole document", day, "Whole document · 6 Oct (2)"), "Whole document · 6 Oct (3)");
  assert.equal(deckName("Whole document", day, "Whole document · 6 Oct (9)"), "Whole document · 6 Oct (10)");
});

test("a different day, a different scope, or a typed-looking name is not a repeat", () => {
  const day = D(2026, 10, 6);
  assert.equal(deckName("Whole document", day, "Whole document · 5 Oct"), "Whole document · 6 Oct");
  assert.equal(deckName("Whole document", day, "Evidence · 6 Oct"), "Whole document · 6 Oct");
  assert.equal(deckName("Whole document", day, "My own deck"), "Whole document · 6 Oct");
  assert.equal(deckName("Whole document", day, "Whole document · 6 Oct (x)"), "Whole document · 6 Oct");
  assert.equal(deckName("Whole document", day, "Whole document · 6 Oct (1)"), "Whole document · 6 Oct", "(1) is not a number the rule writes");
});

test("THE REQUEST: title, count, scope and replace, and nothing else; no topic of any kind", () => {
  const body = startBody("src", { title: "  Whole document · 6 Oct  ", count: 10, scope: { kind: "document" } }, false);
  assert.deepEqual(body, { sourceId: "src", title: "Whole document · 6 Oct", count: 10, scope: { kind: "document" }, replace: false });
  assert.deepEqual(Object.keys(body).sort(), ["count", "replace", "scope", "sourceId", "title"]);
  assert.equal(startBody("s", { title: "t", count: 5, scope: { kind: "document" } }, true).replace, true);
  for (const k of Object.keys(body)) assert.ok(!/about|topic|focus/i.test(k), k);
});

test("flashcards and the quiz alike need a chosen count and capacity, and neither asks for a title", () => {
  const cap = { status: "ready", capacity: 13 };
  assert.equal(canGenerateCount({ count: 10 }, cap, false), true);
  assert.equal(canGenerateCount({ count: null }, cap, false), false, "no count chosen yet");
  assert.equal(canGenerateCount({ count: 20 }, cap, false), false, "above capacity");
  assert.equal(canGenerateCount({ count: 10 }, cap, true), false, "while a start is in flight");
  assert.equal(canGenerateCount({ count: 10 }, { status: "loading" }, false), false);
  assert.equal(canGenerateCount({ count: 5 }, { status: "ready", capacity: 4 }, false), false);
  // the quiz's gate is the same: the typed Title was removed (Sam, 12 Oct 2026), so it is the same function
  assert.equal(canGenerate({ count: 10 }, cap, false), true);
  assert.equal(canGenerate({ count: null }, cap, false), false);
  assert.equal(canGenerate({ count: 20 }, cap, false), false);
});

test("the removed select is really gone: nothing in this module offers headings", () => {
  return import("./flashcard-setup.ts").then((m) => {
    for (const k of ["headingOptions", "aboutAvailable", "effectiveScope", "WHOLE_DOCUMENT"]) assert.equal(m[k], undefined, k);
  });
});

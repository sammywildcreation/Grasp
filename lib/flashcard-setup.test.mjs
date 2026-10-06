import test from "node:test";
import assert from "node:assert/strict";
import {
  FLASHCARD_SETUP_COPY, FLASHCARDS_HISTORY_COPY, WHOLE_DOCUMENT, headingOptions, aboutAvailable, effectiveScope, startBody,
} from "./flashcard-setup.ts";
import { THIS_DOCUMENT, topicOptions, capacityLine, canGenerate } from "./generation-setup.ts";

const E = (title, page, level = 1) => ({ title, page, level });

test("the words are Sam's: frame text, his rulings, and the approved sentence", () => {
  assert.equal(FLASHCARD_SETUP_COPY.heading, "Master Memory with Smart Flashcards");
  assert.equal(FLASHCARD_SETUP_COPY.subtitle, "Cards written from this document, each one showing the page it came from.");
  assert.equal(FLASHCARD_SETUP_COPY.titlePlaceholder, "Name this deck");
  assert.equal(FLASHCARD_SETUP_COPY.aboutLabel, "Generate cards about");
  assert.equal(FLASHCARD_SETUP_COPY.countLabel, "How Many Cards?");
  assert.equal(FLASHCARD_SETUP_COPY.generate, "Generate Flashcards");
  assert.equal(FLASHCARD_SETUP_COPY.starting, "Starting…");
  assert.equal(FLASHCARD_SETUP_COPY.count(10), "10 Cards");
  assert.equal(FLASHCARD_SETUP_COPY.replaces, "Generating a new deck replaces the one you have, even if the new one comes out shorter. The old one can't be brought back.");
  assert.equal(FLASHCARDS_HISTORY_COPY.title, "Flashcards History");
  assert.equal(FLASHCARDS_HISTORY_COPY.subtitle, "View your previously generated flashcards");
});

test("the capacity line uses the flashcards' words and the same rule as the quiz", () => {
  const copy = { tooShort: FLASHCARD_SETUP_COPY.tooShort, supports: FLASHCARD_SETUP_COPY.supports };
  assert.equal(capacityLine(13, copy), "This document supports 13 cards");
  assert.equal(capacityLine(4, copy), "This document is too short for flashcards");
  assert.equal(capacityLine(20, copy), null);
});

test("'Generate cards about': Whole document first, then the document's own headings, every level", () => {
  const o = headingOptions([E("Introduction", 1), E("Why", 2, 2), E("Outputs", 5), E("Evidence", 9)], 12);
  assert.deepEqual(o.map((x) => x.label), ["Whole document", "Introduction", "Why", "Outputs", "Evidence"]);
  assert.deepEqual(o[0], WHOLE_DOCUMENT);
  assert.deepEqual(o[1].scope, { kind: "section", title: "Introduction", from_page: 1, to_page: 4 });
  assert.deepEqual(o[2].scope, { kind: "section", title: "Why", from_page: 2, to_page: 4 });
  assert.deepEqual(o[3].scope, { kind: "section", title: "Outputs", from_page: 5, to_page: 8 });
  assert.deepEqual(o[4].scope, { kind: "section", title: "Evidence", from_page: 9, to_page: 12 });
});

test("a heading ends before the next one at its own level or shallower, not before a deeper one", () => {
  const o = headingOptions([E("A", 1, 1), E("A.1", 3, 2), E("A.1.x", 4, 3), E("B", 6, 1)], 8);
  const range = (label) => o.find((x) => x.label === label).scope;
  assert.equal(range("A").to_page, 5);
  assert.equal(range("A.1").to_page, 5);
  assert.equal(range("A.1.x").to_page, 5);
  assert.equal(range("B").to_page, 8);
});

test("no headings: only Whole document, and the select is not available", () => {
  assert.deepEqual(headingOptions([], 40), [WHOLE_DOCUMENT]);
  assert.equal(aboutAvailable(headingOptions([], 40)), false);
  assert.equal(aboutAvailable(headingOptions([E("A", 1)], 10)), true);
});

test("an unknown page count offers nothing invented", () => {
  assert.deepEqual(headingOptions([E("A", 1)], null), [WHOLE_DOCUMENT]);
  assert.deepEqual(headingOptions([E("A", 1)], 0), [WHOLE_DOCUMENT]);
});

test("a heading past the last page, or with no range of its own, is not offered; every range is valid", () => {
  const o = headingOptions([E("Cover", 1), E("Contents", 1), E("Body", 2), E("Ghost", 99)], 5);
  assert.deepEqual(o.map((x) => x.label), ["Whole document", "Contents", "Body"]);
  for (const x of o.slice(1)) assert.ok(x.scope.from_page >= 1 && x.scope.to_page >= x.scope.from_page && x.scope.to_page <= 5);
});

test("two headings with one title are told apart by their pages", () => {
  const o = headingOptions([E("Summary", 1), E("Summary", 5)], 8);
  assert.equal(new Set(o.map((x) => x.id)).size, o.length);
});

test("with the defaults the scope is the whole document: exactly what the generator has always been sent", () => {
  assert.deepEqual(effectiveScope(THIS_DOCUMENT, WHOLE_DOCUMENT), { kind: "document" });
});

test("a chosen heading narrows; left on Whole document, Topics decides", () => {
  const topics = topicOptions([E("One", 1), E("Two", 5)], 8);
  const about = headingOptions([E("One", 1), E("One.a", 2, 2), E("Two", 5)], 8);
  assert.deepEqual(effectiveScope(topics[1], WHOLE_DOCUMENT), topics[1].scope);
  assert.deepEqual(effectiveScope(THIS_DOCUMENT, about[2]), { kind: "section", title: "One.a", from_page: 2, to_page: 4 });
  assert.deepEqual(effectiveScope(topics[1], about[2]), about[2].scope, "a heading beats the topic");
});

test("THE REQUEST: title, count, scope and replace, and nothing else; no 'about' of any kind", () => {
  const body = startBody("src", { title: "  Cards on measurement  ", count: 10, scope: { kind: "document" } }, false);
  assert.deepEqual(body, { sourceId: "src", title: "Cards on measurement", count: 10, scope: { kind: "document" }, replace: false });
  assert.deepEqual(Object.keys(body).sort(), ["count", "replace", "scope", "sourceId", "title"]);
  assert.equal(startBody("s", { title: "t", count: 5, scope: { kind: "document" } }, true).replace, true);
  for (const k of Object.keys(body)) assert.ok(!/about|topic|focus/i.test(k), k);
});

test("Generate needs a typed title and a chosen count: the title is required and never derived", () => {
  const cap = { status: "ready", capacity: 13 };
  assert.equal(canGenerate({ title: "", count: 10 }, cap, false), false);
  assert.equal(canGenerate({ title: "  ", count: 10 }, cap, false), false);
  assert.equal(canGenerate({ title: "Cards", count: null }, cap, false), false, "no count chosen yet");
  assert.equal(canGenerate({ title: "Cards", count: 10 }, cap, false), true);
  assert.equal(canGenerate({ title: "Cards", count: 20 }, cap, false), false, "above capacity");
  assert.equal(canGenerate({ title: "Cards", count: 10 }, cap, true), false, "while a start is in flight");
});

test("a nested heading that starts on its parent's page covers the same pages, so it is not a second option", () => {
  const o = headingOptions([E("A", 1, 1), E("A.1", 1, 2), E("B", 5, 1)], 8);
  assert.deepEqual(o.map((x) => x.label), ["Whole document", "A", "B"]);
  assert.equal(new Set(o.map((x) => x.id)).size, o.length, "two options with one id would collide in a select");
});

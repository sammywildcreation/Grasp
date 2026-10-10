/**
 * The flashcards home is ONE component in four states, and the panel renders it for every
 * one of them. This exists because the returning path once fell through to the old
 * "Generate Flashcards / Get Started" screen: the first-time screen had been updated and the
 * deck path had not, so a reader with a deck was told how to make a first one.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlashcardDeckHome } from "./FlashcardDeckHome.tsx";

const SUMMARY = { inDeck: 10, dueToday: 6, newCount: 4, learningCount: 4, knownCount: 2, dueTomorrow: 3, nextDueDate: "2026-10-09", nextDueCount: 6, oldestOverdueDays: 0 };
const render = (props) => renderToStaticMarkup(createElement(FlashcardDeckHome, { today: "2026-10-08", hasSessions: true, ...props }));
const OLD = ["Generate Flashcards", "Cards written from this document", "Get Started"];

test("no deck: the first-time screen, with no rows", () => {
  const html = render({ summary: null });
  assert.match(html, /Flashcards/);
  assert.match(html, /Make my first cards/);
  assert.doesNotMatch(html, /View all cards in full|Make new cards/);
});

test("a deck with cards due: screen 10, with the counts and the two rows", () => {
  const html = render({ summary: SUMMARY });
  assert.match(html, /6 cards due today/);
  assert.match(html, /4 new[^<]*4 learning[^<]*2 known/);
  assert.match(html, /Start review/);
  assert.match(html, /View all cards in full/);
  assert.match(html, /Make new cards/);
  assert.match(html, /Replaces the cards you have now/);
  for (const old of OLD) assert.doesNotMatch(html, new RegExp(old), `the old screen's "${old}" is back`);
});

test("a deck with nothing due: screen 11", () => {
  const html = render({ summary: { ...SUMMARY, dueToday: 0, newCount: 0 } });
  assert.match(html, /All caught up/);
  assert.match(html, /Your next 6 cards are due tomorrow/);
  assert.match(html, /Review early/);
  assert.match(html, /View all cards in full/);
});

test("a deck never studied: screen 05, no rows", () => {
  const html = render({ summary: { ...SUMMARY, dueToday: 10, newCount: 10, learningCount: 0, knownCount: 0 }, hasSessions: false });
  assert.match(html, /10 cards ready/);
  assert.match(html, /Start review/);
  assert.doesNotMatch(html, /View all cards in full/);
});

test("while a deck's counts load, nothing claims there is no deck", () => {
  const html = render({ summary: null, loading: true });
  assert.doesNotMatch(html, /Make my first cards|Flashcards<|Start review/);
});

test("the panel renders the home for every path, and keeps no screen of its own", () => {
  const src = readFileSync(new URL("./FlashcardPanel.tsx", import.meta.url), "utf8");
  assert.match(src, /<FlashcardDeckHome[\s>]/);
  assert.doesNotMatch(src, /GetStarted/, "the panel has a third home path");
  assert.doesNotMatch(src, /FLASHCARD_SETUP_COPY\.getStarted/);
  assert.doesNotMatch(src, /ToolHistoryCard|FLASHCARDS_HISTORY_COPY/, "a flashcard history card was added back");
});

/**
 * All cards (12): read-only; each row shows its question, its page and its state, and the
 * response and explanation sit behind the card's own "Show answer". Per-card, nothing remembered.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlashcardAllCards } from "./FlashcardAllCards.tsx";

const cards = [
  { id: "a", position: 1, question: "QUESTION-A", answer: "ANSWER-A", explanation: "EXPLANATION-A", page: 4, dueAt: "2026-10-08T08:00:00Z" },
  { id: "b", position: 2, question: "QUESTION-B", answer: "ANSWER-B", explanation: "", page: 7, dueAt: null },
];
const html = renderToStaticMarkup(createElement(FlashcardAllCards, { cards, today: "2026-10-08", tz: "UTC" }));

test("a row shows the question, the page and the state, and no answer by scrolling", () => {
  assert.match(html, /QUESTION-A/);
  assert.match(html, /QUESTION-B/);
  assert.match(html, /Page 4/);
  assert.match(html, /Due today/);
  assert.match(html, /Not seen yet/);
  assert.doesNotMatch(html, /ANSWER-A|ANSWER-B|EXPLANATION-A/, "the response and the explanation are not in the page until asked for");
});

test("every card has its own Show answer, the same words as the review card", () => {
  assert.equal((html.match(/>Show answer</g) ?? []).length, 2);
});

test("Source is plain text that still jumps: a button with no chip, no select, no chevron", () => {
  assert.doesNotMatch(html, /<select|copy-link|arrow-down|required|\*</);
  const src = readFileSync(new URL("./FlashcardAllCards.tsx", import.meta.url), "utf8");
  assert.match(src, /scrollToSourcePage\(c\.page\)/);
  assert.doesNotMatch(src, /PageChip/);
});

test("answers are revealed per card and nothing is remembered between visits", () => {
  const src = readFileSync(new URL("./FlashcardAllCards.tsx", import.meta.url), "utf8");
  assert.match(src, /useState<ReadonlySet<string>>\(new Set\(\)\)/);
  assert.doesNotMatch(src, /localStorage|sessionStorage|cookie/);
});

test("Back keeps its grey and is unlike 09's Done; its ground runs to the panel edge; there is no Key concept", () => {
  const src = readFileSync(new URL("./FlashcardAllCards.tsx", import.meta.url), "utf8");
  assert.match(src, /variant="ghostSoft"/);
  assert.match(src, /-mb-4[^"]*xl:-mb-6/);
  assert.doesNotMatch(html, /Key concept/);
});

test("exactly four fields, in order: Question, Response, Explanation, Source (once a card is opened)", () => {
  const src = readFileSync(new URL("./FlashcardAllCards.tsx", import.meta.url), "utf8");
  const labels = [...src.matchAll(/REVIEW_COPY\.(question|response|explanation|source)\b/g)].map((m) => m[1]);
  assert.deepEqual(labels, ["question", "source", "response", "explanation"].filter((l) => labels.includes(l)));
  assert.equal(new Set(labels).size, 4);
  assert.doesNotMatch(src.replace(/Key concept" is[^\n]*/g, ""), /key ?concept/i);
});

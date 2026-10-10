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

const NOW = Date.parse("2026-10-08T12:00:00Z");
const cards = [
  { id: "a", position: 1, question: "QUESTION-A", answer: "ANSWER-A", explanation: "EXPLANATION-A", page: 4, dueAt: "2026-10-08T08:00:00Z", lastRating: "got_it" },
  { id: "b", position: 2, question: "QUESTION-B", answer: "ANSWER-B", explanation: "", page: 7, dueAt: null, lastRating: null },
  { id: "c", position: 3, question: "QUESTION-C", answer: "ANSWER-C", explanation: "", page: 8, dueAt: "2026-10-13T08:00:00Z", lastRating: "got_it" },
  { id: "d", position: 4, question: "QUESTION-D", answer: "ANSWER-D", explanation: "", page: 9, dueAt: "2026-10-10T12:00:00Z", lastRating: "bring_back" },
  { id: "e", position: 5, question: "QUESTION-E", answer: "ANSWER-E", explanation: "", page: 9, dueAt: "2026-10-08T12:10:00Z", lastRating: "bring_back" },
];
const html = renderToStaticMarkup(createElement(FlashcardAllCards, { cards, now: NOW, tz: "UTC" }));

test("a row shows the question, the page and the state, and no answer by scrolling", () => {
  assert.match(html, /QUESTION-A/);
  assert.match(html, /QUESTION-B/);
  assert.match(html, /Page 4/);
  assert.match(html, /Due today/);
  assert.match(html, /Not seen yet/);
  assert.doesNotMatch(html, /ANSWER-A|ANSWER-B|EXPLANATION-A/, "the response and the explanation are not in the page until asked for");
});

test("every card has its own Show answer, the same words as the review card", () => {
  assert.equal((html.match(/>Show answer</g) ?? []).length, 5);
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

test("the badge speaks only when it has something to say: a cleared card has none", () => {
  const badges = [...html.matchAll(/<span class="rounded-6[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);
  // a: due today; b: never seen; c: CLEARED, due Tuesday -> no badge; d: sent to 2 days; e: held ten minutes
  assert.deepEqual(badges, ["Due today", "Not seen yet", "Due Saturday", "Due in 10 minutes"]);
  assert.doesNotMatch(html, /Due Tuesday|Due in 5 days/);
});

test("Show answer reads as a button: the outline pattern, a bound stroke, no fill, and not black", () => {
  const btn = html.match(/<button[^>]*aria-expanded="false"[^>]*>/)[0];
  assert.match(btn, /bg-transparent/);
  assert.match(btn, /border-fill-primary/, "the stroke is orange, bound to fill/primary");
  assert.doesNotMatch(btn, /border-stroke-soft-200/);
  assert.doesNotMatch(btn, /text-fill-primary|text-orange/, "the label stays dark: the outline alone carries it");
  assert.match(btn, /rounded-12/);
  assert.match(btn, /text-text-strong-950/);
  assert.doesNotMatch(btn, /bg-bg-strong-950|bg-orange|bg-fill-primary/, "no fill");
  const css = readFileSync(new URL("./Button.tsx", import.meta.url), "utf8");
  const outline = css.slice(css.indexOf("  outline:"), css.indexOf("  // \"Back\" on the all-cards"));
  assert.doesNotMatch(outline, /#[0-9a-fA-F]{3,8}/, "the stroke is a token, never a hex");
});

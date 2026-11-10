/**
 * A quiz of a recording, as the reader sees it, anywhere in the quiz path.
 *
 * The standing rule: a reader never sees a page number for a recording, nor a promise of one. These render the real
 * components and fail if a page chip, the word "page" or a list of pages and headings can reach the screen for an
 * audio source, and that the time chip is the one the summary uses.
 */
import { strict as assert } from "node:assert";
import fs from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QuizResultCard } from "./QuizResultCard.tsx";
import { QuizSetup } from "./QuizSetup.tsx";
import { parseQuestion } from "../lib/quiz-take.ts";
import { mediaTopics, topicOptions } from "../lib/generation-setup.ts";
import { capacityLine, quizSubtitle, setupCopy } from "../lib/quiz-setup.ts";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const render = (el) => renderToStaticMarkup(el);
const TIME = { startMs: 240_000, endMs: 360_000 };
const ROW = (cite) => ({
  id: "q1", position: 1, kind: "multiple_choice", stem: "What is described?", correct_option: "a", explanation: "Because.",
  options: [{ id: "a", text: "One" }, { id: "b", text: "Two" }], evidence: [{ text: "The speaker explains it plainly.", match: "exact" }], cite,
});

test("a recording's question cites its moment: no page, a time", () => {
  const q = parseQuestion(ROW({ start_ms: 240_000, end_ms: 360_000 }), true);
  assert.equal(q.page, null);
  assert.deepEqual(q.time, TIME);
});

test("a page cite on a recording's question is shown as NOTHING, never as a page", () => {
  const q = parseQuestion(ROW({ page: 3 }), true);
  assert.equal(q.page, null);
  assert.equal(q.time ?? null, null);
  const q2 = parseQuestion(ROW({ page: 3, start_ms: 1, end_ms: 2 }), true);
  assert.equal(q2.page, null);
});

test("a document's question is unchanged: a page, never a time", () => {
  const q = parseQuestion(ROW({ page: 7 }));
  assert.equal(q.page, 7);
  assert.equal(q.time ?? null, null);
  assert.equal(parseQuestion(ROW({ start_ms: 1, end_ms: 2 }))?.time ?? null, null, "a time cite on a document earns no chip");
});

test("the result card shows a recording's moment as the summary's time chip, and no page", () => {
  const html = render(createElement(QuizResultCard, { correct: true, page: null, time: TIME, evidence: ["The speaker explains it plainly."], explanation: "Because." }));
  assert.match(html, /4:00–6:00/);
  assert.match(html, /aria-label="Play from 4:00"/);
  assert.ok(!/page/i.test(html), html);
  const wrong = render(createElement(QuizResultCard, { correct: false, page: null, time: TIME, evidence: [], explanation: "Because." }));
  assert.ok(!/page/i.test(wrong));
});

test("the result card is unchanged for a document, and shows no chip when it has neither", () => {
  assert.match(render(createElement(QuizResultCard, { correct: true, page: 7, evidence: [], explanation: "x" })), /Page 7/);
  const none = render(createElement(QuizResultCard, { correct: true, page: null, evidence: [], explanation: "x" }));
  assert.ok(!/Page|Play from/.test(none));
});

test("a recording's quiz setup says nothing about a document, a page, a section or a heading", () => {
  const html = render(createElement(QuizSetup, {
    topics: mediaTopics("audio"), media: "audio", replaces: true,
    loadCapacity: async () => ({ ok: true, capacity: 10 }), onGenerate: async () => ({ ok: true }),
  }));
  assert.match(html, /The whole audio/);
  assert.ok(html.includes(quizSubtitle("audio")));
  // What a reader can read: the text, not the option's internal value or a class name.
  const visible = html.replace(/<[^>]*>/g, " ");
  assert.ok(!/page|document|section|heading|chapter/i.test(visible), visible);
  assert.ok(visible.replace(/&#x27;/g, "'").includes(setupCopy("audio").replaces), "the replace warning is still said");
});

test("a document's quiz setup is unchanged", () => {
  const html = render(createElement(QuizSetup, {
    topics: topicOptions([], null), replaces: false,
    loadCapacity: async () => ({ ok: true, capacity: 10 }), onGenerate: async () => ({ ok: true }),
  }));
  assert.match(html, /This document/);
  assert.match(html, /each one showing the page it came from/);
});

test("timed media's scope picker offers ONLY the whole source, in its own noun, whatever else it could list", () => {
  for (const noun of ["audio", "video", "recording"]) {
    const topics = mediaTopics(noun);
    assert.equal(topics.length, 1);
    assert.equal(topics[0].label, `The whole ${noun}`);
    assert.deepEqual(topics[0].scope, { kind: "document" });
  }
});

test("every line the quiz says for timed media is free of pages and documents", () => {
  const lines = [
    setupCopy("audio").tooShort, setupCopy("audio").supports(7), setupCopy("audio").supports(1), setupCopy("audio").capacityFailed,
    quizSubtitle("audio"), capacityLine(0, "audio"), capacityLine(3, "audio"), capacityLine(12, "audio"),
  ];
  for (const l of lines) assert.ok(l && !/page|document/i.test(l), l);
  assert.equal(capacityLine(3), "This document is too short for a quiz", "the document's own lines are unchanged");
  assert.equal(capacityLine(7), "This document supports 7 questions");
  assert.equal(capacityLine(20, "audio"), null);
});

test("the quiz path reaches no page for a recording by any other road", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
// CHANGED ON PURPOSE (10 Nov 2026): with a range picked the copy says "that part", so these functions take a `part` flag (false by default: every
  // existing string is unchanged) and the picker takes the range.
  assert.match(page, /noun \? mediaTopics\(noun, pickedPart\)/, "timed media is offered no sections");
  assert.match(page, /parseQuestion\(r as Record<string, unknown>, mediaNoun\(source\.kind\) !== null\)/);
  assert.match(read("./QuizPanel.tsx"), /media=\{media\}\s+replaces/, "the setup form is told");
  assert.match(read("./SummaryPanel.tsx"), /media=\{media\}\s+initial=\{quizInitial\}/, "the panel tells the quiz");
  assert.match(read("./QuizTaking.tsx"), /time=\{q\.time\}/);
  assert.equal((read("./QuizResultCard.tsx").match(/<PageChip\b/g) ?? []).length, 1);
  assert.match(read("./QuizResultCard.tsx"), /page !== null \? <PageChip/, "a page chip only for a page");
});

test("the states a static render cannot reach are wired to the recording's words too (read from the source, as the effect loads them)", () => {
  const setup = read("./QuizSetup.tsx");
  assert.match(setup, /capacityLine\(capacity\.capacity, media, part\)/, "the 'supports N questions' / 'too short' line");
  assert.match(setup, /setupCopy\(media, part\)\.capacityFailed/, "the failed-check line");
  assert.match(setup, /setupCopy\(media, part\)\.replaces/);
  assert.ok(!/QUIZ_SETUP_COPY\b/.test(setup), "the setup form never reads the document's copy directly");
  const panel = read("./QuizPanel.tsx");
  assert.match(panel, /subtitle=\{quizSubtitle\(media, hasPart\(topics\)\)\}/, "the quiz's start screen");
  assert.match(panel, /setupCopy\(media, hasPart\(topics\)\)\.supports\(result\.capacity\)/, "the refusal that names a capacity");
  assert.ok(!/QUIZ_SETUP_COPY\b/.test(panel));
});

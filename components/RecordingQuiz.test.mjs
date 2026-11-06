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
import { recordingTopics, topicOptions, THIS_RECORDING } from "../lib/generation-setup.ts";
import {
  capacityLine, QUIZ_SETUP_COPY_RECORDING, QUIZ_SUBTITLE_RECORDING, setupCopy,
} from "../lib/quiz-setup.ts";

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
    topics: recordingTopics(), recording: true, replaces: true,
    loadCapacity: async () => ({ ok: true, capacity: 10 }), onGenerate: async () => ({ ok: true }),
  }));
  assert.match(html, /The whole recording/);
  assert.ok(html.includes(QUIZ_SUBTITLE_RECORDING));
  // What a reader can read: the text, not the option's internal value or a class name.
  const visible = html.replace(/<[^>]*>/g, " ");
  assert.ok(!/page|document|section|heading|chapter/i.test(visible), visible);
  assert.ok(visible.replace(/&#x27;/g, "'").includes(QUIZ_SETUP_COPY_RECORDING.replaces), "the replace warning is still said");
});

test("a document's quiz setup is unchanged", () => {
  const html = render(createElement(QuizSetup, {
    topics: topicOptions([], null), replaces: false,
    loadCapacity: async () => ({ ok: true, capacity: 10 }), onGenerate: async () => ({ ok: true }),
  }));
  assert.match(html, /This document/);
  assert.match(html, /each one showing the page it came from/);
});

test("a recording's scope picker offers ONLY the whole recording, whatever else the source could list", () => {
  assert.deepEqual(recordingTopics(), [THIS_RECORDING]);
  assert.equal(THIS_RECORDING.label, "The whole recording");
  assert.deepEqual(THIS_RECORD_SCOPE(), { kind: "document" });
  function THIS_RECORD_SCOPE() { return THIS_RECORDING.scope; }
});

test("every line the quiz says for a recording is free of pages and documents", () => {
  const lines = [
    QUIZ_SETUP_COPY_RECORDING.tooShort, QUIZ_SETUP_COPY_RECORDING.supports(7), QUIZ_SETUP_COPY_RECORDING.capacityFailed,
    QUIZ_SUBTITLE_RECORDING, capacityLine(3, true), capacityLine(12, true), setupCopy(true).supports(4),
  ];
  for (const l of lines) assert.ok(l && !/page|document/i.test(l), l);
  assert.equal(capacityLine(3), "This document is too short for a quiz", "the document's own line is unchanged");
  assert.equal(capacityLine(20, true), null);
});

test("the quiz path reaches no page for a recording by any other road", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  assert.match(page, /source\.kind === "audio" \? recordingTopics\(\)/, "a recording is offered no sections");
  assert.match(page, /parseQuestion\(r as Record<string, unknown>, source\.kind === "audio"\)/);
  assert.match(read("./QuizPanel.tsx"), /recording=\{recording\}/, "the setup form is told");
  assert.match(read("./SummaryPanel.tsx"), /recording=\{recording\}\s+initial=\{quizInitial\}/, "the panel tells the quiz");
  assert.match(read("./QuizTaking.tsx"), /time=\{q\.time\}/);
  assert.equal((read("./QuizResultCard.tsx").match(/<PageChip\b/g) ?? []).length, 1);
  assert.match(read("./QuizResultCard.tsx"), /page !== null \? <PageChip/, "a page chip only for a page");
});

test("the states a static render cannot reach are wired to the recording's words too (read from the source, as the effect loads them)", () => {
  const setup = read("./QuizSetup.tsx");
  assert.match(setup, /capacityLine\(capacity\.capacity, recording\)/, "the 'supports N questions' / 'too short' line");
  assert.match(setup, /setupCopy\(recording\)\.capacityFailed/, "the failed-check line");
  assert.match(setup, /setupCopy\(recording\)\.replaces/);
  assert.ok(!/QUIZ_SETUP_COPY\b/.test(setup), "the setup form never reads the document's copy directly");
  const panel = read("./QuizPanel.tsx");
  assert.match(panel, /subtitle=\{recording \? QUIZ_SUBTITLE_RECORDING : QUIZ_START_COPY\.subtitle\}/, "the quiz's start screen");
  assert.match(panel, /setupCopy\(recording\)\.supports\(result\.capacity\)/, "the refusal that names a capacity");
  assert.ok(!/QUIZ_SETUP_COPY\b/.test(panel));
});

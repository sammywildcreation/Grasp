import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LEVEL, QUIZ_SETUP_COPY, capacityLine } from "./quiz-setup.ts";
import {
  GENERATION_COUNTS as QUESTION_COUNTS, MIN_COUNT as MIN_QUESTIONS, THIS_DOCUMENT,
  topicOptions, countOptions, reconcileCount, canGenerate,
  interpretCapacity, interpretStart,
} from "./generation-setup.ts";

const READY = (capacity) => ({ status: "ready", capacity });
const FORM = { topicId: "document", count: 5, questionType: "mixed", level: "medium" };

test("counts are 5, 10, 15 and 20, Medium is the default level", () => {
  assert.deepEqual([...QUESTION_COUNTS], [5, 10, 15, 20]);
  assert.equal(DEFAULT_LEVEL, "medium");
});

test("every count is offered and the ones above capacity are disabled", () => {
  assert.deepEqual(countOptions(13), [
    { value: 5, disabled: false }, { value: 10, disabled: false },
    { value: 15, disabled: true }, { value: 20, disabled: true },
  ]);
  assert.ok(countOptions(20).every((o) => !o.disabled));
  assert.ok(countOptions(4).every((o) => o.disabled));
  assert.deepEqual(countOptions(5).map((o) => o.disabled), [false, true, true, true]);
});

test("the reason is Sam's sentence with the number from the capacity call", () => {
  assert.equal(capacityLine(13), "This document supports 13 questions");
  assert.equal(capacityLine(19), "This document supports 19 questions");
  assert.equal(capacityLine(20), null);
  assert.equal(capacityLine(300), null);
  assert.equal(capacityLine(5), "This document supports 5 questions", "exactly the smallest count is enough");
  assert.equal(capacityLine(4), "This document is too short for a quiz");
  assert.equal(capacityLine(0), "This document is too short for a quiz");
  assert.equal(QUIZ_SETUP_COPY.replaces, "Generating a new quiz replaces the one you have, even if the new one comes out shorter. The old one can't be brought back.");
});

test("a count that is no longer allowed falls to the largest that is", () => {
  assert.equal(reconcileCount(20, 13), 10);
  assert.equal(reconcileCount(15, 7), 5);
  assert.equal(reconcileCount(10, 13), 10);
  assert.equal(reconcileCount(5, 4), null);
  assert.equal(reconcileCount(20, 20), 20);
});

test("Generate needs the capacity and a supported count, and nothing typed", () => {
  assert.equal(canGenerate(FORM, READY(13), false), true);
  assert.equal(canGenerate(FORM, { status: "loading" }, false), false);
  assert.equal(canGenerate(FORM, { status: "failed" }, false), false);
  assert.equal(canGenerate({ ...FORM, count: 15 }, READY(13), false), false);
  assert.equal(canGenerate({ ...FORM, count: null }, READY(13), false), false);
  assert.equal(canGenerate(FORM, READY(MIN_QUESTIONS - 1), false), false);
  assert.equal(canGenerate(FORM, READY(13), true), false);
});

test("there is no title to type: a quiz is named after its scope and the date, like a deck", async () => {
  const { readFileSync } = await import("node:fs");
  const form = readFileSync(new URL("../components/QuizSetup.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(form, /label="Title"|Name this quiz|setTitle/);
  const panel = readFileSync(new URL("../components/QuizPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /title: deckName\(/, "the name is derived, because the server still requires a title and the column stays populated");
  assert.equal(Object.keys(FORM).includes("title"), false);
});

test("topics: this document first, then the document's own sections", () => {
  const entries = [
    { title: "Introduction", page: 1, level: 0 },
    { title: "Outputs", page: 3, level: 0 },
    { title: "Evidence", page: 9, level: 0 },
  ];
  const t = topicOptions(entries, 12);
  assert.deepEqual(t.map((x) => x.label), ["This document", "Introduction", "Outputs", "Evidence"]);
  assert.deepEqual(t[0], THIS_DOCUMENT);
  assert.deepEqual(t[1].scope, { kind: "section", title: "Introduction", from_page: 1, to_page: 2 });
  assert.deepEqual(t[2].scope, { kind: "section", title: "Outputs", from_page: 3, to_page: 8 });
  assert.deepEqual(t[3].scope, { kind: "section", title: "Evidence", from_page: 9, to_page: 12 });
});

test("topics: no index means this document is the only topic, never a page list", () => {
  assert.deepEqual(topicOptions([], 40), [THIS_DOCUMENT]);
  assert.deepEqual(topicOptions([{ title: "A", page: 1, level: 0 }], null), [THIS_DOCUMENT]);
});

test("topics: nested entries fold into their chapter, and the chapter spans them", () => {
  const t = topicOptions([
    { title: "One", page: 1, level: 1 }, { title: "One.a", page: 2, level: 2 },
    { title: "Two", page: 5, level: 1 }, { title: "Two.a", page: 6, level: 2 },
  ], 8);
  assert.deepEqual(t.map((x) => x.label), ["This document", "One", "Two"]);
  assert.deepEqual(t[1].scope, { kind: "section", title: "One", from_page: 1, to_page: 4 });
  assert.deepEqual(t[2].scope, { kind: "section", title: "Two", from_page: 5, to_page: 8 });
});

test("topics: a section that shares its start page with the next has no range of its own", () => {
  const t = topicOptions([
    { title: "Cover", page: 1, level: 0 }, { title: "Contents", page: 1, level: 0 },
    { title: "Body", page: 2, level: 0 },
  ], 4);
  assert.deepEqual(t.map((x) => x.label), ["This document", "Contents", "Body"]);
});

test("topics: an entry beyond the last page is not offered, and every range is valid", () => {
  const t = topicOptions([{ title: "A", page: 1, level: 0 }, { title: "Ghost", page: 99, level: 0 }], 10);
  assert.deepEqual(t.map((x) => x.label), ["This document", "A"]);
  for (const o of t.slice(1)) {
    assert.ok(o.scope.from_page >= 1 && o.scope.to_page >= o.scope.from_page && o.scope.to_page <= 10);
  }
});

test("topics: two sections with the same title are told apart by their pages", () => {
  const t = topicOptions([
    { title: "Summary", page: 1, level: 0 }, { title: "Summary", page: 5, level: 0 },
  ], 8);
  assert.equal(new Set(t.map((x) => x.id)).size, t.length);
});

test("capacity reply: a number is a number; no text is too short, not a failure", () => {
  assert.deepEqual(interpretCapacity(200, { capacity: 13 }), { ok: true, capacity: 13 });
  assert.deepEqual(interpretCapacity(200, { capacity: 0 }), { ok: true, capacity: 0 });
  assert.deepEqual(interpretCapacity(409, { error: "no_text" }), { ok: true, capacity: 0 });
  assert.equal(interpretCapacity(409, { error: "Source is pending, not ready" }).ok, false);
  assert.equal(interpretCapacity(500, {}).ok, false);
  assert.equal(interpretCapacity(200, { capacity: "13" }).ok, false);
  assert.equal(interpretCapacity(200, null).ok, false);
});

test("start reply: each refusal about the reader's own state has its own code", () => {
  assert.deepEqual(interpretStart(202, { activityId: "a", quizRunId: "q" }), { ok: true, activityId: "a", quizRunId: "q" });
  assert.deepEqual(interpretStart(409, { error: "already_running", activityId: "a" }), { ok: true, alreadyRunning: true, activityId: "a" });
  assert.deepEqual(interpretStart(409, { error: "would_replace" }), { ok: false, code: "would_replace" });
  assert.deepEqual(interpretStart(409, { error: "attempt_in_progress", attemptId: "t" }), { ok: false, code: "attempt_in_progress", attemptId: "t" });
  assert.deepEqual(interpretStart(422, { error: "exceeds_capacity", capacity: 13 }), { ok: false, code: "exceeds_capacity", capacity: 13 });
  assert.deepEqual(interpretStart(400, { error: "Missing title" }), { ok: false, code: "failed", error: "Missing title" });
  assert.equal(interpretStart(500, null).ok, false);
});

test("a run already going is not reported as a failure", () => {
  const r = interpretStart(409, { error: "already_running" });
  assert.equal(r.ok, true);
  assert.equal(r.alreadyRunning, true);
});

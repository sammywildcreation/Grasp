import test from "node:test";
import assert from "node:assert/strict";
import {
  quizMeta, showsInHistory, opensQuizView, QUIZ_REPLACE_FAILED_COPY,
  QUIZ_GENERATING_COPY, QUIZ_FAILED_COPY,
} from "./quiz-view.ts";
import { generationScreen as quizScreen, progressPercent, isRestoredAfterFailure, RUN_FAILED, CANCELLED } from "./generation-view.ts";

const NOW = Date.parse("2026-10-05T12:00:00Z");
const row = (over = {}) => ({ status: "processing", errorCode: null, updatedAt: "2026-10-05T11:59:00Z", progressDone: 4, progressTotal: 10, liveRunId: null, ...over });

test("no quiz, or none yet, is the setup form", () => {
  assert.equal(quizScreen(null, NOW), "setup");
  assert.equal(quizScreen(row({ status: "none" }), NOW), "setup");
});

test("a run going is generating, and stalled once silent past the server's window", () => {
  assert.equal(quizScreen(row(), NOW), "generating");
  assert.equal(quizScreen(row({ status: "pending" }), NOW), "generating");
  assert.equal(quizScreen(row({ updatedAt: "2026-10-05T11:55:00Z" }), NOW), "stalled");
  assert.equal(quizScreen(row({ updatedAt: "2026-10-05T11:56:30Z" }), NOW), "generating");
});

test("a cancelled run is the setup form, never 'Quiz didn't generate'", () => {
  assert.equal(quizScreen(row({ status: "failed", errorCode: CANCELLED }), NOW), "setup");
  assert.equal(quizScreen(row({ status: "failed", errorCode: "no_credit" }), NOW), "failed");
  assert.equal(quizScreen(row({ status: "failed", errorCode: null }), NOW), "failed");
});

test("ready and partial are finished: this view has nothing to say, History does", () => {
  assert.equal(quizScreen(row({ status: "ready" }), NOW), "finished");
  assert.equal(quizScreen(row({ status: "partial" }), NOW), "finished");
});

test("progress is a width, clamped, and zero when nothing is asked for", () => {
  assert.equal(progressPercent(4, 10), 40);
  assert.equal(progressPercent(0, 10), 0);
  assert.equal(progressPercent(10, 10), 100);
  assert.equal(progressPercent(12, 10), 100);
  assert.equal(progressPercent(-1, 10), 0);
  assert.equal(progressPercent(3, 0), 0);
});

test("the count line is the drawn sentence with the real numbers", () => {
  assert.equal(QUIZ_GENERATING_COPY.count(4, 10), "4 of 10 questions written");
  assert.equal(QUIZ_GENERATING_COPY.stalled, "This is taking longer than it should. You can wait, or cancel and start again.");
  assert.equal(QUIZ_GENERATING_COPY.heading, "Generating Your Quiz");
});

test("the failure copy is the frame's first two lines and the button, and never the scanned-pages hint", () => {
  assert.equal(QUIZ_FAILED_COPY.title, "Quiz didn't generate");
  assert.match(QUIZ_FAILED_COPY.body, /^Something failed on our side/);
  assert.equal(QUIZ_FAILED_COPY.retry, "Try again");
  assert.doesNotMatch(JSON.stringify(QUIZ_FAILED_COPY), /scanned/);
});

test("the History row states what exists and nothing about what does not", () => {
  const finished = { updatedAt: "2026-10-05T08:00:00Z", progressDone: 10, progressTotal: 10 };
  assert.equal(quizMeta(row({ ...finished, status: "ready" }), new Date(NOW)), "Made 4 hours ago · 10 questions");
  assert.equal(quizMeta(row({ ...finished, status: "partial", progressDone: 9 }), new Date(NOW)), "Made 4 hours ago · 9 of 10 questions");
  assert.equal(quizMeta(row({ ...finished, status: "ready", progressDone: 1, progressTotal: 1 }), new Date(NOW)), "Made 4 hours ago · 1 question");
  assert.equal(quizMeta(row(), new Date(NOW)), "Writing now");
  assert.equal(quizMeta(row({ status: "failed", errorCode: "no_credit" }), new Date(NOW)), "Stopped before finishing");
  assert.doesNotMatch(quizMeta(row({ ...finished, status: "ready" }), new Date(NOW)), /soon|coming|not yet/i);
});

test("which rows are listed, and which open the quiz view", () => {
  assert.equal(showsInHistory(null), false);
  assert.equal(showsInHistory(row({ status: "none" })), false);
  assert.equal(showsInHistory(row({ status: "failed", errorCode: CANCELLED })), false);
  assert.equal(showsInHistory(row({ status: "ready" })), true);
  // A finished quiz opens the quiz, to take it.
  assert.equal(opensQuizView(row({ status: "ready" })), true);
  assert.equal(opensQuizView(row({ status: "partial" })), true);
  assert.equal(opensQuizView(row({ status: "failed", errorCode: CANCELLED })), false);
  assert.equal(opensQuizView(null), false);
  assert.equal(opensQuizView(row()), true);
  assert.equal(opensQuizView(row({ status: "failed", errorCode: "no_credit" })), true);
});

test("a quiz taken shows its result on the History row, and drops it when it has not been taken", () => {
  const finished = row({ status: "ready", updatedAt: "2026-10-05T08:00:00Z", progressDone: 10, progressTotal: 10 });
  assert.equal(quizMeta(finished, new Date(NOW), { correct: 6, total: 10 }), "Made 4 hours ago · 10 questions · 6 of 10 correct");
  assert.equal(quizMeta(finished, new Date(NOW), null), "Made 4 hours ago · 10 questions");
  assert.equal(quizMeta(finished, new Date(NOW)), "Made 4 hours ago · 10 questions");
  assert.equal(quizMeta(row({ ...finished, status: "partial", progressDone: 9 }), new Date(NOW), { correct: 5, total: 9 }), "Made 4 hours ago · 9 of 10 questions · 5 of 9 correct");
  assert.doesNotMatch(quizMeta(finished, new Date(NOW), { correct: 6, total: 10 }), /%|accuracy/i);
});

test("a restored activity is a quiz the reader can use, not a failure screen", () => {
  const restored = row({ status: "ready", errorCode: RUN_FAILED });
  assert.equal(quizScreen(restored, NOW), "finished", "no failure screen over a quiz they can still use");
  assert.equal(isRestoredAfterFailure(restored), true);
  assert.equal(isRestoredAfterFailure(row({ status: "partial", errorCode: RUN_FAILED })), true);
  assert.equal(isRestoredAfterFailure(row({ status: "ready" })), false);
  assert.equal(isRestoredAfterFailure(row({ status: "partial", errorCode: "questions_not_written" })), false, "an ordinary partial quiz is not a failed replacement");
  assert.equal(isRestoredAfterFailure(row({ status: "failed", errorCode: RUN_FAILED })), false);
  assert.equal(isRestoredAfterFailure(null), false);
  assert.equal(QUIZ_REPLACE_FAILED_COPY.note, "That didn't work. Your previous quiz is still here.");
  assert.equal(QUIZ_REPLACE_FAILED_COPY.retry, "Try again");
});

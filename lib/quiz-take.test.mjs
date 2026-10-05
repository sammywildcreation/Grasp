import test from "node:test";
import assert from "node:assert/strict";
import {
  QUIZ_RESULT_COPY,
  parseQuestion, isCorrect, questionHeading, resumeIndex, currentStreak, showStreak,
  railStates, optionState, evidenceLines, quizResult, QUIZ_ATTEMPT_COPY,
} from "./quiz-take.ts";

const q = (n, over = {}) => ({
  id: `q${n}`, position: n, kind: "multiple_choice", stem: `Stem ${n}`,
  options: [{ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C" }, { id: "d", text: "D" }],
  correctOption: "b", explanation: "Because.", evidence: [{ text: "From the\n  document.", match: "whitespace" }], page: n, ...over,
});
const Q = [1, 2, 3, 4, 5].map((n) => q(n));
const ans = (...pairs) => pairs.map(([n, chosen]) => ({ questionId: `q${n}`, chosen }));

test("a stored row is read into a question, and a malformed one is dropped, never half-shown", () => {
  const row = { id: "x", position: 3, kind: "true_false", stem: "S", options: [{ id: "true", text: "True" }, { id: "false", text: "False" }], correct_option: "true", explanation: "E", evidence: [{ text: "ev", match: "exact" }], cite: { page: 7 } };
  const p = parseQuestion(row);
  assert.equal(p.kind, "true_false");
  assert.equal(p.page, 7);
  assert.equal(p.correctOption, "true");
  assert.equal(parseQuestion({ ...row, options: [{ id: "true", text: "True" }] }), null, "one option");
  assert.equal(parseQuestion({ ...row, correct_option: "maybe" }), null, "the right answer is not an option");
  assert.equal(parseQuestion({ ...row, stem: undefined }), null);
  assert.equal(parseQuestion({ ...row, cite: {} }).page, null);
});

test("grading compares the chosen option id with the stored right one", () => {
  assert.equal(isCorrect(Q[0], "b"), true);
  assert.equal(isCorrect(Q[0], "a"), false);
});

test("the heading is 'Question 1 of 7', not the frame's typo", () => {
  assert.equal(questionHeading(0, 7), "Question 1 of 7");
  assert.equal(questionHeading(6, 7), "Question 7 of 7");
});

test("a reload resumes at the first unanswered question, wherever the gap is", () => {
  assert.equal(resumeIndex(Q, []), 0);
  assert.equal(resumeIndex(Q, ans([1, "b"], [2, "a"])), 2);
  assert.equal(resumeIndex(Q, ans([1, "b"], [3, "b"])), 1, "a gap is the first unanswered, not the last answered + 1");
  assert.equal(resumeIndex(Q, ans([1, "b"], [2, "b"], [3, "b"], [4, "b"], [5, "b"])), 5);
});

test("the streak is the CURRENT run: a miss ends it", () => {
  assert.equal(currentStreak(Q, ans([1, "b"], [2, "b"], [3, "b"])), 3);
  assert.equal(currentStreak(Q, ans([1, "b"], [2, "b"], [3, "b"], [4, "a"])), 0, "the 3 on the old frame, then a miss");
  assert.equal(currentStreak(Q, ans([1, "b"], [2, "b"], [3, "a"], [4, "b"])), 1);
  assert.equal(currentStreak(Q, []), 0);
});

test("unanswered later questions do not break or extend the streak", () => {
  assert.equal(currentStreak(Q, ans([1, "b"], [2, "b"])), 2);
});

test("the streak badge is hidden below 2", () => {
  assert.equal(showStreak(0), false);
  assert.equal(showStreak(1), false);
  assert.equal(showStreak(2), true);
  assert.equal(showStreak(7), true);
});

test("the rail has a state for every question, and a wrong one is not a correct one", () => {
  assert.deepEqual(railStates(Q, ans([1, "b"], [2, "a"], [3, "b"]), 3), ["correct", "wrong", "correct", "current", "upcoming"]);
  assert.deepEqual(railStates(Q, [], 0), ["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
  assert.equal(railStates(Q, ans([1, "b"]), 5).includes("current"), false, "past the end nothing is current");
});

test("option states: idle before an answer; after one the chosen, the missed answer and the rest are told apart", () => {
  assert.equal(optionState("a", null, "b"), "idle");
  assert.equal(optionState("b", "b", "b"), "chosen-correct");
  assert.equal(optionState("a", "a", "b"), "chosen-wrong");
  assert.equal(optionState("b", "a", "b"), "missed-answer");
  assert.equal(optionState("c", "a", "b"), "inactive");
  assert.equal(optionState("c", "b", "b"), "inactive");
});

test("evidence shows every sentence, whitespace collapsed for display only", () => {
  const two = q(1, { evidence: [{ text: "First\nsentence.", match: "whitespace" }, { text: "  Second   one. ", match: "exact" }] });
  assert.deepEqual(evidenceLines(two), ["First sentence.", "Second one."]);
  assert.equal(two.evidence[0].text, "First\nsentence.", "the stored text is untouched");
});

test("results count only what was answered, and say so in whole percents of the quiz", () => {
  const r = quizResult(Q, ans([1, "b"], [2, "a"], [3, "b"], [4, "b"], [5, "b"]));
  assert.equal(r.total, 5);
  assert.equal(r.correct, 4);
  assert.equal(r.wrong, 1);
  assert.equal(r.correctPercent, 80);
  assert.equal(r.wrongPercent, 20);
  assert.equal(r.items.length, 5);
  assert.deepEqual(r.items[1], { index: 1, position: 2, stem: "Stem 2", kind: "multiple_choice", correct: false, chosenText: "A", correctText: "B" });
});

test("the bar's two figures add to 100 when every question was answered, however they round", () => {
  const eight = Array.from({ length: 8 }, (_, i) => q(i + 1));
  const r = quizResult(eight, eight.map((x, i) => ({ questionId: x.id, chosen: i === 0 ? "a" : "b" })));
  assert.equal(r.correctPercent, 88);
  assert.equal(r.wrongPercent, 12);
  assert.equal(r.correctPercent + r.wrongPercent, 100);
});

test("a question with no answer is neither right nor wrong in the score", () => {
  const r = quizResult(Q, ans([1, "b"], [2, "b"]));
  assert.equal(r.correct, 2);
  assert.equal(r.wrong, 0, "unanswered is not wrong");
  assert.equal(r.items.length, 2);
  assert.equal(r.correctPercent, 40, "of the quiz, not of the answered: 2 of 5");
});

test("an empty quiz scores zero without dividing by it", () => {
  const r = quizResult([], []);
  assert.deepEqual([r.total, r.correctPercent, r.wrongPercent], [0, 0, 0]);
});

test("the results are two tiles, count and score, with the legend in counts and no 'accuracy' anywhere", () => {
  assert.equal(QUIZ_RESULT_COPY.tileCount(3, 5), "3 of 5");
  assert.equal(QUIZ_RESULT_COPY.tileCountLabel, "correct");
  assert.equal(QUIZ_RESULT_COPY.tileScore(60), "60%");
  assert.equal(QUIZ_RESULT_COPY.tileScoreLabel, "score");
  assert.equal(QUIZ_RESULT_COPY.legendCorrect(3), "3 correct");
  assert.equal(QUIZ_RESULT_COPY.legendWrong(2), "2 wrong");
  assert.equal(QUIZ_RESULT_COPY.headline(6, 10), "6 of 10 correct", "History's row still says this");
  assert.doesNotMatch(JSON.stringify(QUIZ_RESULT_COPY), /accuracy/i);
  assert.doesNotMatch(QUIZ_RESULT_COPY.legendCorrect(3) + QUIZ_RESULT_COPY.legendWrong(2), /%/, "the legend is counts, not percentages");
  assert.equal(quizResult(Q, ans([1, "b"], [2, "b"], [3, "a"], [4, "b"], [5, "a"])).correctPercent, 60);
});

test("the open-attempt copy is Sam's, with the real number and the right plural", () => {
  assert.equal(QUIZ_ATTEMPT_COPY.title, "You have a quiz in progress");
  assert.equal(QUIZ_ATTEMPT_COPY.body(4), "You're 4 questions into this quiz. Starting a new one discards it.");
  assert.equal(QUIZ_ATTEMPT_COPY.body(1), "You're 1 question into this quiz. Starting a new one discards it.");
  assert.equal(QUIZ_ATTEMPT_COPY.continue, "Continue quiz");
  assert.equal(QUIZ_ATTEMPT_COPY.discard, "Discard and start new");
  assert.equal(QUIZ_ATTEMPT_COPY.saveFailed, "Couldn't save your results.");
});

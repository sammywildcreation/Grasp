import test from "node:test";
import assert from "node:assert/strict";
import {
  initialTake, choose, canAdvance, advance, isLast, withAttemptId, saveFailed, retrySave, saved,
  freshTake, isOpenAttempt, currentQuestion, answerFor,
} from "./quiz-take-state.ts";

const q = (n) => ({ id: `q${n}`, position: n, kind: "multiple_choice", stem: `S${n}`, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correctOption: "b", explanation: "", evidence: [], page: n });
const Q = [q(1), q(2), q(3)];

test("a fresh attempt starts at question 1 with nothing answered", () => {
  const s = freshTake();
  assert.deepEqual([s.index, s.answers.length, s.phase, s.attemptId], [0, 0, "taking", null]);
  assert.equal(isOpenAttempt(s), false);
});

test("a reload resumes at the first unanswered question, with the attempt id", () => {
  const s = initialTake(Q, { id: "att", answers: [{ questionId: "q1", chosen: "b" }, { questionId: "q2", chosen: "a" }] });
  assert.equal(s.index, 2);
  assert.equal(s.attemptId, "att");
  assert.equal(isOpenAttempt(s), true);
});

test("every answer in but never finished opens on the last question, where Next finishes it", () => {
  const all = Q.map((x) => ({ questionId: x.id, chosen: "b" }));
  const s = initialTake(Q, { id: "att", answers: all });
  assert.equal(s.index, 2);
  assert.equal(canAdvance(s, Q), true);
  assert.equal(advance(s, Q).phase, "saving");
});

test("choosing grades the question on screen, and the answer is final", () => {
  let s = freshTake();
  s = choose(s, Q, "a");
  assert.deepEqual(s.answers, [{ questionId: "q1", chosen: "a" }]);
  const again = choose(s, Q, "b");
  assert.equal(again, s, "a second tap on a revealed card changes nothing");
  assert.equal(answerFor(s, Q[0]), "a");
});

test("an option that does not exist is not an answer", () => {
  const s = freshTake();
  assert.equal(choose(s, Q, "zzz"), s);
});

test("Next is shut until the question on screen has an answer", () => {
  const s = freshTake();
  assert.equal(canAdvance(s, Q), false);
  assert.equal(advance(s, Q), s, "advance does nothing before an answer");
  assert.equal(canAdvance(choose(s, Q, "b"), Q), true);
});

test("Next moves on, and on the last question it finishes instead of advancing", () => {
  let s = choose(freshTake(), Q, "b");
  s = advance(s, Q);
  assert.equal(s.index, 1);
  s = advance(choose(s, Q, "a"), Q);
  assert.equal(s.index, 2);
  assert.equal(isLast(s, Q), true);
  s = advance(choose(s, Q, "b"), Q);
  assert.equal(s.phase, "saving");
  assert.equal(s.index, 2, "it does not run off the end");
});

test("nothing can be chosen or advanced while saving", () => {
  const all = Q.map((x) => ({ questionId: x.id, chosen: "b" }));
  const s = advance(initialTake(Q, { id: "att", answers: all }), Q);
  assert.equal(s.phase, "saving");
  assert.equal(choose(s, Q, "a"), s);
  assert.equal(canAdvance(s, Q), false);
});

test("an unanswered question cannot be answered while saving or on the results", () => {
  for (const phase of ["saving", "save-failed", "results"]) {
    const s = { attemptId: "att", answers: [], index: 0, phase };
    assert.equal(choose(s, Q, "b"), s, phase);
  }
});

test("results are shown only after the server says the attempt is saved", () => {
  const all = Q.map((x) => ({ questionId: x.id, chosen: "b" }));
  let s = advance(initialTake(Q, { id: "att", answers: all }), Q);
  assert.equal(s.phase, "saving");
  s = saveFailed(s);
  assert.equal(s.phase, "save-failed", "a failed finish is not results");
  assert.equal(isOpenAttempt(s), true, "the attempt is still open, and still blocks a new quiz");
  s = retrySave(s);
  assert.equal(s.phase, "saving");
  s = saved(s);
  assert.equal(s.phase, "results");
  assert.equal(isOpenAttempt(s), false);
});

test("a late save result for an attempt that is not saving does nothing", () => {
  const s = freshTake();
  assert.equal(saved(s), s);
  assert.equal(saveFailed(s), s);
  assert.equal(retrySave(s), s);
});

test("the attempt id is kept once recorded", () => {
  const s = withAttemptId(freshTake(), "att");
  assert.equal(s.attemptId, "att");
  assert.equal(withAttemptId(s, "att"), s);
  assert.equal(currentQuestion(s, Q).id, "q1");
});

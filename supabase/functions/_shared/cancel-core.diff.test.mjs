/**
 * Differential test for the cancel/failure planner (see run-core.diff.test.mjs): the merged planner,
 * through each tool's thin shim, against the frozen pre-merge copies (`pre-merge/*-cancel.ts`), over
 * every combination of the facts that decide anything. The plans must be identical, field for field.
 * Stays after the merge landed.
 */
import assert from "node:assert/strict";
import * as quizNew from "./quiz-cancel-via-core.ts";
import * as quizOld from "./pre-merge/quiz-cancel.ts";
import * as cardNew from "./flashcard-cancel-via-core.ts";
import * as cardOld from "./pre-merge/flashcard-cancel.ts";

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { console.log("  FAIL", name, "\n        ", e.message.slice(0, 600)); fail++; }
}

const STATUSES = ["processing", "pending", "ready", "partial", "failed", "none"];
const LIVE = [null, "A", "B"];
const RUNS = [[], ["A"], ["B"], ["A", "B"], ["A", "B", "C"], ["C"]];
const COUNTS = [null, 0, 4, 10];
const SLOTS = [null, 10];

for (const [name, n, o, vocab] of [
  ["quiz", quizNew, quizOld, { runIds: "quizRunIds", count: "liveQuestionCount", del: "deleteQuizRunIds", delOne: "deleteQuizRunId", own: "quizRunId" }],
  ["flashcards", cardNew, cardOld, { runIds: "setRunIds", count: "liveCardCount", del: "deleteSetRunIds", delOne: "deleteSetRunId", own: "setRunId" }],
]) {
  t(`${name}: the constants are the same`, () => {
    assert.equal(n.CANCELLED_CODE, o.CANCELLED_CODE);
    assert.equal(n.RUN_FAILED_CODE, o.RUN_FAILED_CODE);
    for (const s of STATUSES) assert.equal(n.isCancellable(s), o.isCancellable(s), s);
  });
  let plans = 0;
  for (const status of STATUSES) for (const liveRunId of LIVE) for (const runs of RUNS) for (const count of COUNTS) for (const slotCount of SLOTS) {
    const facts = { status, liveRunId, [vocab.runIds]: runs, [vocab.count]: count, liveSlotCount: slotCount };
    t(`${name}: cancel ${JSON.stringify(facts)}`, () => {
      assert.deepEqual(n.planCancel(facts), o.planCancel(facts));
      assert.deepEqual(n.restoreFromLive(facts), o.restoreFromLive(facts));
    });
    plans++;
    for (const own of ["A", "B", "C"]) {
      const ff = { liveRunId, [vocab.count]: count, liveSlotCount: slotCount, [vocab.own]: own, errorMessage: "x".repeat(700) };
      t(`${name}: failure ${JSON.stringify({ ...ff, errorMessage: "…" })}`, () => assert.deepEqual(n.planFailure(ff), o.planFailure(ff)));
    }
  }
  t(`${name}: enough cases were covered`, () => assert.equal(plans, 6 * 3 * 6 * 4 * 2));
}

t("flashcards: planSwap is carried over unchanged (it is the flashcards' own, never merged)", () => {
  for (const liveRunId of [null, "A", "B"]) for (const setRunId of ["A", "B"]) {
    assert.deepEqual(cardNew.planSwap({ liveRunId, setRunId }), cardOld.planSwap({ liveRunId, setRunId }));
  }
  assert.equal(quizNew.planSwap, undefined, "the quiz has no swap plan: a quiz attempt is deleted by its run's cascade");
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

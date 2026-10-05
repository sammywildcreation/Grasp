import test from "node:test";
import assert from "node:assert/strict";
import { planCancel, isCancellable, CANCELLED_CODE } from "./quiz-cancel.ts";

const base = { status: "processing", liveRunId: null, quizRunIds: ["q1"], liveQuestionCount: null, liveSlotCount: null };

test("only a run that is going can be cancelled", () => {
  for (const s of ["ready", "partial", "failed"]) assert.deepEqual(planCancel({ ...base, status: s }), { kind: "not_running" }, s);
  for (const s of ["processing", "pending"]) assert.equal(planCancel({ ...base, status: s }).kind, "cancel", s);
  assert.equal(isCancellable("processing"), true);
  assert.equal(isCancellable("ready"), false);
});

test("a first quiz that is cancelled leaves nothing: its row goes and the status says why", () => {
  const p = planCancel(base);
  assert.deepEqual(p.deleteQuizRunIds, ["q1"]);
  assert.equal(p.activity.status, "failed");
  assert.equal(p.activity.error_code, CANCELLED_CODE);
  assert.equal(p.activity.phase, null);
  assert.equal(p.activity.phase_pages, null);
  assert.equal(p.activity.progress_done, 0);
  assert.equal(p.activity.progress_total, 0);
});

test("a cancelled replacement deletes only the new run and restores the old quiz's status", () => {
  const p = planCancel({ ...base, liveRunId: "old", quizRunIds: ["old", "new"], liveQuestionCount: 10, liveSlotCount: 10 });
  assert.deepEqual(p.deleteQuizRunIds, ["new"]);
  assert.equal(p.activity.status, "ready");
  assert.equal(p.activity.error_code, null);
  assert.equal(p.activity.progress_done, 10);
  assert.equal(p.activity.progress_total, 10);
});

test("a cancelled replacement over a partial quiz restores partial, not ready and not failed", () => {
  const p = planCancel({ ...base, liveRunId: "old", quizRunIds: ["old", "new"], liveQuestionCount: 9, liveSlotCount: 10 });
  assert.equal(p.activity.status, "partial");
  assert.equal(p.activity.progress_done, 9);
  assert.equal(p.activity.progress_total, 10);
});

test("a cancelled resume leaves the live quiz alone: it shares the run", () => {
  const p = planCancel({ ...base, liveRunId: "old", quizRunIds: ["old"], liveQuestionCount: 7, liveSlotCount: 10 });
  assert.deepEqual(p.deleteQuizRunIds, []);
  assert.equal(p.activity.status, "partial");
});

test("the live quiz is never in the delete list", () => {
  for (const ids of [["old"], ["old", "new"], ["new", "old", "newer"]]) {
    const p = planCancel({ ...base, liveRunId: "old", quizRunIds: ids, liveQuestionCount: 5, liveSlotCount: 5 });
    assert.ok(!p.deleteQuizRunIds.includes("old"), JSON.stringify(ids));
  }
});

test("a live run id with no quiz behind it is treated as nothing to restore", () => {
  const p = planCancel({ ...base, liveRunId: "ghost", quizRunIds: ["new"], liveQuestionCount: null, liveSlotCount: null });
  assert.equal(p.activity.status, "failed");
  assert.deepEqual(p.deleteQuizRunIds, ["new"]);
});

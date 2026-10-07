import test from "node:test";
import assert from "node:assert/strict";
import { planCancel, planFailure, planSwap, restoreFromLive, isCancellable, CANCELLED_CODE, RUN_FAILED_CODE } from "./flashcard-cancel.ts";

const base = { status: "processing", liveRunId: null, setRunIds: ["q1"], liveCardCount: null, liveSlotCount: null };

test("only a run that is going can be cancelled", () => {
  for (const s of ["ready", "partial", "failed"]) assert.deepEqual(planCancel({ ...base, status: s }), { kind: "not_running" }, s);
  for (const s of ["processing", "pending"]) assert.equal(planCancel({ ...base, status: s }).kind, "cancel", s);
  assert.equal(isCancellable("processing"), true);
  assert.equal(isCancellable("ready"), false);
});

test("a first set that is cancelled leaves nothing: its row goes and the status says why", () => {
  const p = planCancel(base);
  assert.deepEqual(p.deleteSetRunIds, ["q1"]);
  assert.equal(p.activity.status, "failed");
  assert.equal(p.activity.error_code, CANCELLED_CODE);
  assert.equal(p.activity.phase, null);
  assert.equal(p.activity.phase_pages, null);
  assert.equal(p.activity.progress_done, 0);
  assert.equal(p.activity.progress_total, 0);
});

test("a cancelled replacement deletes only the new run and restores the old set's status", () => {
  const p = planCancel({ ...base, liveRunId: "old", setRunIds: ["old", "new"], liveCardCount: 10, liveSlotCount: 10 });
  assert.deepEqual(p.deleteSetRunIds, ["new"]);
  assert.equal(p.activity.status, "ready");
  assert.equal(p.activity.error_code, null);
  assert.equal(p.activity.progress_done, 10);
  assert.equal(p.activity.progress_total, 10);
});

test("a cancelled replacement over a partial set restores partial, not ready and not failed", () => {
  const p = planCancel({ ...base, liveRunId: "old", setRunIds: ["old", "new"], liveCardCount: 9, liveSlotCount: 10 });
  assert.equal(p.activity.status, "partial");
  assert.equal(p.activity.progress_done, 9);
  assert.equal(p.activity.progress_total, 10);
});

test("a cancelled resume leaves the live set alone: it shares the run", () => {
  const p = planCancel({ ...base, liveRunId: "old", setRunIds: ["old"], liveCardCount: 7, liveSlotCount: 10 });
  assert.deepEqual(p.deleteSetRunIds, []);
  assert.equal(p.activity.status, "partial");
});

test("the live set is never in the delete list", () => {
  for (const ids of [["old"], ["old", "new"], ["new", "old", "newer"]]) {
    const p = planCancel({ ...base, liveRunId: "old", setRunIds: ids, liveCardCount: 5, liveSlotCount: 5 });
    assert.ok(!p.deleteSetRunIds.includes("old"), JSON.stringify(ids));
  }
});

test("a live run id with no set behind it is treated as nothing to restore", () => {
  const p = planCancel({ ...base, liveRunId: "ghost", setRunIds: ["new"], liveCardCount: null, liveSlotCount: null });
  assert.equal(p.activity.status, "failed");
  assert.deepEqual(p.deleteSetRunIds, ["new"]);
});

const F = { liveRunId: "old", liveCardCount: 10, liveSlotCount: 10, setRunId: "new", errorMessage: "model not found" };

test("a failed replacement over a readable set RESTORES the activity, it does not fail it", () => {
  const p = planFailure(F);
  assert.equal(p.kind, "restore");
  assert.equal(p.activity.status, "ready");
  assert.equal(p.activity.error_code, RUN_FAILED_CODE);
  assert.equal(p.activity.error_message, "model not found");
  assert.deepEqual([p.activity.progress_done, p.activity.progress_total], [10, 10]);
  assert.equal(p.deleteSetRunId, "new", "the failed run's own set row goes");
});

test("a failed replacement over a PARTIAL set restores partial", () => {
  const p = planFailure({ ...F, liveCardCount: 9 });
  assert.equal(p.activity.status, "partial");
  assert.deepEqual([p.activity.progress_done, p.activity.progress_total], [9, 10]);
});

test("a failed resume leaves the live set alone: it IS the run, so nothing is deleted", () => {
  const p = planFailure({ ...F, setRunId: "old", liveCardCount: 7 });
  assert.equal(p.kind, "restore");
  assert.equal(p.deleteSetRunId, null);
  assert.equal(p.activity.status, "partial");
});

test("a failure with nothing readable behind it is a plain failure", () => {
  assert.deepEqual(planFailure({ ...F, liveRunId: null, liveCardCount: null, liveSlotCount: null }), { kind: "failed" });
  assert.deepEqual(planFailure({ ...F, liveCardCount: null, liveSlotCount: null }), { kind: "failed" }, "a pointer with no set behind it");
});

test("the live set is never the one a failure deletes", () => {
  for (const setRunId of ["new", "old"]) {
    const p = planFailure({ ...F, setRunId });
    assert.notEqual(p.deleteSetRunId, "old", setRunId);
  }
});

test("the stored reason is cut to 500 characters", () => {
  assert.equal(planFailure({ ...F, errorMessage: "x".repeat(900) }).activity.error_message.length, 500);
});

test("cancel and failure restore the same way: one definition", () => {
  const r = restoreFromLive({ liveRunId: "old", liveCardCount: 8, liveSlotCount: 10 });
  assert.deepEqual(r, { status: "partial", progress_done: 8, progress_total: 10 });
  assert.equal(planCancel({ ...base, liveRunId: "old", setRunIds: ["old", "new"], liveCardCount: 8, liveSlotCount: 10 }).activity.status, r.status);
  assert.equal(restoreFromLive({ liveRunId: null, liveCardCount: 8, liveSlotCount: 10 }), null);
});

test("a replacement deletes the reader's sessions; a first set and a resume do not", () => {
  assert.deepEqual(planSwap({ liveRunId: "old", setRunId: "new" }), { deleteSessions: true, pruneOthers: true });
  assert.equal(planSwap({ liveRunId: null, setRunId: "new" }).deleteSessions, false, "nothing to delete on a first set");
  assert.equal(planSwap({ liveRunId: "same", setRunId: "same" }).deleteSessions, false, "a resume fills the same set and must not wipe review progress");
});

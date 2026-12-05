import test from "node:test";
import assert from "node:assert/strict";
import { BATCH_BUDGET_MS, BATCH_MAX_PAGES, batchShouldStop, claimFilter, plainTextOf, planStart } from "./extract-job.ts";
import { RUNNING_WINDOW_MS } from "./claim.ts";

test("a batch always reads at least one page, then stops at the time budget or the page cap", () => {
  assert.equal(batchShouldStop(10_000, 0), false, "a slow worker still moves");
  assert.equal(batchShouldStop(BATCH_BUDGET_MS - 1, 5), false);
  assert.equal(batchShouldStop(BATCH_BUDGET_MS, 5), true, "at the budget");
  assert.equal(batchShouldStop(0, BATCH_MAX_PAGES - 1), false);
  assert.equal(batchShouldStop(0, BATCH_MAX_PAGES), true, "at the cap");
  assert.equal(batchShouldStop(300, 3, 300, 100), true, "the budget is a parameter");
  assert.equal(batchShouldStop(0, 3, 300, 3), true, "so is the cap");
});

test("the defaults: one second of the worker's two, and a hundred pages", () => {
  assert.equal(BATCH_BUDGET_MS, 1000);
  assert.equal(BATCH_MAX_PAGES, 100);
});

test("plain text is the items' strings with a newline after each line end, exactly as extractText writes it", () => {
  assert.equal(plainTextOf([{ str: "Hello ", hasEOL: false }, { str: "world", hasEOL: true }, { str: "Next", hasEOL: false }]), "Hello world\nNext");
  assert.equal(plainTextOf([]), "");
});

const NOW = Date.parse("2026-12-05T12:00:00Z");
const ago = (ms) => new Date(NOW - ms).toISOString();

test("a run touched inside the window is alive: refused", () => {
  assert.deepEqual(planStart({ status: "processing", updated_at: ago(RUNNING_WINDOW_MS - 1000), extract_run_id: "r", extract_cursor: 5 }, NOW), { action: "refuse" });
});

test("a run silent past the window with a run id and a cursor died mid-extraction: resume from the cursor", () => {
  assert.deepEqual(planStart({ status: "processing", updated_at: ago(RUNNING_WINDOW_MS + 1000), extract_run_id: "r", extract_cursor: 5 }, NOW), { action: "claim", startAt: 5, resume: true });
  assert.deepEqual(planStart({ status: "processing", updated_at: ago(RUNNING_WINDOW_MS), extract_run_id: "r", extract_cursor: 1 }, NOW), { action: "claim", startAt: 1, resume: true }, "exactly at the window is dead");
});

test("everything else starts again from page 1: a new upload, a failure, a run from before this existed, a cursor that is not a page", () => {
  const fresh = { action: "claim", startAt: 1, resume: false };
  assert.deepEqual(planStart({ status: "pending", updated_at: ago(1000), extract_run_id: null, extract_cursor: null }, NOW), fresh);
  assert.deepEqual(planStart({ status: "failed", updated_at: ago(1000), extract_run_id: null, extract_cursor: null }, NOW), fresh);
  assert.deepEqual(planStart({ status: "ready", updated_at: ago(1000), extract_run_id: null, extract_cursor: null }, NOW), fresh);
  assert.deepEqual(planStart({ status: "processing", updated_at: ago(RUNNING_WINDOW_MS * 2), extract_run_id: null, extract_cursor: null }, NOW), fresh);
  assert.deepEqual(planStart({ status: "processing", updated_at: ago(RUNNING_WINDOW_MS * 2), extract_run_id: "r", extract_cursor: 0 }, NOW), fresh);
  assert.deepEqual(planStart({ status: "processing", updated_at: ago(RUNNING_WINDOW_MS * 2), extract_run_id: "r", extract_cursor: null }, NOW), fresh);
});

test("a processing row with no readable timestamp is not called alive", () => {
  assert.equal(planStart({ status: "processing", updated_at: null, extract_run_id: "r", extract_cursor: 3 }, NOW).action, "claim");
});

test("the claim filter is the generators' shape: not a processing row touched since the cutoff", () => {
  assert.equal(claimFilter("2026-12-05T11:56:00.000Z"), "status.neq.processing,updated_at.lt.2026-12-05T11:56:00.000Z");
});

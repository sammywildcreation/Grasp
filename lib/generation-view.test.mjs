import test from "node:test";
import assert from "node:assert/strict";
import { CANCELLED, RUN_FAILED } from "./generation-view.ts";
import { CANCELLED_CODE as QUIZ_CANCELLED, RUN_FAILED_CODE as QUIZ_RUN_FAILED } from "../supabase/functions/_shared/quiz-cancel.ts";
import { CANCELLED_CODE as FC_CANCELLED, RUN_FAILED_CODE as FC_RUN_FAILED } from "../supabase/functions/_shared/flashcard-cancel.ts";

// The two codes the screen reads are written by the Edge Functions. A test that
// only imports the screen's own constant cannot see them drift apart (found by
// mutation, 6 Oct 2026: changing either value stayed green in the quiz suite).
test("the screen's cancelled and run-failed codes are the ones both functions write", () => {
  assert.equal(CANCELLED, QUIZ_CANCELLED);
  assert.equal(CANCELLED, FC_CANCELLED);
  assert.equal(RUN_FAILED, QUIZ_RUN_FAILED);
  assert.equal(RUN_FAILED, FC_RUN_FAILED);
});

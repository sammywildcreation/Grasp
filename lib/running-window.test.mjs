import { test } from "node:test";
import assert from "node:assert/strict";
import { STALLED_AFTER_MS } from "./stall.ts";
import { RUNNING_WINDOW_MS } from "../supabase/functions/_shared/claim.ts";

// One number in three places; see CLAUDE.md. The summary keeps its own literal
// (lib/stall.test.mjs reads it) and the quiz uses the shared one, so both are
// held to the UI's threshold here.
test("the shared running window is the UI's stall threshold", () => {
  assert.equal(RUNNING_WINDOW_MS, STALLED_AFTER_MS);
});

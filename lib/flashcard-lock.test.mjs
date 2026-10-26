import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUIZ_LOCKED_STATUSES } from "./quiz-lock.ts";

// A source test cannot prove behaviour (the PGlite run does), but it can fail when the
// statuses or the "nothing expires" rule drift, or when the flashcards' run-side lock
// comes back. Two migrations are in force: the first made both locks, the second
// (7 Oct 2026) dropped the flashcards' run-side one and kept the rest.
const read = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), "utf8");
const first = read("20261006100000_flashcard_generation.sql");
const review = read("20261008100000_flashcard_review_state.sql");
const fn = readFileSync(new URL("../supabase/functions/generate-flashcards/index.ts", import.meta.url), "utf8");

test("a session is still refused while a run is going, on the statuses the UI uses", () => {
  const lists = [...first.matchAll(/status in \(([^)]*)\)/g)].map((m) =>
    [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort(),
  );
  assert.ok(lists.length >= 1);
  for (const l of lists) assert.deepEqual(l, [...QUIZ_LOCKED_STATUSES].sort());
  assert.match(first, /flashcards_locked: flashcards cannot be studied/);
  assert.match(first, /perform 1 from activities a where a\.id = new\.activity_id for share/);
});

test("the run-side function in force is the review migration's, and it has no flashcards branch", () => {
  const body = review.slice(review.indexOf("create or replace function refuse_run_while_attempt_in_progress"));
  assert.match(body, /new\.kind = 'quiz'/);
  assert.match(body, /t\.finished_at is null/);
  assert.doesNotMatch(body, /flashcard/, "the flashcards' run lock has crept back");
  assert.doesNotMatch(body, /interval\s*'/, "an expiry has crept into the lock");
  assert.match(body, /old\.status not in \('processing', 'pending'\)/);
});

test("the refusal names what it refused", () => {
  assert.match(first, /quiz_locked: a quiz cannot be taken/);
});

test("a replacement deletes the reader's sessions explicitly, after the swap and before the prune", () => {
  const swap = fn.indexOf("planSwap({");
  const del = fn.indexOf('.from("flashcard_sessions")', swap);
  const prune = fn.indexOf('.neq("run_id", setRunId)', swap);
  assert.ok(swap > 0 && del > swap && prune > del, "the explicit session delete is missing or out of order");
  assert.match(fn.slice(swap, del), /swap\.deleteSessions/);
  assert.match(fn.slice(del, del + 120), /\.delete\(\)\s*\.eq\("activity_id", activityId\)/, "it must be a delete, scoped to the activity");
});

test("the function no longer reads or refuses on an open session", () => {
  assert.doesNotMatch(fn, /session_in_progress|classifyClaimError/);
  assert.doesNotMatch(fn, /\.is\("finished_at", null\)/);
});

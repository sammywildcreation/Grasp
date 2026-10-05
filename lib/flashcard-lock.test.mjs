import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUIZ_LOCKED_STATUSES } from "./quiz-lock.ts";

// The function that is IN FORCE for the run-side lock is the one in the
// flashcard migration, not the one in 20261003200000 (which lib/quiz-lock.test.mjs
// reads). A source test cannot prove behaviour (the PGlite run does), but it can
// fail when the statuses or the "nothing expires" rule drift.
const sql = readFileSync(
  new URL("../supabase/migrations/20261006100000_flashcard_generation.sql", import.meta.url),
  "utf8",
);

test("the lock statuses in force agree with the UI's, in both directions of the lock", () => {
  const lists = [...sql.matchAll(/status in \(([^)]*)\)/g)].map((m) =>
    [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort(),
  );
  assert.ok(lists.length >= 2, "expected the status list in both lock functions");
  for (const l of lists) assert.deepEqual(l, [...QUIZ_LOCKED_STATUSES].sort());
});

test("nothing expires, and both kinds are checked against an unfinished attempt", () => {
  assert.doesNotMatch(sql, /interval\s*'/, "an expiry has crept into the lock");
  assert.match(sql, /t\.finished_at is null/);
  assert.match(sql, /s\.finished_at is null/);
  assert.match(sql, /perform 1 from activities a where a\.id = new\.activity_id for share/);
});

test("the refusal names what it refused", () => {
  assert.match(sql, /flashcards_locked: flashcards cannot be studied/);
  assert.match(sql, /quiz_locked: a quiz cannot be taken/);
  assert.match(sql, /flashcards_session_in_progress/);
});

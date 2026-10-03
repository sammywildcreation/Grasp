import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hasAttemptInProgress, isQuizLocked, QUIZ_LOCKED_STATUSES } from "./quiz-lock.ts";

test("a quiz is locked while it is being written, and only then", () => {
  for (const s of ["processing", "pending"]) assert.equal(isQuizLocked(s), true, s);
  for (const s of ["ready", "partial", "failed", "none", "", null, undefined]) {
    assert.equal(isQuizLocked(s), false, String(s));
  }
});

test("it does not unlock because a run has gone quiet: a dead run stays locked until it is retried", () => {
  // No `updatedAt` parameter exists to be stale. A time window here would lift
  // the lock on exactly the out-of-order questions it hides.
  assert.equal(isQuizLocked.length, 1);
});

test("the statuses the UI locks on are the statuses the database refuses on", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261003180000_quiz_attempt_lock.sql", import.meta.url),
    "utf8",
  );
  const m = sql.match(/a\.status in \(([^)]*)\)/);
  assert.ok(m, "the trigger's status list was not found");
  const inSql = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
  assert.deepEqual(inSql, [...QUIZ_LOCKED_STATUSES].sort());
});

test("the trigger is on insert into quiz_attempts and refuses with a distinguishable code", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261003180000_quiz_attempt_lock.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /before insert on quiz_attempts/);
  assert.match(sql, /errcode = '55000'/);
  assert.doesNotMatch(sql, /interval/, "a time window has crept into the lock");
});

test("an attempt is in progress until it is finished, and nothing expires it", () => {
  assert.equal(hasAttemptInProgress([{ finished_at: null }]), true);
  assert.equal(hasAttemptInProgress([{ finished_at: "2026-10-03T12:00:00Z" }]), false);
  assert.equal(hasAttemptInProgress([{ finished_at: "2026-10-03T12:00:00Z" }, { finished_at: null }]), true);
  assert.equal(hasAttemptInProgress([]), false);
  assert.equal(hasAttemptInProgress(null), false);
  // No `startedAt` is read, so an attempt abandoned for a year still counts.
  assert.equal(hasAttemptInProgress.length, 1);
});

test("the other direction: the database refuses a run while an attempt is unfinished, and the statuses agree", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261003200000_quiz_attempt_lock_symmetric.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /t\.finished_at is null/, "the trigger no longer means 'not finished'");
  assert.match(sql, /before update of status on activities/);
  assert.match(sql, /quiz_attempt_in_progress/);
  assert.doesNotMatch(sql, /interval/, "an expiry has crept into the lock");
  const m = sql.match(/new\.status in \(([^)]*)\)/);
  assert.ok(m, "the run-start trigger's status list was not found");
  const inSql = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
  assert.deepEqual(inSql, [...QUIZ_LOCKED_STATUSES].sort());
});

test("an attempt takes a share lock on the activity, so a run start and an attempt start serialise", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261003200000_quiz_attempt_lock_symmetric.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /perform 1 from activities a where a\.id = new\.activity_id for share/);
});

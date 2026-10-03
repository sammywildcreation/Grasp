import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isQuizLocked, QUIZ_LOCKED_STATUSES } from "./quiz-lock.ts";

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

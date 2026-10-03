import assert from "node:assert/strict";
import { classifyClaimError, decideStart, parseScope } from "./quiz-request.ts";

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  ", name); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message); fail++; }
}

const W = 4 * 60_000, NOW = 1_800_000_000_000;
const ago = (ms) => new Date(NOW - ms).toISOString();
const GOOD = { title: "Impact", count: 10, questionType: "mixed", difficulty: "medium" };
const decide = (over = {}) =>
  decideStart({ body: GOOD, scope: { kind: "document" }, capacity: 40, prior: null, liveTitle: null, attempt: null, windowMs: W, now: NOW, ...over });
const refusal = (d) => (d.kind === "refuse" ? [d.status, d.body.error] : [d.kind]);
const liveQuiz = (over = {}) => ({ id: "A", status: "ready", updated_at: ago(60 * 60_000), live_run_id: "R", ...over });

console.log("the order of the answers");
t("a fresh request with a valid body goes", () => {
  const d = decide();
  assert.equal(d.kind, "new");
  assert.deepEqual(
    { ...d.cfg, scope: undefined },
    { title: "Impact", question_type: "mixed", difficulty: "medium", requested_count: 10, scope: undefined, slot_count: 10 },
  );
});
t("a quiz that is being written is answered already_running, even when replace was not sent", () => {
  const d = decide({ prior: liveQuiz({ status: "processing", updated_at: ago(10_000) }) });
  assert.deepEqual(refusal(d), [409, "already_running"]);
  assert.equal(d.body.activityId, "A");
});
t("already_running beats would_replace, an invalid body and exceeds_capacity", () => {
  const running = liveQuiz({ status: "processing", updated_at: ago(10_000) });
  assert.deepEqual(refusal(decide({ prior: running, body: {} })), [409, "already_running"]);
  assert.deepEqual(refusal(decide({ prior: running, body: { ...GOOD, count: 20 }, capacity: 6 })), [409, "already_running"]);
});
t("a run that went quiet past the window is not running, so the request proceeds to the next check", () => {
  const dead = liveQuiz({ status: "processing", updated_at: ago(W + 1000) });
  assert.deepEqual(refusal(decide({ prior: dead })), [409, "would_replace"]);
});
t("an invalid body is a 400 before capacity or replacement is considered", () => {
  assert.deepEqual(refusal(decide({ body: { ...GOOD, title: "  " } })), [400, "Missing title"]);
  assert.deepEqual(refusal(decide({ body: { ...GOOD, count: 7 } }))[0], 400);
  assert.deepEqual(refusal(decide({ body: { ...GOOD, questionType: "essay" } })), [400, "questionType is not valid"]);
  assert.deepEqual(refusal(decide({ body: { ...GOOD, difficulty: "brutal" } })), [400, "difficulty is not valid"]);
  assert.deepEqual(refusal(decide({ body: { ...GOOD, count: 7 }, prior: liveQuiz() }))[0], 400);
});
t("every count the form offers is accepted", () => {
  for (const count of [5, 10, 15, 20]) assert.equal(decide({ body: { ...GOOD, count } }).kind, "new");
});

console.log("an attempt in progress");
const OPEN = { id: "att-1" };
t("a run is refused while an attempt is in progress, naming the attempt so the reader can finish or discard it", () => {
  const d = decide({ prior: liveQuiz(), attempt: OPEN, body: { ...GOOD, replace: true } });
  assert.deepEqual(refusal(d), [409, "attempt_in_progress"]);
  assert.equal(d.body.attemptId, "att-1");
});
t("so is a resume, which would renumber the quiz under the reader", () => {
  assert.deepEqual(refusal(decide({ prior: liveQuiz({ status: "partial" }), attempt: OPEN, body: { resume: true } })), [409, "attempt_in_progress"]);
});
t("it is said before the body is validated: it is a fact about the quiz, not the request", () => {
  assert.deepEqual(refusal(decide({ prior: liveQuiz(), attempt: OPEN, body: {} })), [409, "attempt_in_progress"]);
  assert.deepEqual(refusal(decide({ prior: liveQuiz(), attempt: OPEN, body: { ...GOOD, count: 20 }, capacity: 6 })), [409, "attempt_in_progress"]);
});
t("already_running still beats it", () => {
  const running = liveQuiz({ status: "processing", updated_at: ago(5000) });
  assert.deepEqual(refusal(decide({ prior: running, attempt: OPEN })), [409, "already_running"]);
});
t("with no attempt in progress everything proceeds as before", () => {
  assert.equal(decide({ prior: liveQuiz(), attempt: null, body: { ...GOOD, replace: true } }).kind, "new");
});
t("a database refusal that arrives after the check is the same answer, not a 500", () => {
  assert.deepEqual(classifyClaimError("quiz_attempt_in_progress: a quiz cannot be rewritten while an attempt at it is in progress"), { status: 409, body: { error: "attempt_in_progress" } });
  assert.equal(classifyClaimError("connection reset"), null);
  assert.equal(classifyClaimError(""), null);
});

console.log("capacity is decided before anything is spent");
t("asking for more than the text supports is a 422 carrying the number it can support", () => {
  const d = decide({ body: { ...GOOD, count: 20 }, capacity: 6 });
  assert.deepEqual(refusal(d), [422, "exceeds_capacity"]);
  assert.deepEqual([d.body.capacity, d.body.requested], [6, 20]);
});
t("exceeding capacity is said before a replace prompt, so the number is fixed first", () => {
  assert.deepEqual(refusal(decide({ body: { ...GOOD, count: 20 }, capacity: 6, prior: liveQuiz() })), [422, "exceeds_capacity"]);
});
t("exactly the capacity is fine, and slot_count is what is asked", () => {
  const d = decide({ body: { ...GOOD, count: 10 }, capacity: 10 });
  assert.equal(d.kind, "new");
  assert.equal(d.cfg.slot_count, 10);
});

console.log("replacing");
t("a quiz exists and replace was not sent: 409 would_replace, naming the quiz and its state", () => {
  const d = decide({ prior: liveQuiz({ status: "partial" }), liveTitle: "Impact basics" });
  assert.deepEqual(refusal(d), [409, "would_replace"]);
  assert.deepEqual([d.body.title, d.body.status], ["Impact basics", "partial"]);
});
t("replace: true goes ahead", () => {
  assert.equal(decide({ prior: liveQuiz(), body: { ...GOOD, replace: true } }).kind, "new");
});
t("replace must be exactly true, not truthy", () => {
  for (const replace of ["true", 1, "yes"]) {
    assert.deepEqual(refusal(decide({ prior: liveQuiz(), body: { ...GOOD, replace } })), [409, "would_replace"]);
  }
});
t("a failed attempt that left an older quiz alive still needs replace", () => {
  assert.deepEqual(refusal(decide({ prior: liveQuiz({ status: "failed" }) })), [409, "would_replace"]);
});
t("no live quiz, even with an activity row, needs no replace", () => {
  assert.equal(decide({ prior: liveQuiz({ status: "failed", live_run_id: null }) }).kind, "new");
});

console.log("resuming");
t("a partial quiz can be resumed", () => assert.deepEqual(decide({ prior: liveQuiz({ status: "partial" }), body: { resume: true } }), { kind: "resume" }));
t("only a partial quiz can", () => {
  for (const status of ["ready", "failed"]) {
    assert.deepEqual(refusal(decide({ prior: liveQuiz({ status }), body: { resume: true } })), [409, "nothing_to_resume"]);
  }
  assert.deepEqual(refusal(decide({ prior: null, body: { resume: true } })), [409, "nothing_to_resume"]);
  assert.deepEqual(refusal(decide({ prior: liveQuiz({ status: "partial", live_run_id: null }), body: { resume: true } })), [409, "nothing_to_resume"]);
});
t("resuming a quiz that is being written is already_running", () => {
  const d = decide({ prior: liveQuiz({ status: "processing", updated_at: ago(5000) }), body: { resume: true } });
  assert.deepEqual(refusal(d), [409, "already_running"]);
});
t("a resume needs no title, count or replace", () => {
  assert.equal(decide({ prior: liveQuiz({ status: "partial" }), body: { resume: true } }).kind, "resume");
});

console.log("scope");
t("no scope means the whole document", () => assert.deepEqual(parseScope(undefined, 20), { kind: "document" }));
t("a section is checked against the document's length", () => {
  assert.deepEqual(parseScope({ kind: "section", title: " Intro ", from_page: 2, to_page: 5 }, 20), { kind: "section", title: "Intro", from_page: 2, to_page: 5 });
  for (const bad of [
    { kind: "section", title: "x", from_page: 5, to_page: 2 },
    { kind: "section", title: "x", from_page: 0, to_page: 2 },
    { kind: "section", title: "x", from_page: 2, to_page: 21 },
    { kind: "section", title: "x", from_page: 1.5, to_page: 2 },
    { kind: "section", from_page: 1, to_page: 2 },
    { kind: "everything" },
  ]) assert.equal(typeof parseScope(bad, 20), "string", JSON.stringify(bad));
});
t("an unknown page count does not reject a section", () =>
  assert.equal(typeof parseScope({ kind: "section", title: "x", from_page: 1, to_page: 999 }, null), "object"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

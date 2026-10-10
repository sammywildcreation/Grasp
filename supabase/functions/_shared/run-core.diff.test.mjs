/**
 * THE DIFFERENTIAL TEST for the run merge (11 Oct 2026), and it STAYS after the merge landed.
 *
 * Runs the merged loop (`run-core.ts`, through each tool's thin shim) against FROZEN snapshots of the
 * two loops as they were before the merge (`pre-merge/quiz-run.ts`, `pre-merge/flashcard-run.ts`),
 * on the same inputs, and demands IDENTICAL traces: every call's prompt, the phases, progress, saves,
 * batch records, rejection rows, the final state, the handovers, the cancel checks and every log line,
 * byte for byte. That is how a refactor is shown to have changed nothing, and it is stronger than "the
 * suite still passes": it also pins behaviour no test thought to assert.
 *
 * The snapshots are never imported by the product and are never to be edited: a fix belongs in
 * run-core.ts or the tool, and this test says if the two ever disagree, so a deliberate change to the
 * loop must be made here too, on purpose, by updating the expectation and saying why.
 */
import assert from "node:assert/strict";
import { QUIZ, CARDS, trace, canon } from "./run-rig.mjs";

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message.slice(0, 2000)); fail++; }
}

/** Where two traces first differ, short enough to read. */
function firstDifference(a, b, path = "trace") {
  if (canon(a) === canon(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const k of keys) {
      const d = firstDifference(a[k], b[k], `${path}.${k}`);
      if (d) return d;
    }
  }
  const show = (x) => JSON.stringify(x)?.slice(0, 300);
  return `${path}: old ${show(a)} / new ${show(b)}`;
}

/* ----------------------------------------------------------------- scenarios, hand-made then random */
const same = (h) => () => h;
const HAND = [
  { label: "everything good", behave: same("good") },
  { label: "some omitted", behave: (s) => (s.slot % 3 === 0 ? "omit" : "good") },
  { label: "some declined", behave: (s) => (s.slot % 4 === 0 ? "null" : "good") },
  { label: "bad evidence, first call only", behave: (s, i, c) => (c === 1 ? "badEvidence" : "good") },
  { label: "bad numbers and hypotheticals", behave: (s) => (s.slot % 2 ? "badNumber" : s.slot % 3 ? "hypo" : "good") },
  { label: "truncation halves", behave: same("good"), truncateOver: 2 },
  { label: "truncation at one", behave: same("good"), truncateOver: 1 },
  { label: "the API refuses on call 2", behave: same("good"), failOnCall: 2 },
  { label: "the API refuses on call 1", behave: same("good"), failOnCall: 1, failCode: "generation_overloaded" },
  { label: "budget runs out: handover", behave: same("good"), tick: 40_000, budgetMs: 90_000 },
  { label: "handover refused", behave: same("good"), tick: 40_000, budgetMs: 90_000, handoverFails: true },
  { label: "a resume fills only what is missing", behave: same("good"), filled: [1, 2, 5] },
  { label: "the database ignores a write", behave: same("good"), dropWrites: [3] },
  { label: "the audit trail fails", behave: (s) => (s.slot % 2 ? "badEvidence" : "good"), failRecording: true },
  { label: "cancelled before the first call", behave: same("good"), liveAfter: 1 },
  { label: "cancelled mid-run", behave: same("good"), liveAfter: 3 },
  { label: "an unparseable reply", behave: same("good"), unparseable: 1 },
  { label: "few slots per call", behave: same("good"), maxSlots: 2 },
  { label: "a smaller call size carried over", behave: same("good"), batchSize: 2 },
  { label: "five slots, eight chunks each", behave: same("good"), requested: 5 },
  { label: "content blocks reported", behave: same("good"), blocks: { text: 1, thinking: 1 } },
];
function rng(seed) { let a = seed; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function randomScenarios(tool, n) {
  const r = rng(tool.name === "quiz" ? 7 : 11);
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  return Array.from({ length: n }, (_, k) => {
    const table = new Map();
    const behave = (s, i, c) => { const key = `${c}:${s.slot}`; if (!table.has(key)) table.set(key, r() < 0.55 ? "good" : pick(tool.behaviours)); return table.get(key); };
    return {
      label: `random ${k}`, behave,
      truncateOver: r() < 0.3 ? pick([1, 2, 3]) : undefined,
      failOnCall: r() < 0.2 ? pick([1, 2, 3, 4, 5]) : undefined,
      failCode: pick(["no_credit", "generation_rate_limited", "generation_auth_failed"]),
      liveAfter: r() < 0.15 ? pick([1, 2, 3, 4]) : undefined,
      filled: r() < 0.25 ? [1 + Math.floor(r() * 4), 5 + Math.floor(r() * 4)] : undefined,
      dropWrites: r() < 0.2 ? [1 + Math.floor(r() * 10)] : undefined,
      tick: r() < 0.2 ? 35_000 : 0, budgetMs: 90_000,
      handoverFails: r() < 0.3,
      unparseable: r() < 0.1 ? pick([1, 2]) : undefined,
      maxSlots: r() < 0.3 ? pick([2, 3, 4]) : undefined,
      requested: pick([5, 10, 10, 10]),
      failRecording: r() < 0.1,
    };
  });
}

const seen = { quiz: new Set(), flashcards: new Set() };
for (const tool of [QUIZ, CARDS]) {
  for (const sc of [...HAND, ...randomScenarios(tool, 60)]) {
    await t(`${tool.name}: ${sc.label}`, async () => {
      const [a, b] = [await trace(tool, "old", sc), await trace(tool, "new", sc)];
      const d = firstDifference(a, b);
      assert.equal(d, null, d ?? "");
      seen[tool.name].add(`${a.finish?.status ?? a.thrown ?? "none"}${a.result?.cancelled ? "+cancelled" : ""}${a.result?.handedOver ? "+handover" : ""}`);
    });
  }
}

// A differential test that only ever saw one outcome would prove nothing: every outcome the loop can reach
// is reached, for both tools, under both implementations.
for (const name of ["quiz", "flashcards"]) {
  await t(`${name}: the scenarios reach every ending the loop has`, async () => {
    for (const ending of ["ready", "partial", "failed", "none+cancelled", "none+handover"]) {
      const hit = [...seen[name]].some((s) => s === ending || (ending === "none+cancelled" && s.includes("cancelled")) || (ending === "none+handover" && s.includes("handover")));
      if (ending === "failed" && !hit) continue; // a run only goes `failed` for too little text, which is not a loop case
      assert.ok(hit, `${name} never reached ${ending}; saw ${[...seen[name]].join(", ")}`);
    }
  });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

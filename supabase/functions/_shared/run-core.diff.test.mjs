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
import { runQuiz } from "./quiz-via-core.ts";
import { runQuiz as runQuizOld } from "./pre-merge/quiz-run.ts";
import { runFlashcards } from "./flashcard-via-core.ts";
import { runFlashcards as runFlashcardsOld } from "./pre-merge/flashcard-run.ts";
import { allocateSlots as quizSlots } from "./quiz.ts";
import { allocateSlots as cardSlots } from "./flashcards.ts";
import { GenerationError } from "./generation.ts";

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message.slice(0, 2000)); fail++; }
}

const FILLER = " This passage goes on to describe how a venture can show that the change it claims to create is really happening for the people it serves, and what it would take to be believed.";
const chunks = Array.from({ length: 40 }, (_, i) => ({
  id: `c${String(i + 1).padStart(3, "0")}`, page: Math.floor(i / 2) + 1,
  text: `Chunk ${i + 1} explains that an output is what you produce and an outcome is what changes for people.${FILLER}`,
}));
const MARKER = "PRIVATE-DOCUMENT-WORDS-8842";

/* ---------------------------------------------------------------- the two tools' replies */
const QUIZ = {
  name: "quiz",
  slots: (n) => quizSlots(chunks, n, "mixed", "mixed", "seed"),
  parse: (user) => [...user.matchAll(/=== Slot (\d+): ([a-z/ ]+), (\w+) ===\n\[(c\d+)\]\n([^\n]+)/g)].map((m) => ({
    slot: Number(m[1]), kind: m[2] === "true/false" ? "true_false" : "multiple_choice", chunkId: m[4], text: m[5],
  })),
  behaviours: ["good", "omit", "null", "badEvidence", "badNumber", "hypo"],
  reply(asked, how) {
    return JSON.stringify({
      questions: asked.flatMap((s, i) => {
        const h = how(s, i);
        if (h === "omit") return [];
        if (h === "null") return [{ slot: s.slot, question: null }];
        const evidence = h === "badEvidence" ? "This sentence appears nowhere in the document at all." : s.text.slice(0, 60);
        const base = { stem: "What does the passage describe?", explanation: `Because the text says so. ${MARKER}`, evidence, chunk_id: s.chunkId };
        if (h === "badNumber") return [{ slot: s.slot, question: s.kind === "true_false" ? { ...base, stem: "The passage covers 999 cases.", answer: true } : { ...base, options: ["1", "2", "999", "4"], answer: 2 } }];
        if (h === "hypo") return [{ slot: s.slot, question: s.kind === "true_false" ? { ...base, stem: "Suppose the venture doubled its output.", answer: true } : { ...base, stem: "Suppose the venture doubled its output. What changes?", options: ["a", "b", "c", "d"], answer: 1 } }];
        return [{ slot: s.slot, question: s.kind === "true_false" ? { ...base, answer: true } : { ...base, options: ["A", "B", "C", "D"], answer: 1 } }];
      }),
    });
  },
  save: "saveQuestions",
  run: runQuiz, old: runQuizOld, seeded: true,
};
const CARDS = {
  name: "flashcards",
  slots: (n) => cardSlots(chunks, n),
  parse: (user) => [...user.matchAll(/=== Slot (\d+) ===\n\[(c\d+)\]\n([^\n]+)/g)].map((m) => ({ slot: Number(m[1]), chunkId: m[2], text: m[3] })),
  behaviours: ["good", "omit", "null", "badEvidence", "badNumber", "hypo", "flat", "stringified", "nullWhy"],
  reply(asked, how) {
    return JSON.stringify({
      cards: asked.flatMap((s, i) => {
        const h = how(s, i);
        if (h === "omit") return [];
        if (h === "null") return [{ slot: s.slot, card: null }];
        if (h === "flat") return [{ slot: s.slot, question: "What does the passage describe?", answer: "How a venture shows its change is real.", explanation: `Because. ${MARKER}`, evidence: s.text.slice(0, 60), chunk_id: s.chunkId, [MARKER]: "x" }];
        if (h === "stringified") return [{ slot: s.slot, card: JSON.stringify({ question: "What does the passage describe?", answer: "How a venture shows its change is real.", explanation: `Because. ${MARKER}`, evidence: s.text.slice(0, 60), chunk_id: s.chunkId }) }];
        if (h === "nullWhy") return [{ slot: s.slot, card: null, reason: `Nothing to ask here. ${MARKER}` }];
        const evidence = h === "badEvidence" ? "This sentence appears nowhere in the document at all." : s.text.slice(0, 60);
        const base = { question: "What does the passage describe?", answer: "How a venture shows its change is real.", explanation: `Because the text says so. ${MARKER}`, evidence, chunk_id: s.chunkId };
        if (h === "badNumber") return [{ slot: s.slot, card: { ...base, answer: "999 cases" } }];
        if (h === "hypo") return [{ slot: s.slot, card: { ...base, question: "Suppose the venture doubled its output. What changes?" } }];
        return [{ slot: s.slot, card: base }];
      }),
    });
  },
  save: "saveCards",
  run: runFlashcards, old: runFlashcardsOld, seeded: false,
};

/* ------------------------------------------------------------------------ one traced run */
async function trace(tool, which, sc) {
  const slots = tool.slots(sc.requested ?? 10);
  let clock = 1_000;
  const log = { calls: [], phases: [], progress: [], batches: [], saves: [], finish: null, handovers: [], logs: [], rejections: [], liveChecks: 0 };
  const stored = new Map((sc.filled ?? []).map((n) => [n, { slot: n }]));
  let callNo = 0, cancelled = false;
  const store = {
    recordRejections: async (rows) => { if (sc.failRecording) throw new Error("db down"); log.rejections.push(...rows); },
    filledSlots: async () => new Set(stored.keys()),
    [tool.save]: async (items) => {
      log.saves.push(items.map((q) => q.slot));
      const kept = items.filter((q) => !(sc.dropWrites ?? []).includes(q.slot));
      for (const q of kept) stored.set(q.slot, q);
      return kept.map((q) => q.slot);
    },
    setProgress: async (d, tot) => { log.progress.push([d, tot]); },
    setPhase: async (p, s) => { log.phases.push([p, s]); },
    recordBatch: async (d) => { log.batches.push(d); },
    finish: async (r) => { log.finish = r; },
    isLive: async () => { log.liveChecks += 1; return !cancelled; },
  };
  const deps = {
    startedAt: clock, budgetMs: sc.budgetMs ?? 90_000, maxChunksPerCall: sc.maxChunks ?? 15, maxSlotsPerCall: sc.maxSlots ?? Number.POSITIVE_INFINITY, maxOutputTokens: 4000,
    now: () => (clock += sc.tick ?? 0),
    log: { info: (m) => log.logs.push(m), warn: (m) => log.logs.push("WARN " + m) },
    ask: async (system, user) => {
      callNo += 1;
      if (callNo >= (sc.liveAfter ?? Infinity)) cancelled = true;
      const asked = tool.parse(user);
      log.calls.push({ system, user, slots: asked.map((s) => s.slot) });
      if (sc.failOnCall === callNo) throw new GenerationError(sc.failCode ?? "no_credit", "refused");
      const body = tool.reply(asked, (s, i) => sc.behave(s, i, callNo));
      return { text: sc.unparseable === callNo ? "I cannot answer that" : body, truncated: asked.length > (sc.truncateOver ?? Infinity), usage: { inputTokens: 1000, outputTokens: 100 }, ...(sc.blocks ? { blocks: sc.blocks } : {}) };
    },
    store,
    handover: async (next) => { log.handovers.push(next); if (sc.handoverFails) throw new GenerationError("generation_handover_failed", "no"); },
  };
  const input = { slots, chunks, ...(tool.seeded ? { seed: "seed" } : {}), requested: sc.requested ?? slots.length, batchSize: sc.batchSize ?? null };
  let result, thrown = null;
  try { result = await (which === "new" ? tool.run : tool.old)(input, deps); }
  catch (e) { thrown = `${e.constructor.name}: ${e.message}`; }
  return { ...log, result, thrown, stored: [...stored.keys()].sort((a, b) => a - b) };
}

/** Key order never matters to a database row or a deepEqual, so compare with sorted keys. */
const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((kk) => [kk, v[kk]])) : v));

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

/**
 * A rig for driving a generation run through either tool's shim and recording everything it did:
 * the calls (prompt and slots), phases, progress, saves, batch records, rejection rows, final state,
 * handovers, cancel checks, logs and result. Shared by the differential test and the behaviour
 * tests, so both drive the loop the same way.
 */
import { runQuiz } from "./quiz-run.ts";
import { runQuiz as runQuizOld } from "./pre-merge/quiz-run.ts";
import { runFlashcards } from "./flashcard-run.ts";
import { runFlashcards as runFlashcardsOld } from "./pre-merge/flashcard-run.ts";
import { allocateSlots as quizSlots } from "./quiz.ts";
import { allocateSlots as cardSlots } from "./flashcards.ts";
import { GenerationError } from "./generation.ts";


const FILLER = " This passage goes on to describe how a venture can show that the change it claims to create is really happening for the people it serves, and what it would take to be believed.";
export const chunks = Array.from({ length: 40 }, (_, i) => ({
  id: `c${String(i + 1).padStart(3, "0")}`, page: Math.floor(i / 2) + 1,
  text: `Chunk ${i + 1} explains that an output is what you produce and an outcome is what changes for people.${FILLER}`,
}));
const MARKER = "PRIVATE-DOCUMENT-WORDS-8842";

/* ---------------------------------------------------------------- the two tools' replies */
export const QUIZ = {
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
export const CARDS = {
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
export async function trace(tool, which, sc) {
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
export const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((kk) => [kk, v[kk]])) : v));

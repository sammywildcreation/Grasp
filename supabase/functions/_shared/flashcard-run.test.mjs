import assert from "node:assert/strict";
import { runFlashcards } from "./flashcard-run.ts";
import { allocateSlots } from "./flashcards.ts";
import { GenerationError } from "./generation.ts";

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); console.log("  ok  ", name); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message); fail++; }
}

// Long enough to be askable (the floor is 200 characters); a shorter chunk is a
// stub the set will, correctly, never slice.
const FILLER = " This passage goes on to describe how a venture can show that the change it claims to create is really happening for the people it serves, and what it would take to be believed.";
const chunks = Array.from({ length: 40 }, (_, i) => ({
  id: `c${String(i + 1).padStart(3, "0")}`, page: Math.floor(i / 2) + 1,
  text: `Chunk ${i + 1} explains that an output is what you produce and an outcome is what changes for people.${FILLER}`,
}));

/** What the model is shown, read back out of the prompt it was sent. */
function parseSlots(user) {
  return [...user.matchAll(/=== Slot (\d+) ===\n\[(c\d+)\]\n([^\n]+)/g)].map((m) => ({
    slot: Number(m[1]), chunkId: m[2], text: m[3],
  }));
}

/** Distinctive text that stands in for the reader's document in a reply. */
const MARKER = "PRIVATE-DOCUMENT-WORDS-8842";

function reply(user, behave) {
  const asked = parseSlots(user);
  return JSON.stringify({
    cards: asked.flatMap((s, i) => {
      const how = behave(s, i);
      if (how === "omit") return [];
      if (how === "null") return [{ slot: s.slot, card: null }];
      if (how === "flat") return [{ slot: s.slot, question: "What does the passage describe?", answer: "How a venture shows its change is real.", explanation: `Because the text says so. ${MARKER}`, evidence: s.text.slice(0, 60), chunk_id: s.chunkId, [MARKER]: "x" }];
      if (how === "stringified") return [{ slot: s.slot, card: JSON.stringify({ question: "What does the passage describe?", answer: "How a venture shows its change is real.", explanation: `Because the text says so. ${MARKER}`, evidence: s.text.slice(0, 60), chunk_id: s.chunkId }) }];
      if (how === "nullWhy") return [{ slot: s.slot, card: null, reason: `Nothing to ask here. ${MARKER}` }];
      const evidence = how === "badEvidence" ? "This sentence appears nowhere in the document at all." : s.text.slice(0, 60);
      // No digits in the card or the answer: a number the cited chunk does not give is rejected.
      const base = { question: "What does the passage describe?", answer: "How a venture shows its change is real.", explanation: `Because the text says so. ${MARKER}`, evidence, chunk_id: s.chunkId };
      // An invented number: not in any chunk, so our numbers check rejects it.
      if (how === "badNumber") return [{ slot: s.slot, card: { ...base, answer: "999 cases" } }];
      // An unmistakable hypothetical.
      if (how === "hypo") return [{ slot: s.slot, card: { ...base, question: "Suppose the venture doubled its output. What changes?" } }];
      return [{ slot: s.slot, card: base }];
    }),
  });
}

function rig({ slots, behave = () => "good", requested, tick = 0, budgetMs = 90_000, maxChunks = 15, truncateOver = Infinity, failOnCall = 0, failCode = "no_credit", handoverFails = false, filled = [], dropWrites = new Set(), maxSlots = Number.POSITIVE_INFINITY, wrap = (t) => t, chunkSet = chunks, blocks, failRecording = false, liveAfter = Infinity } = {}) {
  let clock = 1_000;
  const log = { calls: [], phases: [], progress: [], batches: [], saves: [], finish: null, handovers: [], logs: [], rejections: [] };
  const stored = new Map(filled.map((n) => [n, { slot: n }]));
  let callNo = 0;
  // Cancelled once this many model calls have been MADE (0 = before the first).
  // `live` is what the store's isLive reports; asking is counted so the tests can
  // say the check really happens before and after each call.
  const live = { checks: 0, cancelled: false };
  const deps = {
    startedAt: clock, budgetMs, maxChunksPerCall: maxChunks, maxSlotsPerCall: maxSlots, maxOutputTokens: 4000,
    now: () => (clock += tick),
    log: { info: (m) => log.logs.push(m), warn: (m) => log.logs.push("WARN " + m) },
    ask: async (system, user) => {
      callNo += 1;
      if (callNo >= liveAfter) live.cancelled = true;
      const n = parseSlots(user).length;
      log.calls.push({ system, user, slots: parseSlots(user).map((s) => s.slot), retry: /earlier pass/.test(system) });
      if (failOnCall === callNo) throw new GenerationError(failCode, "refused");
      return { text: wrap(reply(user, (s, i) => behave(s, i, callNo))), truncated: n > truncateOver, usage: { inputTokens: 1000, outputTokens: 100 }, ...(blocks ? { blocks } : {}) };
    },
    store: {
      recordRejections: async (rows) => { if (failRecording) throw new Error("db down"); log.rejections.push(...rows); },
      filledSlots: async () => new Set(stored.keys()),
      saveCards: async (cs) => {
        log.saves.push(cs.map((c) => c.slot));
        const kept = cs.filter((c) => !dropWrites.has(c.slot));
        for (const c of kept) stored.set(c.slot, c);
        return kept.map((c) => c.slot);
      },
      setProgress: async (d, tot) => { log.progress.push([d, tot]); },
      setPhase: async (p, s) => { log.phases.push([p, s]); },
      recordBatch: async (d) => { log.batches.push(d); },
      finish: async (r) => { log.finish = r; },
      isLive: async () => { live.checks += 1; return !live.cancelled; },
    },
    handover: async (next) => { log.handovers.push(next); if (handoverFails) throw new GenerationError("generation_handover_failed", "no"); },
  };
  const input = { slots, chunks: chunkSet, requested: requested ?? slots.length, batchSize: null };
  return { deps, input, log, stored, live, run: () => runFlashcards(input, deps), tick: (n) => { clock += n; } };
}

const slots10 = allocateSlots(chunks, 10); // 4 chunks each
const slots5 = allocateSlots(chunks, 5);   // 8 chunks each

await t("a complete set is ready, with one call per group and each call seeing only its own slots' text", async () => {
  const r = rig({ slots: slots10 });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  assert.equal(r.log.finish.delivered, 10);
  // 4 chunks per slot, 15 per call => 3 slots per call => 4 calls
  assert.deepEqual(r.log.calls.map((c) => c.slots), [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10]]);
  const first = r.log.calls[0].user;
  assert.doesNotMatch(first, /\[c013\]/, "slot 4's chunk must not be in the first call");
});

await t("cards are written as each batch validates, not at the end", async () => {
  const r = rig({ slots: slots10 });
  await r.run();
  assert.deepEqual(r.log.saves, [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10]]);
  assert.deepEqual(r.log.progress.map((p) => p[0]), [3, 6, 9, 10]);
});

await t("the phases go writing, then finishing, and the writes carry the slots in flight", async () => {
  const r = rig({ slots: slots10 });
  await r.run();
  assert.deepEqual(r.log.phases[0], ["writing", [1, 2, 3]]);
  assert.deepEqual(r.log.phases.at(-1), ["finishing", null]);
  assert.ok(r.log.phases.every(([p]) => ["writing", "covering", "finishing"].includes(p)));
});

await t("tokens are counted for every call, and reach the store", async () => {
  const r = rig({ slots: slots10 });
  await r.run();
  assert.equal(r.log.batches.reduce((n, b) => n + b.inputTokens, 0), 4000);
  assert.equal(r.log.batches.reduce((n, b) => n + b.outputTokens, 0), 400);
});

await t("a truncating call halves, the smaller size sticks, and the wasted calls are still counted", async () => {
  const r = rig({ slots: slots10, truncateOver: 2 });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  assert.ok(r.log.calls.some((c) => c.slots.length === 3), "the first call asked for three");
  // after the halving, no call may ask for more than two again
  const firstAccepted = r.log.calls.findIndex((c) => c.slots.length <= 2);
  assert.ok(r.log.calls.slice(firstAccepted).every((c) => c.slots.length <= 2), "the smaller size did not stick");
  assert.equal(r.log.batches.reduce((n, b) => n + b.inputTokens, 0), r.log.calls.length * 1000, "a wasted call was not counted");
});

await t("a single slot that still truncates stops the run, keeps what is written, and goes partial", async () => {
  const r = rig({ slots: slots10, truncateOver: 0 });
  await r.run();
  assert.equal(r.log.finish.status, "failed");
  assert.equal(r.log.finish.errorCode, "generation_truncated");
  assert.equal(r.log.finish.delivered, 0);
});

await t("a slot whose evidence fails is asked again with the retry prompt, and a good second answer makes it ready", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badEvidence" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  const retry = r.log.calls.filter((c) => c.retry);
  assert.deepEqual(retry.map((c) => c.slots), [[3]]);
  assert.equal(r.log.finish.rejections.evidence_not_found, 1);
});

await t("a slot lost to the evidence check twice makes the set PARTIAL, not a shorter set that claims to be complete", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 3 ? "badEvidence" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.errorCode, "cards_not_written");
  assert.equal(r.log.finish.delivered, 9);
  assert.match(r.log.finish.errorMessage, /slots: 3$/);
  assert.equal(r.log.finish.rejections.evidence_not_found, 2);
});

await t("a slot the model declines is not claimed to be empty: it stays unfilled and the set is partial", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 7 ? "null" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.delivered, 9);
  assert.equal(r.log.finish.rejections.declined, 2);
});

await t("a slot the model ignores is asked about alone, not reported as empty", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 5 && call === 2 ? "omit" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  assert.deepEqual(r.log.calls.filter((c) => c.retry).map((c) => c.slots), [[5]]);
});

await t("several unfilled slots are swept in ONE call, not one call each", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => ([2, 5, 8].includes(s.slot) && call <= 4 ? "badEvidence" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  const sweeps = r.log.calls.filter((c) => c.retry);
  assert.equal(sweeps.length, 1);
  assert.deepEqual(sweeps[0].slots, [2, 5, 8]);
});

await t("inside a grouped sweep, a slot the model ignores is asked about alone", async () => {
  // Slots 2, 5 and 8 fail in the main pass, so they are swept in one call; in
  // that call the model answers 2 and 8 and says nothing about 5.
  const r = rig({ slots: slots10, behave: (s, i, call) => {
    if ([2, 5, 8].includes(s.slot) && call <= 4) return "badEvidence";
    if (s.slot === 5 && call === 5) return "omit";
    return "good";
  } });
  await r.run();
  assert.deepEqual(r.log.calls.filter((c) => c.retry).map((c) => c.slots), [[2, 5, 8], [5]]);
  assert.equal(r.log.finish.status, "ready");
});

await t("a refusal in one sweep group stops the groups after it", async () => {
  // Six unfilled slots make two sweep groups of three. The API refuses the
  // first sweep call, so the second group must never be asked.
  const r = rig({ slots: slots10, behave: (s, i, call) => ([1, 2, 3, 4, 5, 6].includes(s.slot) && call <= 4 ? "badEvidence" : "good"), failOnCall: 5 });
  await r.run();
  assert.equal(r.log.calls.length, 5);
  assert.equal(r.log.finish.delivered, 4);
});

await t("an unparseable reply is not a failure of the run: its slots are asked again", async () => {
  const r = rig({ slots: slots5 });
  let n = 0;
  const real = r.deps.ask;
  r.deps.ask = async (s, u, m) => { n += 1; if (n === 1) return { text: "I cannot do that", truncated: false }; return real(s, u, m); };
  await r.run();
  assert.equal(r.log.finish.status, "ready");
});

await t("the API stopping partway keeps what was written, skips the sweep and reports why", async () => {
  const r = rig({ slots: slots10, failOnCall: 3 });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.errorCode, "no_credit");
  assert.equal(r.log.finish.delivered, 6);
  assert.equal(r.log.calls.filter((c) => c.retry).length, 0, "must not sweep after the API refused");
});

await t("the API refusing the very first call is a failure with that reason", async () => {
  const r = rig({ slots: slots10, failOnCall: 1 });
  await r.run();
  assert.deepEqual([r.log.finish.status, r.log.finish.errorCode, r.log.finish.delivered], ["failed", "no_credit", 0]);
});

await t("the API refusing a sweep call stops the sweep instead of repeating the refusal per slot", async () => {
  const r = rig({ slots: slots10, behave: (s) => ([2, 5, 8].includes(s.slot) ? "badEvidence" : "good"), failOnCall: 5 });
  await r.run();
  assert.equal(r.log.calls.length, 5, "no call after the refused one");
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.delivered, 7);
});

await t("past the time budget the rest is handed over, with the batch size, and the run is NOT finished", async () => {
  const r = rig({ slots: slots10, tick: 40_000, budgetMs: 90_000 });
  const out = await r.run();
  assert.equal(out.handedOver, true);
  assert.equal(r.log.finish, null, "a handed-over run must not finish");
  assert.equal(r.log.handovers.length, 1);
  assert.equal(r.log.handovers[0].batchSize, null);
  assert.ok(r.stored.size > 0 && r.stored.size < 10, "some cards written, not all");
});

await t("the continuation asks only for what is still owed, and finishes the set", async () => {
  const first = rig({ slots: slots10, tick: 40_000 });
  await first.run();
  const done = [...first.stored.keys()];
  const second = rig({ slots: slots10, filled: done });
  await second.run();
  const asked = second.log.calls.flatMap((c) => c.slots);
  assert.ok(asked.every((s) => !done.includes(s)), "a slot already written was asked for again");
  assert.equal(second.log.finish.status, "ready");
  assert.equal(second.log.finish.delivered, 10);
});

await t("the batch size a truncation settled on rides the handover", async () => {
  const r = rig({ slots: slots10, tick: 40_000, truncateOver: 2 });
  await r.run();
  // three slots truncated, and the batch is halved with floor: 3 -> 1
  assert.equal(r.log.handovers[0].batchSize, 1);
});

await t("a refused handover stops the run, keeps what is written and says so", async () => {
  const r = rig({ slots: slots10, tick: 40_000, handoverFails: true });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.errorCode, "generation_handover_failed");
});

await t("a card the database did not store is NOT counted as delivered, so the set is partial rather than claiming to be complete", async () => {
  // The silent drop found in PGlite: an insert that the database ignores.
  const r = rig({ slots: slots10, dropWrites: new Set([4]) });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.delivered, 9);
  assert.equal(r.log.finish.rejections.not_stored >= 1, true);
  assert.match(r.log.finish.errorMessage, /slots: 4$/);
});

await t("a slots-per-call cap bounds the main pass, whatever the chunk cap allows", async () => {
  const r = rig({ slots: slots10, maxChunks: 99, maxSlots: 2 });
  await r.run();
  assert.deepEqual(r.log.calls.map((c) => c.slots), [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10]]);
  assert.equal(r.log.finish.status, "ready");
});

await t("it bounds the retry sweep too: unfilled slots are grouped within the cap", async () => {
  const r = rig({ slots: slots10, maxChunks: 99, maxSlots: 2, behave: (s, i, call) => ([1, 2, 3, 4, 5].includes(s.slot) && call <= 5 ? "badEvidence" : "good") });
  await r.run();
  const sweeps = r.log.calls.filter((c) => c.retry).map((c) => c.slots);
  assert.ok(sweeps.length >= 3 && sweeps.every((g) => g.length <= 2), JSON.stringify(sweeps));
  assert.equal(r.log.finish.status, "ready");
});

await t("the cap and halving agree: the size halving settles on is never exceeded by the cap", async () => {
  const r = rig({ slots: slots10, maxChunks: 99, maxSlots: 4, truncateOver: 1 });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  assert.ok(r.log.calls.every((c) => c.slots.length <= 4));
});

console.log("what the logs say");
const lines = (r) => r.log.logs;

await t("a set that FINISHED is logged as finished, never as incomplete, even when a retry recovered a slot", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badEvidence" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  const all = lines(r).join("\n");
  assert.doesNotMatch(all, /incomplete/);
  assert.match(all, /generate-flashcards finished: 10\/10 slots filled; 1 slot\(s\) were rejected on a first attempt and recovered by retry/);
  assert.ok(lines(r).filter((l) => /finished:/.test(l)).every((l) => !l.startsWith("WARN")), "a finished run must not be logged at warning level");
});

await t("a clean run says finished and does not mention recovery", async () => {
  const r = rig({ slots: slots10 });
  await r.run();
  const done = lines(r).find((l) => /finished:/.test(l));
  assert.ok(done);
  assert.doesNotMatch(done, /recovered/);
});

await t("a set that is NOT ready is logged as incomplete, at warning level, with what was recovered and what was lost", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 ? "badEvidence" : s.slot === 6 && call === 2 ? "badEvidence" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  const done = lines(r).find((l) => /incomplete:/.test(l));
  assert.ok(done && done.startsWith("WARN"), done);
  assert.match(done, /9\/10 slots filled, 1 recovered by retry/);
  assert.match(done, /cards_not_written/);
  assert.ok(!lines(r).some((l) => /finished:/.test(l)));
});

await t("an API stop is logged as incomplete with the reason", async () => {
  const r = rig({ slots: slots10, failOnCall: 2 });
  await r.run();
  assert.match(lines(r).find((l) => /incomplete:/.test(l)) ?? "", /stopped: no_credit/);
});

await t("asked for more than the text supports is incomplete, not finished", async () => {
  const r = rig({ slots: slots5, requested: 20 });
  await r.run();
  assert.match(lines(r).find((l) => /incomplete:/.test(l)) ?? "", /too_little_text/);
  assert.ok(!lines(r).some((l) => /finished:/.test(l)));
});

await t("every call logs its prompt kind, and the first attempt and the retry are told apart", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badEvidence" : "good") });
  await r.run();
  const calls = lines(r).filter((l) => /generate-flashcards call/.test(l));
  assert.ok(calls.some((l) => /\(first prompt\)/.test(l)) && calls.some((l) => /\(retry prompt\)/.test(l)));
  assert.ok(calls.every((l) => /prompt \d+ \+ \d+ chars/.test(l)), "prompt sizes missing");
});

await t("the reply's shape is logged: its length and where the JSON sits", async () => {
  const r = rig({ slots: slots5 });
  await r.run();
  const l = lines(r).find((x) => /generate-flashcards call/.test(x));
  assert.match(l, /reply \d+ chars \(JSON \d+, 0 before, 0 after\)/);
});

await t("prose around the JSON shows in the shape", async () => {
  const r = rig({ slots: slots5, wrap: (t) => `Let me work through each slot first.\n\n${t}\n\nI hope that helps.` });
  await r.run();
  const l = lines(r).find((x) => /generate-flashcards call/.test(x));
  assert.match(l, /, 3[0-9] before, 2[0-9] after\)/, l);
  assert.equal(r.log.finish.status, "ready", "prose around the JSON must still parse");
});

await t("NO log line ever contains the reply text or the document's words", async () => {
  const r = rig({ slots: slots10, wrap: (t) => `Thinking about ${MARKER} before answering.\n${t}`, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badEvidence" : "good") });
  await r.run();
  const all = lines(r).join("\n");
  assert.doesNotMatch(all, new RegExp(MARKER), "reply text reached the logs");
  assert.doesNotMatch(all, /Chunk \d+ explains/, "document text reached the logs");
  assert.doesNotMatch(all, /Because the text says so/, "reply text reached the logs");
});

console.log("the stub fix, and what it must not swallow");
const STUB = { id: "c900", page: 14, text: "Prepared in Lagos, Nigeria. Version 1." };
const withStub = [...chunks.slice(0, 13), STUB];

await t("THE REAL CASE end to end: thirteen askable chunks and a stub last page. Ten cards is READY, and the stub is never sent to the model", async () => {
  const slots = allocateSlots(withStub, 10);
  const r = rig({ slots, chunkSet: withStub });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  assert.equal(r.log.finish.delivered, 10);
  assert.ok(r.log.calls.every((c) => !c.user.includes("[c900]") && !c.user.includes("Lagos")), "the stub reached the model");
});

await t("a model declining a slot on a LEGITIMATE chunk is still a real shortfall: partial, and counted — the capacity fix does not swallow it", async () => {
  const slots = allocateSlots(withStub, 10);
  const r = rig({ slots, chunkSet: withStub, behave: (s) => (s.slot === 10 ? "null" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.errorCode, "cards_not_written");
  assert.equal(r.log.finish.delivered, 9);
  assert.match(r.log.finish.errorMessage, /slots: 10$/);
  assert.equal(r.log.finish.rejections.declined, 2, "asked in the main pass and again in the retry");
});

await t("a card rejected for numbers not in the text costs its slot like any other rejection: partial, never a short set that claims to be complete", async () => {
  const slots = allocateSlots(chunks, 5);
  const r = rig({ slots });
  const real = r.deps.ask;
  r.deps.ask = async (sys, user, max) => {
    const out = await real(sys, user, max);
    const parsed = JSON.parse(out.text);
    // slot 3 always comes back with a derived answer, in the first call AND the retry
    const q = parsed.cards.find((x) => x.slot === 3);
    if (q?.card) { q.card.answer = "999 cases"; }
    return { ...out, text: JSON.stringify(parsed) };
  };
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.ok(r.log.finish.rejections.numbers_not_in_text >= 1, JSON.stringify(r.log.finish.rejections));
  assert.match(r.log.finish.errorMessage, /slots: 3$/);
});

console.log("block logging");
await t("every call logs the kinds and sizes of the blocks it returned", async () => {
  const r = rig({ slots: slots5, blocks: { thinking: { count: 1, chars: 4120 }, text: { count: 1, chars: 2432 } } });
  await r.run();
  const l = lines(r).find((x) => /generate-flashcards call/.test(x));
  assert.match(l, /blocks thinking×1 \(4120 chars\), text×1 \(2432 chars\)/, l);
});
await t("a reply with no block information says so rather than guessing", async () => {
  const r = rig({ slots: slots5 });
  await r.run();
  assert.match(lines(r).find((x) => /generate-flashcards call/.test(x)), /blocks none/);
});

console.log("a failed check retries once with the reason, then rejects");
const retryCalls = (r) => r.log.calls.filter((c) => c.retry);

await t("a failed number check is RETRIED, not rejected outright: the slot is asked again, told the offending number, and a good second answer makes the set ready", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badNumber" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  const retry = retryCalls(r);
  assert.deepEqual(retry.map((c) => c.slots), [[3]]);
  assert.match(retry[0].system, /- Slot 3: the number 999 is not written in the chunk/, "the retry was not told why");
  assert.match(lines(r).join("\n"), /recovered by retry/);
});

await t("the FIRST attempt is not told about a failure that has not happened", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badNumber" : "good") });
  await r.run();
  for (const c of r.log.calls.filter((x) => !x.retry)) assert.doesNotMatch(c.system, /Why each slot was rejected/);
});

await t("a number check that fails twice rejects: partial, the slot lost, and the log says it was OUR check and which number", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 3 ? "badNumber" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.delivered, 9);
  assert.equal(retryCalls(r).length, 1, "retried once, not forever");
  const done = lines(r).find((l) => /incomplete:/.test(l));
  assert.match(done, /lost: slot 3 numbers_not_in_text \[check\] \(numbers \[999\] not in the chunk; it gives \d+ number\(s\)\)/);
  assert.match(done, /1 to our checks, 0 model declines/);
});

await t("a model declining a legitimate slot is attributed to the MODEL in the same line, so the two kinds of partial are told apart from the log alone", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 7 ? "null" : "good") });
  await r.run();
  const done = lines(r).find((l) => /incomplete:/.test(l));
  assert.match(done, /lost: slot 7 declined \[model\]/);
  assert.match(done, /0 to our checks, 1 model declines/);
});

await t("both kinds in one run are both named, with their own counts", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 3 ? "badNumber" : s.slot === 8 ? "null" : "good") });
  await r.run();
  const done = lines(r).find((l) => /incomplete:/.test(l));
  assert.match(done, /slot 3 numbers_not_in_text \[check\]/);
  assert.match(done, /slot 8 declined \[model\]/);
  assert.match(done, /1 to our checks, 1 model declines/);
});

await t("EVERY rejection line carries the reason, who rejected it, which prompt, and the offending value", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 3 ? "badNumber" : "good") });
  await r.run();
  const rej = lines(r).filter((l) => /produced no card/.test(l));
  assert.equal(rej.length, 2, "once in the first pass, once in the retry");
  assert.match(rej[0], /slot 3 produced no card — numbers_not_in_text \[check, first prompt\]: numbers \[999\]/);
  assert.match(rej[1], /\[check, retry prompt\]: numbers \[999\]/);
});

await t("a hypothetical is logged by the phrasing that matched, never by the card's words", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 4 ? "hypo" : "good") });
  await r.run();
  const all = lines(r).join("\n");
  assert.match(all, /slot 4 produced no card — hypothetical \[check, first prompt\]: matched "suppose \/ imagine \/ hypothetical"/);
  assert.doesNotMatch(all, /venture doubled|its output/, "the card's words reached a log");
});

await t("a hypothetical is retried too, with its reason", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 4 && call <= 2 ? "hypo" : "good") });
  await r.run();
  const retry = retryCalls(r);
  assert.ok(retry.length >= 1);
  assert.match(retry[0].system, /- Slot 4: the question was about a case the text does not discuss/);
});

await t("in a grouped retry each slot is told ITS OWN reason", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (call <= 4 && s.slot === 2 ? "badNumber" : call <= 4 && s.slot === 6 ? "null" : "good") });
  await r.run();
  const group = retryCalls(r).find((c) => c.slots.length > 1);
  assert.ok(group, "expected the two unfilled slots to be retried in one call");
  assert.match(group.system, /- Slot 2: the number 999/);
  assert.match(group.system, /- Slot 6: you answered that nothing could be asked/);
});

await t("a slot the model never answered says so, instead of silently vanishing from the log", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 5 && call === 2 ? "omit" : "good") });
  await r.run();
  assert.match(lines(r).join("\n"), /slot 5 had no entry in the reply \[first prompt\]/);
});

await t("NO log line leaks the card's words when a number check fails", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 3 ? "badNumber" : "good") });
  await r.run();
  assert.doesNotMatch(lines(r).join("\n"), /999 cases|How a venture shows/, "the stem reached a log");
});

console.log("rejected cards are kept");
await t("a rejected card is stored with what the model wrote, the chunk it cited, the reason, who rejected it and the offending value", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badNumber" : "good") });
  await r.run();
  assert.equal(r.log.rejections.length, 1);
  const row = r.log.rejections[0];
  assert.equal(row.slot, 3);
  assert.equal(row.attempt, "first");
  assert.equal(row.reason, "numbers_not_in_text");
  assert.equal(row.rejected_by, "check");
  assert.deepEqual(row.offending, ["999"]);
  assert.match(row.detail, /numbers \[999\]/);
  assert.ok(row.question && row.answer, "the card that was rejected must be there to look at");
  assert.equal(row.answer.includes("999"), true);
  const slot = slots10.find((x) => x.slot === 3);
  assert.equal(row.chunk_id, slot.chunkIds[0], "the cited chunk");
  assert.equal(row.chunk_text, chunks.find((c) => c.id === slot.chunkIds[0]).text, "the chunk's text, so the rejection can be audited against it");
  assert.equal(row.chunk_page, chunks.find((c) => c.id === slot.chunkIds[0]).page);
});

await t("a rejection in the retry is stored too, marked as the retry", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 3 ? "badNumber" : "good") });
  await r.run();
  assert.deepEqual(r.log.rejections.map((x) => [x.slot, x.attempt]), [[3, "first"], [3, "retry"]]);
});

await t("a model's declined is stored with no card, attributed to the model", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 7 ? "null" : "good") });
  await r.run();
  const rows = r.log.rejections.filter((x) => x.slot === 7);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.reason, "declined");
    assert.equal(row.rejected_by, "model");
    assert.equal(row.question, null);
    assert.equal(row.chunk_text, null);
  }
});

await t("a recovered slot still leaves its first rejection on record: the audit trail is not only for losses", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badNumber" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  assert.equal(r.log.rejections.length, 1);
});

await t("a citation to a chunk outside the slot is NOT stored as a chunk to show", async () => {
  const r = rig({ slots: slots10 });
  const real = r.deps.ask;
  r.deps.ask = async (sys, user, max) => {
    const out = await real(sys, user, max);
    const parsed = JSON.parse(out.text);
    const q = parsed.cards.find((x) => x.slot === 3 && x.card);
    if (q && !sys.includes("earlier pass")) q.card.chunk_id = "c039";
    return { ...out, text: JSON.stringify(parsed) };
  };
  await r.run();
  const row = r.log.rejections.find((x) => x.slot === 3);
  assert.equal(row.reason, "unknown_chunk");
  assert.equal(row.chunk_text, null, "a chunk the slot does not own must not be shown as the cited one");
});

await t("failing to record the audit trail never fails the run", async () => {
  const r = rig({ slots: slots10, failRecording: true, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badNumber" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  assert.match(lines(r).join("\n"), /could not record 1 rejection\(s\) — Error: db down/);
});

await t("a run with no rejections records none", async () => {
  const r = rig({ slots: slots10 });
  await r.run();
  assert.equal(r.log.rejections.length, 0);
});

await t("what is stored may hold the card's words, but no LOG line ever does", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 3 ? "badNumber" : "good") });
  await r.run();
  assert.match(r.log.rejections[0].question + r.log.rejections[0].answer, /999/);
  assert.doesNotMatch(lines(r).join("\n"), /999 cases|How a venture shows/);
});

await t("a retry on a partial set fills only the missing slots", async () => {
  const r = rig({ slots: slots10, filled: [1, 2, 3, 4, 6, 7, 8, 9, 10] });
  await r.run();
  assert.deepEqual(r.log.calls.map((c) => c.slots), [[5]]);
  assert.equal(r.log.finish.status, "ready");
  assert.equal(r.log.finish.delivered, 10);
});

await t("asked for more than the text supports is recorded as too_little_text if it surfaces mid-run", async () => {
  const r = rig({ slots: slots5, requested: 20 });
  await r.run();
  assert.deepEqual([r.log.finish.status, r.log.finish.errorCode], ["partial", "too_little_text"]);
  assert.match(r.log.finish.errorMessage, /Asked for 20; the text supports 5/);
});

await t("which evidence step let each match through is reported", async () => {
  const r = rig({ slots: slots5 });
  await r.run();
  assert.deepEqual(r.log.finish.evidenceMatches, { exact: 5 });
});

await t("nothing owed is finished without a single call", async () => {
  const r = rig({ slots: slots5, filled: [1, 2, 3, 4, 5] });
  await r.run();
  assert.equal(r.log.calls.length, 0);
  assert.equal(r.log.finish.status, "ready");
});

console.log("the model's reason for declining");
await t("a decline's stated reason is stored on the rejection row, in the first pass and in the retry", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 7 ? "nullWhy" : "good") });
  await r.run();
  const rows = r.log.rejections.filter((x) => x.slot === 7);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.reason, "declined");
    assert.match(row.model_reason, /^Nothing to ask here\./);
    assert.equal(row.detail, null, "the model's words belong in model_reason, never in detail (which is logged)");
  }
});

await t("a decline that says nothing is stored with no reason, not an empty string", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 7 ? "null" : "good") });
  await r.run();
  for (const row of r.log.rejections.filter((x) => x.slot === 7)) assert.equal(row.model_reason, null);
});

await t("a rejection by one of our checks has no model reason", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 3 && call === 1 ? "badNumber" : "good") });
  await r.run();
  assert.equal(r.log.rejections[0].model_reason, null);
});

await t("the model's reason is NEVER in a log line, though it is in what is stored", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 7 ? "nullWhy" : "good"), wrap: (t) => t });
  await r.run();
  assert.match(r.log.rejections[0].model_reason, new RegExp(MARKER));
  assert.doesNotMatch(lines(r).join("\n"), new RegExp(MARKER), "the model's words reached a log");
  assert.doesNotMatch(lines(r).join("\n"), /Nothing to ask here/, "the model's words reached a log");
});

console.log("a reply that is not in the shape asked for");
await t("a FLAT reply is a shape problem, attributed to OUR checks and not to the model, and it costs the slot like any other", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 4 ? "flat" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "partial");
  assert.equal(r.log.finish.delivered, 9);
  assert.equal(r.log.finish.rejections.bad_shape, 2, "first pass and retry");
  assert.equal(r.log.finish.rejections.declined, undefined, "a malformed entry was recorded as a refusal");
  const done = lines(r).find((l) => /incomplete:/.test(l));
  assert.match(done, /lost: slot 4 bad_shape \[check\]/);
  assert.match(done, /1 to our checks, 0 model declines/);
});

await t("a stringified reply is the same: a shape problem, with the content kept in the row", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 4 ? "stringified" : "good") });
  await r.run();
  const rows = r.log.rejections.filter((x) => x.slot === 4);
  assert.deepEqual(rows.map((x) => [x.reason, x.rejected_by, x.attempt]), [["bad_shape", "check", "first"], ["bad_shape", "check", "retry"]]);
  assert.equal(rows[0].question, "What does the passage describe?");
  assert.match(rows[0].answer, /How a venture shows/);
  assert.equal(rows[0].model_reason, null);
});

await t("a flat reply's content is stored for reading, but the LOG carries only structure", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 4 ? "flat" : "good") });
  await r.run();
  const row = r.log.rejections.find((x) => x.slot === 4);
  assert.equal(row.question, "What does the passage describe?");
  assert.match(row.detail, /^card is missing; keys \[slot, question, answer, explanation, evidence, chunk_id, \+1 other\]$/);
  const all = lines(r).join("\n");
  assert.match(all, /slot 4 produced no card — bad_shape \[check, first prompt\]: card is missing; keys \[/);
  assert.doesNotMatch(all, new RegExp(MARKER), "a model-invented key or value reached a log");
  assert.doesNotMatch(all, /What does the passage describe|How a venture shows/, "the card's words reached a log");
});

await t("a shape problem on the first pass is retried, told the shape, and recovers", async () => {
  const r = rig({ slots: slots10, behave: (s, i, call) => (s.slot === 4 && call === 2 ? "flat" : "good") });
  await r.run();
  assert.equal(r.log.finish.status, "ready");
  const retry = r.log.calls.filter((c) => c.retry);
  assert.deepEqual(retry.map((c) => c.slots), [[4]]);
  assert.match(retry[0].system, /- Slot 4: each entry must be exactly \{"slot": number, "card": \{\.\.\.\}\}/);
});

await t("an explicit null is still a decline, attributed to the model", async () => {
  const r = rig({ slots: slots10, behave: (s) => (s.slot === 7 ? "nullWhy" : "good") });
  await r.run();
  assert.equal(r.log.finish.rejections.declined, 2);
  assert.equal(r.log.finish.rejections.bad_shape, undefined);
  assert.match(lines(r).find((l) => /incomplete:/.test(l)), /0 to our checks, 1 model declines/);
});

console.log("a cancelled run");
const SL = allocateSlots(chunks, 8);

await t("a run cancelled before it starts asks the model nothing and writes nothing", async () => {
  const r = rig({ slots: SL });
  r.live.cancelled = true;
  const out = await r.run();
  assert.equal(out.cancelled, true);
  assert.equal(r.log.calls.length, 0);
  assert.equal(r.log.saves.length, 0);
  assert.equal(r.log.progress.length, 0);
  assert.equal(r.log.finish, null);
});

await t("a reply that arrives for a run cancelled mid-call is thrown away unsaved", async () => {
  // Cancelled while the first call is in flight: the call is made and paid for,
  // its reply is valid, and none of it may reach the set.
  const r = rig({ slots: SL, liveAfter: 1 });
  const out = await r.run();
  assert.equal(out.cancelled, true);
  assert.equal(r.log.calls.length, 1);
  assert.equal(r.log.saves.length, 0);
  assert.equal(r.stored.size, 0);
  assert.equal(r.log.finish, null);
});

await t("cancelled between calls: no further call, no finish, and nothing after what was saved", async () => {
  const r = rig({ slots: SL, maxSlots: 4, liveAfter: 2 });
  const out = await r.run();
  assert.equal(out.cancelled, true);
  assert.equal(r.log.calls.length, 2, "the second call was already in flight when the cancel landed");
  assert.equal(r.log.saves.length, 1, "only the first batch, saved before the cancel, was written");
  assert.equal(r.log.finish, null);
});

await t("a cancelled run is not handed over to a fresh worker", async () => {
  const r = rig({ slots: SL, maxSlots: 4, tick: 40_000, budgetMs: 50_000 });
  // After the first batch the budget is spent and a handover is due; the run is
  // cancelled by then, so it must not start another worker.
  const real = r.deps.store.saveCards;
  r.deps.store.saveCards = async (cs) => { const out = await real(cs); r.live.cancelled = true; return out; };
  const out = await r.run();
  assert.equal(out.cancelled, true);
  assert.equal(r.log.handovers.length, 0);
  assert.equal(r.log.finish, null);
});

await t("the retry sweep is stopped too", async () => {
  // Every first-pass answer is omitted, so the sweep runs; cancel before it asks.
  let n = 0;
  const r = rig({ slots: SL.slice(0, 4), behave: () => "omit" });
  const real = r.deps.ask;
  r.deps.ask = async (s, u, m) => { n += 1; const out = await real(s, u, m); if (n === 1) r.live.cancelled = true; return out; };
  const out = await r.run();
  assert.equal(out.cancelled, true);
  assert.ok(r.log.calls.length <= 2);
  assert.equal(r.log.finish, null);
});

await t("a run that is NOT cancelled finishes exactly as before, and asks isLive around every call", async () => {
  const r = rig({ slots: SL, maxSlots: 4 });
  const out = await r.run();
  assert.equal(out.cancelled, undefined);
  assert.equal(r.log.finish?.status, "ready");
  assert.ok(r.live.checks >= r.log.calls.length * 2, `${r.live.checks} checks for ${r.log.calls.length} calls`);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

import assert from "node:assert/strict";
import {
  allocateSlots, finishState, inFlightPosition, IN_FLIGHT_BASE, planPositions, groupSlots, matchEvidence,
  questionsPrompt, quizCapacity, renderSlots, resolveQuestions, shuffled,
  slotHeading, slotsThatFit, replyShape, EVIDENCE_MAX,
} from "./quiz.ts";

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  ", name); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message); fail++; }
}

const mkChunks = (n, page = (i) => Math.floor(i / 2) + 1) =>
  Array.from({ length: n }, (_, i) => ({
    id: `c${String(i + 1).padStart(3, "0")}`, page: page(i),
    text: `Chunk ${i + 1} says that outputs are what you produce and outcomes are what changes for people.`,
  }));

console.log("dividing the document");
t("slices are contiguous, cover every chunk once, in order", () => {
  const chunks = mkChunks(12);
  const slots = allocateSlots(chunks, 5, "multiple_choice", "medium", "seed");
  assert.equal(slots.length, 5);
  assert.deepEqual(slots.flatMap((s) => s.chunkIds), chunks.map((c) => c.id));
  assert.deepEqual(slots.map((s) => s.slot), [1, 2, 3, 4, 5]);
});
t("slice sizes differ by at most one", () => {
  for (const [n, count] of [[12, 5], [47, 20], [150, 15], [21, 10]]) {
    const sizes = allocateSlots(mkChunks(n), count, "mixed", "mixed", "s").map((s) => s.chunkIds.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${n}/${count}: ${sizes}`);
  }
});
t("the first slice starts at the start and the last ends at the end — no quiz from the first pages only", () => {
  const chunks = mkChunks(80);
  const slots = allocateSlots(chunks, 10, "mixed", "mixed", "s");
  assert.equal(slots[0].chunkIds[0], "c001");
  assert.equal(slots.at(-1).chunkIds.at(-1), "c080");
  const pages = (s) => s.chunkIds.map((id) => chunks.find((c) => c.id === id).page);
  assert.ok(Math.max(...pages(slots.at(-1))) > Math.max(...pages(slots[4])), "later slots must reach later pages");
});
t("never more slices than chunks", () => {
  const slots = allocateSlots(mkChunks(6), 20, "mixed", "mixed", "s");
  assert.equal(slots.length, 6);
  assert.ok(slots.every((s) => s.chunkIds.length === 1));
});
t("no chunks, no slots", () => assert.deepEqual(allocateSlots([], 5, "mixed", "mixed", "s"), []));
t("capacity is the chunk count", () => assert.equal(quizCapacity(mkChunks(9)), 9));

console.log("kinds and levels");
const count = (arr, v) => arr.filter((x) => x === v).length;
t("Mixed is 2 multiple choice to 1 true/false at every count the form offers", () => {
  for (const [n, mc] of [[5, 3], [10, 7], [15, 10], [20, 13]]) {
    const kinds = allocateSlots(mkChunks(40), n, "mixed", "medium", "s").map((s) => s.kind);
    assert.equal(count(kinds, "multiple_choice"), mc, `n=${n}`);
    assert.equal(count(kinds, "true_false"), n - mc, `n=${n}`);
  }
});
t("a single kind is every slot", () => {
  for (const type of ["multiple_choice", "true_false"]) {
    assert.ok(allocateSlots(mkChunks(20), 10, type, "easy", "s").every((s) => s.kind === type));
  }
});
t("Mixed level is balanced, remainder going medium then easy", () => {
  const levels = (n) => allocateSlots(mkChunks(40), n, "multiple_choice", "mixed", "s").map((s) => s.level);
  const tally = (a) => ["easy", "medium", "hard"].map((l) => count(a, l));
  assert.deepEqual(tally(levels(5)), [2, 2, 1]);
  assert.deepEqual(tally(levels(10)), [3, 4, 3]);
  assert.deepEqual(tally(levels(15)), [5, 5, 5]);
  assert.deepEqual(tally(levels(20)), [7, 7, 6]);
});
t("a fixed level is every slot", () => {
  assert.ok(allocateSlots(mkChunks(20), 10, "mixed", "hard", "s").every((s) => s.level === "hard"));
});
t("the same seed rebuilds identical slots, which a handover depends on", () => {
  const a = allocateSlots(mkChunks(40), 20, "mixed", "mixed", "run-1");
  const b = allocateSlots(mkChunks(40), 20, "mixed", "mixed", "run-1");
  assert.deepEqual(a, b);
  const c = allocateSlots(mkChunks(40), 20, "mixed", "mixed", "run-2");
  assert.notDeepEqual(a.map((s) => s.kind + s.level), c.map((s) => s.kind + s.level));
});
t("kind and level are independent: true/false is not the hard ones", () => {
  // Shuffling both from one seed applies the SAME permutation to each, and with
  // the multisets laid out as they are that puts six of the seven true/false on
  // "hard", every time. Independent seeds put about two there.
  for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
    const tf = allocateSlots(mkChunks(40), 20, "mixed", "mixed", seed).filter((s) => s.kind === "true_false");
    assert.equal(tf.length, 7);
    const hard = tf.filter((s) => s.level === "hard").length;
    assert.ok(hard <= 5, `seed ${seed}: ${hard} of 7 true/false are hard`);
  }
});

console.log("grouping slots into calls");
t("a group never passes the chunk cap, but always holds one slot", () => {
  const slots = allocateSlots(mkChunks(90), 10, "mixed", "mixed", "s"); // 9 chunks each
  assert.equal(slotsThatFit(slots, 0, 15), 1);
  assert.equal(slotsThatFit(slots, 0, 18), 2);
  assert.equal(slotsThatFit(slots, 0, 1), 1, "an oversized slot still gets a call");
});
t("a slot cap bounds a call even when the chunk cap would allow more, and always allows one", () => {
  const slots = allocateSlots(mkChunks(40), 20, "mixed", "mixed", "s"); // 2 chunks each
  assert.equal(slotsThatFit(slots, 0, 99, Infinity), 20);
  assert.equal(slotsThatFit(slots, 0, 99, 4), 4);
  assert.equal(slotsThatFit(slots, 0, 99, 1), 1);
  assert.equal(slotsThatFit(slots, 0, 99, 0), 1, "a cap of zero must not stall the run");
  assert.equal(slotsThatFit(slots, 0, 6, 4), 3, "the chunk cap still binds when it is the tighter one");
});
t("groups respect both caps, stay contiguous and cover every slot once", () => {
  const slots = allocateSlots(mkChunks(40), 20, "mixed", "mixed", "s");
  const groups = groupSlots(slots, 99, 4);
  assert.deepEqual(groups.map((g) => g.length), [4, 4, 4, 4, 4]);
  assert.deepEqual(groups.flat().map((s) => s.slot), slots.map((s) => s.slot));
});
t("replyShape counts a bare JSON reply", () => {
  assert.deepEqual(replyShape('{"a":1}'), { chars: 7, jsonChars: 7, before: 0, after: 0 });
});
t("replyShape counts prose before and after the JSON", () => {
  assert.deepEqual(replyShape('Sure.\n{"a":1}\nDone'), { chars: 18, jsonChars: 7, before: 6, after: 5 });
});
t("replyShape handles no JSON, an empty reply and a fence", () => {
  assert.deepEqual(replyShape("I cannot"), { chars: 8, jsonChars: 0, before: 8, after: 0 });
  assert.deepEqual(replyShape(""), { chars: 0, jsonChars: 0, before: 0, after: 0 });
  assert.deepEqual(replyShape('```json\n{"a":1}\n```'), { chars: 19, jsonChars: 7, before: 8, after: 4 });
});
t("replyShape returns only numbers, never any of the text", () => {
  const shape = replyShape('SECRET {"k":"SECRET"} SECRET');
  assert.ok(Object.values(shape).every((v) => typeof v === "number"));
  assert.doesNotMatch(JSON.stringify(shape), /SECRET/);
});
t("groups are contiguous and cover every slot once", () => {
  const slots = allocateSlots(mkChunks(150), 20, "mixed", "mixed", "s");
  const groups = groupSlots(slots, 15);
  assert.deepEqual(groups.flat().map((s) => s.slot), slots.map((s) => s.slot));
  assert.ok(groups.every((g) => g.reduce((n, s) => n + s.chunkIds.length, 0) <= 15 || g.length === 1));
});
t("shuffling is a permutation and stable per seed", () => {
  const a = shuffled([1, 2, 3, 4, 5, 6], "x");
  assert.deepEqual([...a].sort(), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(a, shuffled([1, 2, 3, 4, 5, 6], "x"));
});

console.log("the evidence rule");
const CHUNK = "An output is what you produce — 500 people trained.\nAn outcome is what changes for them, such as 340 still using the skill.";
t("an exact sentence matches as exact", () =>
  assert.equal(matchEvidence("An output is what you produce — 500 people trained.", CHUNK), "exact"));
t("a sentence the PDF broke across a line matches once whitespace is collapsed", () =>
  assert.equal(matchEvidence("500 people trained. An outcome is what changes for them", CHUNK), "whitespace"));
t("curly versus straight quotes and en versus em dashes match as typography", () => {
  assert.equal(matchEvidence("It’s “plain” text – really", "It's \"plain\" text - really"), "typography");
  assert.equal(matchEvidence("It's \"plain\" text - really", "It’s “plain” text – really"), "typography");
  assert.equal(matchEvidence("Wait… what", "Wait... what"), "typography");
});
t("the step recorded is the strictest that matched", () => {
  assert.equal(matchEvidence("such as 340 still using the skill.", CHUNK), "exact");
});
t("case differences and paraphrase do not match", () => {
  assert.equal(matchEvidence("an output is what you produce — 500 people trained.", CHUNK), null);
  assert.equal(matchEvidence("An output is what you make — 500 people trained.", CHUNK), null);
});
t("a trimmed-down or ellipsised quote does not match", () => {
  assert.equal(matchEvidence("An output is what you produce... 500 people trained.", CHUNK), null);
  assert.equal(matchEvidence("", CHUNK), null);
});

console.log("reading a reply");
const chunks = mkChunks(6);
chunks[0].text = "An output is what you produce, such as 500 people trained in a year.";
chunks[1].text = "An outcome is what changes for the people you produced it for.";
chunks[2].text = "Impact is the share of that change you can reasonably claim as yours.";
const slots = [
  { slot: 1, chunkIds: ["c001", "c002"], kind: "multiple_choice", level: "easy" },
  { slot: 2, chunkIds: ["c003", "c004"], kind: "true_false", level: "hard" },
];
const mc = (over = {}) => ({
  stem: "What is an output?", options: ["What you produce", "What changes", "A claim", "A target"], answer: 0,
  explanation: "An output is what you produce.", evidence: "An output is what you produce, such as 500 people trained", chunk_id: "c001", ...over,
});
const tf = (over = {}) => ({
  stem: "Impact is the share of change you can claim.", answer: true,
  explanation: "That is the definition.", evidence: "Impact is the share of that change you can reasonably claim as yours.", chunk_id: "c003", ...over,
});
const ask = (q1, q2) => ({ questions: [{ slot: 1, question: q1 }, { slot: 2, question: q2 }] });
const run = (reply) => resolveQuestions(reply, slots, chunks, "seed");

t("a valid multiple choice keeps the right answer wherever the shuffle puts it", () => {
  for (const seed of ["a", "b", "c", "d", "e"]) {
    const [o] = resolveQuestions(ask(mc(), null), slots, chunks, seed);
    const q = o.question;
    assert.deepEqual(q.options.map((x) => x.id), ["a", "b", "c", "d"]);
    assert.equal(q.options.find((x) => x.id === q.correct_option).text, "What you produce", `seed ${seed}`);
  }
});
t("options are shuffled, not left in the model's order", () => {
  const firsts = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map((seed) =>
    resolveQuestions(ask(mc(), null), slots, chunks, seed)[0].question.options[0].text));
  assert.ok(firsts.size > 1);
});
t("the page comes from the chunk, never from the model", () => {
  const [o] = run(ask(mc({ page: 99, cite: { page: 99 } }), null));
  assert.equal(o.question.cite.page, chunks[0].page);
});
t("kind and level come from the slot, whatever the reply claims", () => {
  const [, o] = run(ask(null, tf({ kind: "multiple_choice", level: "easy", options: ["x", "y", "z", "w"] })));
  assert.equal(o.question.kind, "true_false");
  assert.equal(o.question.level, "hard");
});
t("a valid true/false", () => {
  const [, o] = run(ask(null, tf()));
  assert.deepEqual(o.question.options.map((x) => x.id), ["true", "false"]);
  assert.equal(o.question.correct_option, "true");
  assert.equal(run(ask(null, tf({ answer: false })))[1].question.correct_option, "false");
});
t("the evidence step that let a match through is recorded", () => {
  assert.equal(run(ask(mc(), null))[0].question.evidence_match, "exact");
  const broken = chunks.map((c) => ({ ...c }));
  broken[0].text = "An output is what you produce,\nsuch as 500 people trained in a year.";
  const [o] = resolveQuestions(ask(mc(), null), slots, broken, "s");
  assert.equal(o.question.evidence_match, "whitespace");
});
t("a question citing another slot's chunk is rejected, not credited", () => {
  const [o] = run(ask(mc({ chunk_id: "c003", evidence: "Impact is the share of that change you can reasonably claim as yours." }), null));
  assert.equal(o.rejected, "unknown_chunk");
});
t("an invented chunk id is rejected", () => assert.equal(run(ask(mc({ chunk_id: "c999" }), null))[0].rejected, "unknown_chunk"));
t("evidence not in the chunk is rejected", () =>
  assert.equal(run(ask(mc({ evidence: "Outputs are produced by organisations that fund them." }), null))[0].rejected, "evidence_not_found"));
t("evidence outside 25..300 characters is rejected", () => {
  assert.equal(run(ask(mc({ evidence: "An output is what" }), null))[0].rejected, "evidence_length");
  assert.equal(run(ask(mc({ evidence: "x".repeat(EVIDENCE_MAX + 1) }), null))[0].rejected, "evidence_length");
  assert.equal(run(ask(mc({ evidence: undefined }), null))[0].rejected, "evidence_length");
});
t("every malformed multiple choice is rejected for the right reason", () => {
  const r = (over) => run(ask(mc(over), null))[0].rejected;
  assert.equal(r({ stem: "  " }), "bad_stem");
  assert.equal(r({ options: ["a", "b", "c"] }), "bad_options");
  assert.equal(r({ options: ["a", "b", "c", "d", "e"] }), "bad_options");
  assert.equal(r({ options: ["a", "b", "c", ""] }), "bad_options");
  assert.equal(r({ options: ["Same", "same", "c", "d"] }), "bad_options");
  assert.equal(r({ answer: 4 }), "bad_answer");
  assert.equal(r({ answer: "0" }), "bad_answer");
  assert.equal(r({ answer: true }), "bad_answer");
  assert.equal(r({ explanation: "" }), "bad_explanation");
});
t("a true/false answer must be a real boolean", () => {
  assert.equal(run(ask(null, tf({ answer: "true" })))[1].rejected, "bad_answer");
  assert.equal(run(ask(null, tf({ answer: 1 })))[1].rejected, "bad_answer");
});
t("an explicit null is an answer with nothing accepted", () => {
  const [a] = run(ask(null, null));
  assert.deepEqual([a.answered, a.rejected, a.question], [true, "declined", undefined]);
});
t("a slot the model never mentioned is NOT answered", () => {
  const out = run({ questions: [{ slot: 1, question: mc() }] });
  assert.equal(out[0].answered, true);
  assert.equal(out[1].answered, false);
});
t("unasked slot numbers are ignored and a repeated slot takes its first entry", () => {
  const out = run({ questions: [{ slot: 9, question: mc() }, { slot: 1, question: mc() }, { slot: 1, question: null }] });
  assert.equal(out.length, 2);
  assert.ok(out[0].question);
});
t("a malformed reply answers nothing instead of throwing", () => {
  for (const bad of [{}, { questions: "x" }, { questions: [null, 3, "z"] }]) {
    assert.deepEqual(run(bad).map((o) => o.answered), [false, false]);
  }
});

console.log("finishing");
/** A table that refuses a duplicate position at every single step, like the real one. */
function apply(rows, plan) {
  const table = new Map(rows.map((r) => [r.id, r.position]));
  for (const u of plan) {
    for (const [id, pos] of table) {
      assert.ok(!(id !== u.id && pos === u.position), `step ${JSON.stringify(u)} collides with ${id} at ${pos}`);
    }
    table.set(u.id, u.position);
  }
  return table;
}
const orderBySlot = (rows, table) => [...rows].sort((a, b) => a.slot - b.slot).map((r) => table.get(r.id));

t("a run with gaps is renumbered 1..N in slot order, without a collision at any step", () => {
  const rows = [
    { id: "e", slot: 9, position: inFlightPosition(9) }, { id: "a", slot: 1, position: inFlightPosition(1) },
    { id: "c", slot: 5, position: inFlightPosition(5) },
  ];
  const table = apply(rows, planPositions(rows));
  assert.deepEqual(orderBySlot(rows, table), [1, 2, 3]);
});
t("a RESUME: slots written later slot in between the compacted ones, in slot order, without a collision", () => {
  // slots 1, 2, 4 were compacted to 1, 2, 3; the resume wrote slots 3 and 5
  // in flight. This is the case the first design dropped silently.
  const rows = [
    { id: "s1", slot: 1, position: 1 }, { id: "s2", slot: 2, position: 2 }, { id: "s4", slot: 4, position: 3 },
    { id: "s3", slot: 3, position: inFlightPosition(3) }, { id: "s5", slot: 5, position: inFlightPosition(5) },
  ];
  const table = apply(rows, planPositions(rows));
  assert.deepEqual(orderBySlot(rows, table), [1, 2, 3, 4, 5]);
  assert.equal(table.get("s3"), 3, "the resumed slot sits where the document puts it");
  assert.equal(table.get("s4"), 4, "and the one after it moved down the order");
});
t("already numbered 1..N in slot order needs no updates", () => {
  assert.deepEqual(planPositions([{ id: "a", slot: 1, position: 1 }, { id: "b", slot: 2, position: 2 }]), []);
  assert.deepEqual(planPositions([]), []);
});
t("whatever mix of compacted and in-flight rows, the plan never collides and ends 1..N in slot order", () => {
  let seed = 12345;
  const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let trial = 0; trial < 300; trial++) {
    const n = 1 + Math.floor(rand() * 20);
    const slots = Array.from({ length: n }, (_, i) => i + 1).filter(() => rand() < 0.7);
    if (slots.length === 0) continue;
    // some rows were compacted earlier (1..k in slot order), the rest are in flight
    const k = Math.floor(rand() * (slots.length + 1));
    const rows = slots.map((slot, i) => ({
      id: `r${slot}`, slot, position: i < k ? i + 1 : inFlightPosition(slot),
    }));
    // an arbitrary order of rows must not matter
    rows.sort(() => rand() - 0.5);
    const table = apply(rows, planPositions(rows));
    assert.deepEqual(orderBySlot(rows, table), slots.map((_, i) => i + 1), `trial ${trial}`);
  }
});
t("in-flight positions sit above any real position", () => {
  assert.ok(inFlightPosition(1) > 1000 && inFlightPosition(20) >= IN_FLIGHT_BASE);
  assert.notEqual(inFlightPosition(3), 3);
});
t("complete is ready", () =>
  assert.deepEqual(finishState({ requested: 10, slotCount: 10, delivered: 10, stoppedCode: null }), { status: "ready", errorCode: null }));
t("a slot lost to the evidence check makes the quiz partial, never ready", () =>
  assert.deepEqual(finishState({ requested: 10, slotCount: 10, delivered: 9, stoppedCode: null }), { status: "partial", errorCode: "questions_not_written" }));
t("the API stopping the run is the reason, ahead of anything else", () =>
  assert.deepEqual(finishState({ requested: 10, slotCount: 10, delivered: 4, stoppedCode: "no_credit" }), { status: "partial", errorCode: "no_credit" }));
t("nothing delivered is a failure with the reason", () => {
  assert.deepEqual(finishState({ requested: 5, slotCount: 5, delivered: 0, stoppedCode: null }), { status: "failed", errorCode: "no_valid_questions" });
  assert.deepEqual(finishState({ requested: 5, slotCount: 5, delivered: 0, stoppedCode: "no_credit" }), { status: "failed", errorCode: "no_credit" });
});
t("fewer slots than requested is recorded if it surfaces mid-run", () =>
  assert.deepEqual(finishState({ requested: 20, slotCount: 6, delivered: 6, stoppedCode: null }), { status: "partial", errorCode: "too_little_text" }));

console.log("prompts");
t("each slot's heading names its kind and level", () => {
  assert.equal(slotHeading(slots[0]), "=== Slot 1: multiple choice, easy ===");
  assert.equal(slotHeading(slots[1]), "=== Slot 2: true/false, hard ===");
});
t("a slot is rendered with its own chunks only", () => {
  const text = renderSlots([slots[1]], new Map(chunks.map((c) => [c.id, c])));
  assert.match(text, /\[c003\]/);
  assert.doesNotMatch(text, /\[c001\]/);
});
t("the retry prompt says why the first attempt failed; the first does not", () => {
  assert.match(questionsPrompt(true), /earlier pass wrote no valid question/);
  assert.doesNotMatch(questionsPrompt(false), /earlier pass/);
  assert.match(questionsPrompt(false), /word for word/);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

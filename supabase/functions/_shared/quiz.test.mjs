import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EMPTY_PAGE_MAX_CHARS } from "./citations.ts";
import {
  rejectedBy, reasonSentence, retryNote,
  allocateSlots, finishState, inFlightPosition, IN_FLIGHT_BASE, planPositions,
  questionsPrompt, quizCapacity, renderSlots, resolveQuestions, shuffled,
  slotHeading, replyShape,
} from "./quiz.ts";
import {
  hypotheticalMarker, isHypothetical, numbersNotInText, matchEvidence,
  EVIDENCE_MAX, EVIDENCE_MIN_WHOLE_LINE, isWholeLine, isWholeSentence, isStandalone,
} from "./evidence.ts";
import { askableChunks, groupSlots, slotsThatFit } from "./slots.ts";

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  ", name); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message); fail++; }
}

// Long enough to be askable: the floor is EMPTY_PAGE_MAX_CHARS (200), and a
// fixture shorter than that is a stub the quiz will, correctly, never slice.
const FILLER = " This passage goes on to describe how a venture can show that the change it claims to create is really happening for the people it serves, and what it would take to be believed.";
const mkChunks = (n, page = (i) => Math.floor(i / 2) + 1) =>
  Array.from({ length: n }, (_, i) => ({
    id: `c${String(i + 1).padStart(3, "0")}`, page: page(i),
    text: `Chunk ${i + 1} says that outputs are what you produce and outcomes are what changes for people.${FILLER}`,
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

console.log("the askable floor");
const stub = (id, page, n) => ({ id, page, text: "x".repeat(n) });
t("a chunk is askable only above 200 characters, trimmed; exactly 200 is a stub", () => {
  assert.equal(askableChunks([stub("a", 1, 200)]).length, 0);
  assert.equal(askableChunks([stub("a", 1, 201)]).length, 1);
  assert.equal(askableChunks([{ id: "a", page: 1, text: `   ${"x".repeat(150)}   ` }]).length, 0, "whitespace must not count");
});
t("capacity counts only the chunks that can carry a question", () => {
  const chunks = [...mkChunks(5), stub("s1", 6, 98), stub("s2", 6, 30)];
  assert.equal(quizCapacity(chunks), 5);
});
t("THE REAL CASE: thirteen askable chunks and a 98-character last page: capacity 13, and no slot ever holds the stub", () => {
  const chunks = [...mkChunks(13), stub("c014", 14, 98)];
  assert.equal(quizCapacity(chunks), 13);
  const slots = allocateSlots(chunks, 10, "mixed", "mixed", "s");
  assert.equal(slots.length, 10);
  assert.ok(slots.every((sl) => !sl.chunkIds.includes("c014")), "the stub was sliced");
  assert.equal(slots.flatMap((sl) => sl.chunkIds).length, 13, "every askable chunk is still covered");
});
t("capacity never promises a slot allocateSlots will not cut, whatever mix of stubs and chunks", () => {
  let seed = 4242;
  const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let trial = 0; trial < 200; trial++) {
    const n = Math.floor(rand() * 30);
    const chunks = Array.from({ length: n }, (_, i) => ({
      id: `c${i + 1}`, page: i + 1, text: "y".repeat(rand() < 0.3 ? Math.floor(rand() * 200) : 201 + Math.floor(rand() * 900)),
    }));
    for (const count of [5, 10, 15, 20]) {
      const slots = allocateSlots(chunks, count, "mixed", "mixed", "s");
      assert.equal(slots.length, Math.min(count, quizCapacity(chunks)), `trial ${trial} count ${count}`);
      assert.ok(slots.flatMap((sl) => sl.chunkIds).every((id) => askableChunks(chunks).some((c) => c.id === id)));
    }
  }
});
t("a document of nothing but stubs supports nothing", () => {
  const chunks = [stub("a", 1, 50), stub("b", 2, 120)];
  assert.equal(quizCapacity(chunks), 0);
  assert.deepEqual(allocateSlots(chunks, 5, "mixed", "mixed", "s"), []);
});
t("the floor is the summary's: defined once, in citations, and imported by the summary", () => {
  assert.equal(EMPTY_PAGE_MAX_CHARS, 200);
  const summary = readFileSync(new URL("../generate-summary/index.ts", import.meta.url), "utf8");
  assert.doesNotMatch(summary, /(const|let) EMPTY_PAGE_MAX_CHARS/, "the summary has its own copy again");
  assert.match(summary, /EMPTY_PAGE_MAX_CHARS,\n\s*groupSweepPages/);
  const quiz = readFileSync(new URL("./quiz.ts", import.meta.url), "utf8");
  assert.doesNotMatch(quiz, /(const|let) (EMPTY_PAGE_MAX_CHARS|MIN_ASKABLE)\w* =/, "the quiz has its own floor");
});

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
  assert.equal(run(ask(mc(), null))[0].question.evidence[0].match, "exact");
  const broken = chunks.map((c) => ({ ...c }));
  broken[0].text = "An output is what you produce,\nsuch as 500 people trained in a year.";
  const [o] = resolveQuestions(ask(mc(), null), slots, broken, "s");
  assert.equal(o.question.evidence[0].match, "whitespace");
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
  assert.equal(run(ask(mc({ evidence: undefined }), null))[0].rejected, "evidence_count");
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

console.log("the answer must be in the text");
// The chunk behind the question that broke the rule. Reconstructed from the
// real reply's own premise sentence; the answer, 240, is nowhere in it.
const SCREENS_CHUNK = { id: "c050", page: 11, text: "The design is finished. There are 113 screens per theme and two themes, 226 screens in all, and dark mode is built from the same tokens as light, screen for screen." };
const screensSlot = { slot: 7, chunkIds: ["c050"], kind: "multiple_choice", level: "hard" };
const q7 = (over = {}) => ({ questions: [{ slot: 7, question: {
  stem: "The text states there are 113 screens per theme, 2 themes, and 226 screens total, with dark mode built from the same tokens as light, screen for screen. If the light theme instead had 120 screens, how many total screens would exist across both themes under this same mirroring pattern?",
  options: ["226", "233", "240", "246"], answer: 2,
  explanation: "Mirrored across two themes, 120 screens per theme gives 240.",
  evidence: "There are 113 screens per theme and two themes, 226 screens in all", chunk_id: "c050", ...over } }] });
const resolve7 = (reply) => resolveQuestions(reply, [screensSlot], [SCREENS_CHUNK], "seed")[0];

t("THE REAL QUESTION 7 is rejected: a hypothetical whose answer the page does not contain", () => {
  assert.equal(resolve7(q7()).rejected, "hypothetical");
  assert.equal(resolve7(q7()).question, undefined);
});
t("the same question WITHOUT the telltale phrasing is still rejected: 240 is not in the cited chunk", () => {
  const o = resolve7(q7({ stem: "With 120 screens per theme across both themes, how many screens exist in total?" }));
  assert.equal(o.rejected, "numbers_not_in_text");
});
t("a correct answer that IS in the chunk is accepted, and the page it cites is the page it came from", () => {
  const o = resolve7(q7({ stem: "According to the text, how many screens are there in all, across both themes?", options: ["113", "226", "240", "339"], answer: 1 }));
  assert.ok(o.question, JSON.stringify(o));
  assert.equal(o.question.cite.page, 11);
});
t("a WRONG option may carry any number: only the correct answer has to be in the text", () => {
  const o = resolve7(q7({ stem: "According to the text, how many screens are there per theme?", options: ["113", "120", "240", "999"], answer: 0 }));
  assert.ok(o.question);
});
t("a number in the STEM that the text never gives is an invented premise, even when the answer is in the text", () => {
  const o = resolve7(q7({ stem: "A reader counts 500 screens in a prototype. According to the text, how many themes are there?", options: ["one", "two", "three", "four"], answer: 1 }));
  assert.equal(o.rejected, "numbers_not_in_text");
});
t("a TRUE statement with an invented number is rejected", () => {
  const slot = { ...screensSlot, kind: "true_false" };
  const o = resolveQuestions({ questions: [{ slot: 7, question: { stem: "The design has 300 screens per theme.", answer: true, explanation: "e", evidence: "There are 113 screens per theme and two themes, 226 screens in all", chunk_id: "c050" } }] }, [slot], [SCREENS_CHUNK], "seed")[0];
  assert.equal(o.rejected, "numbers_not_in_text");
});
t("a FALSE statement is allowed to alter a number: that is what makes it false", () => {
  const slot = { ...screensSlot, kind: "true_false" };
  const o = resolveQuestions({ questions: [{ slot: 7, question: { stem: "The design has 120 screens per theme.", answer: false, explanation: "It has 113.", evidence: "There are 113 screens per theme and two themes, 226 screens in all", chunk_id: "c050" } }] }, [slot], [SCREENS_CHUNK], "seed")[0];
  assert.ok(o.question, JSON.stringify(o));
  assert.equal(o.question.correct_option, "false");
});
t("small numbers written as words in the text support the digits in the question", () => {
  assert.deepEqual(numbersNotInText(["the 3 steps"], "There are three steps in the plan."), []);
  assert.deepEqual(numbersNotInText(["the 1st group"], "The first group is students."), []);
  assert.deepEqual(numbersNotInText(["the 7 steps"], "There are three steps in the plan."), ["7"]);
});
t("thousands separators and decimals compare as the numbers they are", () => {
  assert.deepEqual(numbersNotInText(["1200 books"], "A programme reports 1,200 books."), []);
  assert.deepEqual(numbersNotInText(["3.5 points"], "scores rose 3.5 points"), []);
  assert.deepEqual(numbersNotInText(["4 points"], "scores rose 3.5 points"), ["4"]);
  assert.deepEqual(numbersNotInText(["34 percent"], "34% of people"), []);
});
t("text with no digits is never blocked by this check", () => {
  assert.deepEqual(numbersNotInText(["Give up quietly", "What is an output?"], "Most people give up quietly."), []);
});
t("unmistakable hypothetical phrasings are caught", () => {
  for (const stem of [
    "Suppose the venture doubled its output. What changes?",
    "Imagine a funder reads this. What do they see?",
    "Hypothetically, how would outcomes change?",
    "What if no one measured the outcome?",
    "If the light theme instead had 120 screens, how many exist in total?",
  ]) assert.equal(isHypothetical(stem), true, stem);
});
t("ordinary questions that merely contain 'if' or 'instead' are NOT caught", () => {
  for (const stem of [
    "According to the text, what happens if a recording fails?",
    "What does the text show instead of a spinner?",
    "Instead of a spinner, what does a failed upload get?",
    "According to the text, which error state is shown if the mic is pointed the wrong way?",
  ]) assert.equal(isHypothetical(stem), false, stem);
});
t("the prompt now says the answer must be in the text, and difficulty means harder to find or assemble", () => {
  const p = questionsPrompt(false);
  assert.match(p, /THE ANSWER MUST BE IN THE TEXT/);
  assert.match(p, /no\s+hypotheticals/);
  assert.match(p, /never whether it\s+is there/);
  for (const level of ["easy ", "medium", "hard  "]) assert.ok(p.includes(level), level);
  assert.match(p, /spread across two or more things the chunk says/);
});
t("the old wording that invited the hypothetical is gone, from both prompts", () => {
  for (const retry of [false, true]) {
    assert.doesNotMatch(questionsPrompt(retry), /apply or tell apart ideas\s+in a new case/);
    assert.doesNotMatch(questionsPrompt(retry), /in a new case/);
  }
});

console.log("why a slot was lost");
// One slot, one chunk. Each case breaks exactly one rule and reads off what the
// outcome says about it. `detail` is the offending VALUE in a form safe to log.
const WHY_CHUNK = { id: "c050", page: 11, text: "The design is finished. There are 113 screens per theme and two themes, 226 screens in all, and dark mode is built from the same tokens as light, screen for screen." };
const whySlot = { slot: 7, chunkIds: ["c050"], kind: "multiple_choice", level: "easy" };
const goodMc = (over = {}) => ({ stem: "According to the text, how many screens are there in all?", options: ["113", "226", "300", "339"], answer: 1, explanation: "It says so.", evidence: "There are 113 screens per theme and two themes, 226 screens in all", chunk_id: "c050", ...over });
const why = (q, slot = whySlot) => resolveQuestions({ questions: [{ slot: slot.slot, question: q }] }, [slot], [WHY_CHUNK], "seed")[0];

t("every rejection names its reason AND the offending value, in a form safe to log", () => {
  const cases = [
    [goodMc({ stem: "   " }), "bad_stem", /empty stem/],
    [goodMc({ stem: "Suppose the venture doubled. What changes?" }), "hypothetical", /matched "suppose \/ imagine \/ hypothetical"/],
    [goodMc({ options: "nope" }), "bad_options", /options is string/],
    [goodMc({ options: ["a", "b", "c"] }), "bad_options", /3 options, needs 4/],
    [goodMc({ options: ["a", "b", "c", ""] }), "bad_options", /blank option/],
    [goodMc({ options: ["Same", "same", "c", "d"] }), "bad_options", /duplicate options/],
    [goodMc({ answer: 7 }), "bad_answer", /answer 7 \(number\), needs 0-3/],
    [goodMc({ explanation: "" }), "bad_explanation", /empty explanation/],
    [goodMc({ chunk_id: "c999" }), "unknown_chunk", /chunk_id c999 is not one of this slot's chunks/],
    [goodMc({ evidence: "too short" }), "evidence_length", /9 chars, needs 25-300/],
    [goodMc({ evidence: "This sentence is nowhere in the chunk at all, however long it is." }), "evidence_not_found", /\d+ chars, not in the chunk after exact, whitespace and typography/],
    [goodMc({ stem: "How many screens, if 500 were built?", options: ["113", "226", "300", "500"], answer: 3 }), "numbers_not_in_text", /numbers \[500\] not in the chunk; it gives \d+ number\(s\)/],
  ];
  for (const [q, reason, detail] of cases) {
    const o = why(q);
    assert.equal(o.rejected, reason, JSON.stringify(q).slice(0, 80));
    assert.match(o.detail, detail, reason);
  }
});
t("a true/false answer of the wrong type says what it was", () => {
  const tfSlot = { ...whySlot, kind: "true_false" };
  const o = why({ stem: "The design has 113 screens per theme.", answer: "yes", explanation: "e", evidence: "There are 113 screens per theme and two themes, 226 screens in all", chunk_id: "c050" }, tfSlot);
  assert.equal(o.rejected, "bad_answer");
  assert.match(o.detail, /answer yes \(string\), needs true or false/);
});
t("the offending numbers are returned as values, and only those", () => {
  const o = why(goodMc({ stem: "Of 500 screens and 113 per theme, how many in all?", options: ["226", "300", "339", "400"], answer: 0 }));
  assert.deepEqual(o.values, ["500"]);
});
t("NO rejection detail ever contains the question's words, the evidence or the chunk's text", () => {
  const stem = "Zebra platypus quokka stem words";
  const evidence = "Zebra platypus quokka evidence sentence that is nowhere in the chunk text";
  for (const q of [goodMc({ stem: `Suppose ${stem}` }), goodMc({ stem, evidence }), goodMc({ stem: `${stem} 500`, options: ["113", "226", "300", "500"], answer: 3 }), goodMc({ stem, options: ["Zebra", "Zebra", "c", "d"] })]) {
    const o = why(q);
    assert.ok(o.rejected, "should be rejected");
    assert.doesNotMatch(o.detail ?? "", /zebra|platypus|quokka|design is finished|screens per theme/i);
  }
});
t("the hypothetical check returns WHICH phrasing matched, never the stem", () => {
  assert.equal(hypotheticalMarker("What if no one measured it?"), "what if");
  assert.equal(hypotheticalMarker("Imagine a funder reads this."), "suppose / imagine / hypothetical");
  assert.equal(hypotheticalMarker("If the theme instead had 120 screens, how many?"), "if … instead");
  assert.equal(hypotheticalMarker("According to the text, what happens if a recording fails?"), null);
  assert.equal(isHypothetical("What if no one measured it?"), true);
});
t("a rejection is attributed: the model declining is the model's, every other reason is ours", () => {
  assert.equal(rejectedBy("declined"), "model");
  for (const r of ["bad_stem", "hypothetical", "bad_options", "bad_answer", "bad_explanation", "unknown_chunk", "evidence_length", "evidence_not_found", "numbers_not_in_text", "not_stored"]) {
    assert.equal(rejectedBy(r), "check", r);
  }
});
t("every reason has a sentence the model can act on, and the numbers one names them", () => {
  for (const r of ["declined", "bad_stem", "hypothetical", "bad_options", "bad_answer", "bad_explanation", "unknown_chunk", "evidence_length", "evidence_not_found", "numbers_not_in_text"]) {
    assert.ok(reasonSentence(r).length > 20, r);
  }
  assert.match(reasonSentence("numbers_not_in_text", ["240"]), /number 240 is not written in the chunk/);
  assert.match(reasonSentence("numbers_not_in_text", ["240", "120"]), /numbers 240, 120 are not written in the chunk/);
});
t("the retry prompt carries each slot's own reason, and only the retry does", () => {
  const notes = [retryNote(3, "numbers_not_in_text", ["999"]), retryNote(5, "declined")];
  const retry = questionsPrompt(true, notes);
  assert.match(retry, /Why each slot was rejected:/);
  assert.match(retry, /- Slot 3: the number 999 is not written in the chunk/);
  assert.match(retry, /- Slot 5: you answered that nothing could be asked/);
  assert.doesNotMatch(questionsPrompt(false, notes), /Why each slot was rejected/, "the first attempt must not be told about a failure that has not happened");
  assert.doesNotMatch(questionsPrompt(true, []), /Why each slot was rejected/);
  assert.doesNotMatch(questionsPrompt(true), /Why each slot was rejected/);
});

console.log("evidence is a list of one to three sentences");
const E1 = "An output is what you produce, such as 500 people trained in a year.";
const E2 = "An outcome is what changes for the people you produced it for.";
const E3 = "Impact is the share of that change you can reasonably claim as yours.";
const ELSEWHERE = "A separate sentence that lives only in the second chunk of this slot.";
// All three sentences sit in the CITED chunk (c001); a fourth lives in c002.
const multiChunks = chunks.map((c) => ({ ...c }));
multiChunks[0].text = `${E1} ${E2} ${E3}`;
multiChunks[1].text = ELSEWHERE;
const multi = (evidence) =>
  resolveQuestions({ questions: [{ slot: 1, question: mc({ evidence }) }, { slot: 2, question: null }] }, slots, multiChunks, "seed")[0];
t("one sentence as a list, two, and three are all accepted, each with its own match step", () => {
  for (const ev of [[E1], [E1, E2], [E1, E2, E3]]) {
    const o = multi(ev);
    assert.ok(o.question, JSON.stringify(ev));
    assert.deepEqual(o.question.evidence.map((e) => e.text), ev);
    assert.ok(o.question.evidence.every((e) => e.match === "exact"));
  }
});
t("a bare string is accepted as a list of one, so the old reply shape is not penalised", () => {
  assert.deepEqual(multi(E1).question.evidence, [{ text: E1, match: "exact" }]);
});
t("four sentences, or none, is evidence_count, and says how many", () => {
  assert.equal(multi([E1, E2, E3, E1 + "!"]).rejected, "evidence_count");
  assert.match(multi([E1, E2, E3, E1 + "!"]).detail, /4 evidence sentence\(s\), needs 1-3/);
  assert.equal(multi([]).rejected, "evidence_count");
  assert.equal(multi([E1, E1, E1]).rejected, undefined, "the same sentence three times is one sentence, and fine");
});
t("exact duplicates collapse to one sentence", () => {
  assert.equal(multi([E1, E1]).question.evidence.length, 1);
});
t("EVERY sentence is checked: one that is not in the chunk rejects the question, and the detail says which", () => {
  const o = multi([E1, "Outputs are produced by organisations that fund them, as a rule."]);
  assert.equal(o.rejected, "evidence_not_found");
  assert.match(o.detail, /^evidence\[2\] \d+ chars, not in the chunk/);
});
t("every sentence must be 25-300 characters, and the detail says which one is not", () => {
  const o = multi([E1, "too short"]);
  assert.equal(o.rejected, "evidence_length");
  assert.match(o.detail, /^evidence\[2\] 9 chars, needs 25-300/);
});
t("a sentence cited from a DIFFERENT chunk than the one cited does not count", () => {
  // ELSEWHERE is in c002, a chunk of this slot, but the question cites c001.
  assert.equal(multi([E1, ELSEWHERE]).rejected, "evidence_not_found");
});
t("a hard answer assembled from several statements can now show all of them", () => {
  const o = multi([E1, E2]);
  assert.equal(o.question.evidence.length, 2, "the reader would see only half the support");
});
t("evidence is stored EXACTLY as it matched: line breaks kept, only the outer whitespace trimmed", () => {
  const broken = chunks.map((c) => ({ ...c }));
  broken[0].text = "An output is what you produce,\nsuch as 500 people trained in a year.";
  const o = resolveQuestions(ask(mc({ evidence: ["  An output is what you produce,\nsuch as 500 people trained  "] }), null), slots, broken, "s")[0];
  assert.equal(o.question.evidence[0].text, "An output is what you produce,\nsuch as 500 people trained");
  assert.equal(o.question.evidence[0].match, "exact", "the stored string must be the one that matched");
});
t("the prompt asks for one to three sentences and tells the model the reader will take them for the whole support", () => {
  const p = questionsPrompt(false);
  assert.match(p, /ONE TO THREE sentences/);
  assert.match(p, /EVERY statement it depends on/);
  assert.match(p, /"evidence": \[string\]/);
});

console.log("what was rejected is kept");
const rej = (q, slot = whySlot) => resolveQuestions({ questions: [{ slot: slot.slot, question: q }] }, [slot], [WHY_CHUNK], "seed")[0];
t("a rejected question carries what the model wrote: stem, the answer it called correct, its evidence, the chunk it cited", () => {
  const o = rej(goodMc({ stem: "How many screens, if 500 were built?", options: ["113", "226", "300", "500"], answer: 3, evidence: ["There are 113 screens per theme and two themes, 226 screens in all"] }));
  assert.equal(o.rejected, "numbers_not_in_text");
  assert.deepEqual(o.attempted, {
    stem: "How many screens, if 500 were built?",
    correct_answer: "500",
    evidence: ["There are 113 screens per theme and two themes, 226 screens in all"],
    chunk_id: "c050",
  });
});
t("a true/false rejection records the answer as True or False", () => {
  const tfSlot = { ...whySlot, kind: "true_false" };
  const o = rej({ stem: "The design has 300 screens per theme.", answer: true, explanation: "e", evidence: ["There are 113 screens per theme and two themes, 226 screens in all"], chunk_id: "c050" }, tfSlot);
  assert.equal(o.attempted.correct_answer, "True");
});
t("a model's declined has no question to keep", () => {
  const o = resolveQuestions({ questions: [{ slot: 7, question: null }] }, [whySlot], [WHY_CHUNK], "s")[0];
  assert.equal(o.rejected, "declined");
  assert.equal(o.attempted, undefined);
});
t("a malformed rejection is still captured without throwing", () => {
  const o = rej({ stem: "ok", options: "nope", answer: {}, evidence: [1, null, "text that is long enough to be kept as written"], chunk_id: 99 });
  assert.equal(o.rejected, "bad_options");
  assert.equal(o.attempted.correct_answer, null);
  assert.deepEqual(o.attempted.evidence, ["text that is long enough to be kept as written"]);
  assert.equal(o.attempted.chunk_id, null);
});
t("what is kept is bounded", () => {
  const o = rej(goodMc({ stem: "x".repeat(5000), explanation: "" }));
  assert.ok(o.attempted.stem.length <= 2000);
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

console.log("a short quote that is a whole line");
// The real lines of the real slot-8 chunk (run 5c3a594c, page 11), which lost a
// legitimate question to the 25-character floor, and slot 10's heading line.
const SLIDE = "T H E S TAT E O F T H E D E S I G N\nReady to build from\n113 screens, each theme\n2 themes, one token set\n226 screens in total\nThe type ramp, colour tokens and components are all documented,\nso a developer works from a specification instead of guessing. Dark mode is built from the same tokens as light, screen for screen. 11";
const slideSlot = { slot: 8, chunkIds: ["c060"], kind: "multiple_choice", level: "hard" };
const slideAsk = (evidence) => resolveQuestions({ questions: [{ slot: 8, question: {
  stem: "According to the document, how many screens are there in total?", options: ["113", "226", "339", "452"], answer: 1,
  explanation: "It says so.", evidence, chunk_id: "c060" } }] }, [slideSlot], [{ id: "c060", page: 11, text: SLIDE }], "seed")[0];
t("the three lines slot 8 was refused for are accepted", () => {
  const o = slideAsk(["113 screens, each theme", "2 themes, one token set", "226 screens in total"]);
  assert.equal(o.rejected, undefined, o.detail);
  assert.deepEqual(o.question.evidence.map((e) => [e.text, e.match]), [
    ["113 screens, each theme", "exact"], ["2 themes, one token set", "exact"], ["226 screens in total", "exact"]]);
});
t("a whole line is recognised exactly, after typography folding", () => {
  assert.equal(isWholeLine("226 screens in total", SLIDE), true);
  assert.equal(isWholeLine("Ready to build from", SLIDE), true);
  assert.equal(isWholeLine("It’s plain", "It's plain\nNext"), true);
});
t("part of a line, or two lines, is not a whole line", () => {
  assert.equal(isWholeLine("screens in total", SLIDE), false);
  assert.equal(isWholeLine("226 screens", SLIDE), false);
  assert.equal(isWholeLine("2 themes, one token set\n226 screens in total", SLIDE), false);
});
t("a short quote that is NOT a whole line is still refused: the floor stands mid-line", () => {
  const o = slideAsk(["screens in total"]);
  assert.equal(o.rejected, "evidence_length");
  assert.match(o.detail, /16 chars, needs 25-300/);
});
t("a whole line is still refused below the whole-line minimum", () => {
  assert.equal(EVIDENCE_MIN_WHOLE_LINE, 8);
  const o = resolveQuestions({ questions: [{ slot: 8, question: {
    stem: "What number is the page?", options: ["1", "2", "3", "4"], answer: 0, explanation: "x", evidence: "11", chunk_id: "c061" } }] },
    [{ ...slideSlot, chunkIds: ["c061"] }], [{ id: "c061", page: 11, text: "title\n11\nbody text" }], "seed")[0];
  assert.equal(o.rejected, "evidence_length");
});
t("the length ceiling is unchanged for a whole line", () => {
  const long = "x".repeat(EVIDENCE_MAX + 1);
  const o = resolveQuestions({ questions: [{ slot: 8, question: {
    stem: "What?", options: ["a", "b", "c", "d"], answer: 0, explanation: "x", evidence: long, chunk_id: "c062" } }] },
    [{ ...slideSlot, chunkIds: ["c062"] }], [{ id: "c062", page: 1, text: long }], "seed")[0];
  assert.equal(o.rejected, "evidence_length");
});
t("the four-sentence limit stands", () => {
  const o = slideAsk(["113 screens, each theme", "2 themes, one token set", "226 screens in total", "Ready to build from"]);
  assert.equal(o.rejected, "evidence_count");
});
t("a whole line the next line carries on in lower case is a wrap, and is refused", () => {
  const WRAP = "When a section doesn’t land there’s\nnobody to ask, and no way to check\nthey’ve understood it.\nA new paragraph starts here.";
  assert.equal(isWholeLine("When a section doesn’t land there’s", WRAP), false);
  assert.equal(isWholeLine("nobody to ask, and no way to check", WRAP), false);
  // The last line of the sentence is followed by a capital: a statement edge.
  assert.equal(isWholeLine("they’ve understood it.", WRAP), true);
  // A blank line after it is a paragraph break, not a continuation.
  assert.equal(isWholeLine("Heading line here", "Heading line here\n\nbody"), true);
  assert.equal(isWholeLine("Heading line here", "Heading line here\nbody continues"), false);
  // A digit or capital next line is not a continuation; the last line has none.
  assert.equal(isWholeLine("Heading line here", "Heading line here\n2 themes"), true);
  assert.equal(isWholeLine("Last line here", "first\nLast line here"), true);
});
t("the real slot-8 and slot-10 lines are still accepted by it", () => {
  for (const line of ["113 screens, each theme", "2 themes, one token set", "226 screens in total", "Ready to build from"]) {
    assert.equal(isWholeLine(line, SLIDE), true, line);
  }
  const NEXT = "W H AT H A P P E N S N E X T\nBuild it, then find out what’s wrong with it\n1\nBuild the core\nUpload, transcribe, generate, and the\nlibrary that holds it all together.";
  assert.equal(isWholeLine("Build the core", NEXT), true);
});
t("a wrapped short fragment is refused end to end, with the floor's reason", () => {
  const WR = "Intro line that is long enough to stand\nnobody to ask here\nand it carries on in lower case after this.";
  const o = resolveQuestions({ questions: [{ slot: 8, question: {
    stem: "Who is there to ask?", options: ["Nobody", "Everyone", "A tutor", "A friend"], answer: 0, explanation: "x", evidence: "nobody to ask here", chunk_id: "c063" } }] },
    [{ ...slideSlot, chunkIds: ["c063"] }], [{ id: "c063", page: 3, text: WR }], "seed")[0];
  assert.equal(o.rejected, "evidence_length");
});
t("the retry is told about the exception", () => {
  assert.match(reasonSentence("evidence_length"), /whole line or one whole sentence of the chunk/);
});

console.log("a short quote that is a whole sentence");
// Slot 1, page 1 of the real document (runs e9e49ff9 and fea01a92): the chunker
// welded three one-line statements into one line, and `No code yet.` (12
// characters, the exact support) was refused in both arms; in arm B it cost the slot.
const PAGE1 = "Grasp\nP R O D U C T O V E R V I E W · S E P T E M B E R 2 0 2 6\nLearn from anything. Check everything. Bring in a PDF, a recording, a video, a YouTube link. Or press record while someone is teaching\nyou. Grasp turns it into a summary, a quiz and flashcards, and every one of them still points\nback to the page it came from. Samuel Balogun · Product designer, Lagos, Nigeria\nDesign finished: 226 screens across light and dark. Two people have tested the prototype. No code yet.";
t("the real slot-1 sentence is a whole sentence, and is not a whole line", () => {
  assert.equal(isWholeSentence("No code yet.", PAGE1), true);
  assert.equal(isWholeLine("No code yet.", PAGE1), false);
  assert.equal(isStandalone("No code yet.", PAGE1), true);
});
t("neither way contains the other: a line with no terminal punctuation is not a sentence", () => {
  assert.equal(isWholeLine("226 screens in total", SLIDE), true);
  assert.equal(isWholeSentence("226 screens in total", SLIDE), false);
  assert.equal(isStandalone("226 screens in total", SLIDE), true);
});
t("a sentence in the middle of a chunk qualifies when a capital follows", () => {
  assert.equal(isWholeSentence("No code yet.", "Two people tested it. No code yet. Then more work."), true);
  assert.equal(isWholeSentence("No code yet.", "No code yet. Then more work."), true);
});
t("a sentence ending a short word is a boundary: 'it.' is not an abbreviation", () => {
  assert.equal(isWholeSentence("No code yet.", "He did it. No code yet."), true);
});
t("part of a sentence is refused: the start must be a boundary", () => {
  assert.equal(isWholeSentence("code yet.", PAGE1), false);
  assert.equal(isWholeSentence("Two people have tested.", PAGE1), false);
});
t("a quote the text carries on from is refused: the end must be a boundary", () => {
  assert.equal(isWholeSentence("No code.", "No code. yet more words follow here."), false);
  assert.equal(isWholeSentence("No code", "No code yet."), false);
  // A full stop inside a number is not a sentence end: the text goes straight on.
  assert.equal(isWholeSentence("Costs 3.", "Costs 3.5 dollars."), false);
});
t("terminal punctuation and a capital or digit are required", () => {
  assert.equal(isWholeSentence("Flashcards", "…assuring you it\ndid. Flashcards\nKeeps returning what you get wrong."), false);
  assert.equal(isWholeSentence("no code yet.", "Done. no code yet."), false);
  assert.equal(isWholeSentence("2 themes, one token set", "Done. 2 themes, one token set"), false);
  assert.equal(isWholeSentence("5 screens exist.", "Done. 5 screens exist."), true);
});
t("a sentence after an abbreviation or an initial is not a whole sentence", () => {
  assert.equal(isWholeSentence("Smith went home.", "We saw Dr. Smith went home."), false);
  assert.equal(isWholeSentence("Smith went home.", "Written by J. Smith went home."), false);
  assert.equal(isWholeSentence("Five were built.", "Cf. Fig. Five were built."), false);
  assert.equal(isWholeSentence("Smith went home.", "We saw him. Smith went home."), true);
});
t("a quote with a line break inside it is refused: that is a heading welded to a sentence", () => {
  assert.equal(isWholeSentence("Flashcards\nKeeps returning it.", "Flashcards\nKeeps returning it."), false);
  assert.equal(isWholeSentence("A short sentence.", "A short\nsentence."), false);
});
t("typography is folded, case is not", () => {
  assert.equal(isWholeSentence("It’s done.", "Ready. It's done."), true);
  assert.equal(isWholeSentence("it's done.", "Ready. It's done."), false);
});
t("end to end: slot 1 is accepted with the real sentences, and the floor still stands", () => {
  const slot1 = { slot: 1, chunkIds: ["c070"], kind: "multiple_choice", level: "hard" };
  const q = (evidence) => resolveQuestions({ questions: [{ slot: 1, question: {
    stem: "What is the state of the code?", options: ["None yet", "Finished", "In review", "Shipped"], answer: 0,
    explanation: "It says so.", evidence, chunk_id: "c070" } }] }, [slot1], [{ id: "c070", page: 1, text: PAGE1 }], "seed")[0];
  const ok = q(["Design finished: 226 screens across light and dark.", "No code yet."]);
  assert.equal(ok.rejected, undefined, ok.detail);
  assert.equal(ok.question.evidence[1].text, "No code yet.");
  assert.equal(q(["Design finished: 226 screens across light and dark.", "code yet."]).rejected, "evidence_length");
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

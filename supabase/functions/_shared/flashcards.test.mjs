import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  allocateSlots, flashcardCapacity, cardsPrompt, resolveCards, rejectedBy, reasonSentence, retryNote,
  finishState, renderSlots, slotHeading, COUNTS, QUESTION_MAX, ANSWER_MAX, EXPLANATION_MAX, REASON_MAX, shapeDetail,
} from "./flashcards.ts";

const FILLER = " This passage goes on to describe how a venture can show that the change it claims to create is really happening for the people it serves.";
const mk = (id, page, body) => ({ id, page, text: `${body}${FILLER}` });
const chunks = Array.from({ length: 12 }, (_, i) => mk(`c${String(i + 1).padStart(3, "0")}`, i + 1, `Chunk ${i + 1} explains that an output is what you produce and an outcome is what changes for people. It reports 500 people trained.`));
const stub = (id, n) => ({ id, page: 1, text: "x".repeat(n) });

const slotsOf = (n = 4) => allocateSlots(chunks, n);
const first = chunks[0];
const SENT = "Chunk 1 explains that an output is what you produce and an outcome is what changes for people.";
const good = (over = {}) => ({
  question: "What is an output?", answer: "What you produce.", explanation: "The text defines an output as what you produce.",
  evidence: [SENT], chunk_id: first.id, ...over,
});
const one = (card) => resolveCards({ cards: [{ slot: 1, card }] }, slotsOf(12).slice(0, 1), chunks)[0];

test("the counts are the quiz's", () => assert.deepEqual([...COUNTS], [5, 10, 15, 20]));

test("one slot per card, cut over equal contiguous slices, each owning its own chunks", () => {
  const slots = allocateSlots(chunks, 4);
  assert.deepEqual(slots.map((s) => s.slot), [1, 2, 3, 4]);
  assert.deepEqual(slots.map((s) => s.chunkIds.length), [3, 3, 3, 3]);
  assert.deepEqual(slots.flatMap((s) => s.chunkIds), chunks.map((c) => c.id), "every chunk once, in order");
});

test("a slot carries no kind and no level", () => {
  for (const s of allocateSlots(chunks, 5)) assert.deepEqual(Object.keys(s).sort(), ["chunkIds", "slot"]);
});

test("never more slots than askable chunks, and a stub is never sliced", () => {
  const withStubs = [...chunks.slice(0, 3), stub("s1", 50), stub("s2", 200)];
  assert.equal(flashcardCapacity(withStubs), 3);
  const slots = allocateSlots(withStubs, 10);
  assert.equal(slots.length, 3);
  assert.ok(slots.every((s) => !s.chunkIds.includes("s1") && !s.chunkIds.includes("s2")));
  assert.deepEqual(allocateSlots([stub("a", 10)], 5), []);
});

test("capacity is the quiz's: chunks with more than the summary's floor of text", () => {
  assert.equal(flashcardCapacity([stub("a", 200)]), 0);
  assert.equal(flashcardCapacity([stub("a", 201)]), 1);
  assert.equal(flashcardCapacity(chunks), 12);
});

test("a slot is shown as a heading and its own chunks only", () => {
  const slots = allocateSlots(chunks, 4);
  const text = renderSlots(slots.slice(0, 2), new Map(chunks.map((c) => [c.id, c])));
  assert.match(text, /=== Slot 1 ===\n\[c001\]/);
  assert.doesNotMatch(text, /\[c007\]/, "slot 3's chunk must not be shown with slots 1 and 2");
  assert.equal(slotHeading({ slot: 3, chunkIds: [] }), "=== Slot 3 ===");
});

test("the prompt: JSON shape, stand-alone question, answer in the text, no duplicates in a call, explanation may only restate", () => {
  const p = cardsPrompt(false);
  assert.match(p, /\{"cards": \[\{"slot": number, "card": <card> \| null, "reason": string\}\]\}/);
  assert.match(p, /When "card" is null, add "reason": one sentence saying why nothing could be\s+asked\. Leave "reason" out otherwise\./);
  assert.match(p, /The question stands on its own: it makes sense with the document closed/);
  assert.match(p, /THE ANSWER MUST BE IN THE TEXT/);
  // Repetition is forbidden WITHOUT licensing the null: null must mean one thing.
  assert.match(p, /If two slots would produce the same question, write a different question for\s+one of them from other material in its slot\. Do not return null to avoid a\s+repeat\. Return null only when a slot's text holds nothing worth a card at all\./);
  assert.doesNotMatch(p, /or return null for one/, "the line that licensed declining a duplicate is back");
  assert.doesNotMatch(p, /No two cards in this reply may ask the same thing/);
  // ONE statement of when null is allowed: two would be the ambiguity being removed.
  assert.equal((p.match(/return null/gi) ?? []).length, 2, "the null condition is stated more than once");
  assert.doesNotMatch(p, /return null for it/);
  assert.match(p, /It may only restate or connect what the\s+cited chunk says/);
  assert.match(p, /Add no fact, example, number or name the chunk does not\s+contain/);
  assert.match(p, /ONE TO THREE sentences copied word for word/);
  assert.doesNotMatch(p, /earlier pass/, "the first attempt is not told about a failure that has not happened");
});

test("the retry prompt says so, and carries each slot's own reason", () => {
  const p = cardsPrompt(true, [retryNote(2, "numbers_not_in_text", ["999"]), retryNote(6, "declined")]);
  assert.match(p, /An earlier pass wrote no valid card for these slots/);
  assert.match(p, /- Slot 2: the number 999 is not written in the chunk/);
  assert.match(p, /- Slot 6: you answered that nothing could be asked/);
});

test("a good card is accepted, trimmed, with the page taken from the cited chunk", () => {
  const o = one(good({ question: "  What is an output?  ", chunk_id: first.id }));
  assert.equal(o.card.question, "What is an output?");
  assert.equal(o.card.page, first.page);
  assert.equal(o.card.chunk_id, first.id);
  assert.deepEqual(o.card.evidence, [{ text: SENT, match: "exact" }]);
  assert.deepEqual(Object.keys(o.card).sort(), ["answer", "chunk_id", "evidence", "explanation", "page", "question", "slot"]);
});

test("the page is the chunk's even if the model claims another", () => {
  assert.equal(one(good({ page: 99, cite: { page: 99 } })).card.page, first.page);
});

test("a null card is the model declining, attributed to the model, and nothing is claimed about the page", () => {
  const o = resolveCards({ cards: [{ slot: 1, card: null }] }, slotsOf(12).slice(0, 1), chunks)[0];
  assert.deepEqual([o.answered, o.rejected, o.attempted], [true, "declined", undefined]);
  assert.equal(rejectedBy("declined"), "model");
});

test("silence is not an answer: a slot with no entry is unanswered", () => {
  const o = resolveCards({ cards: [] }, slotsOf(12).slice(0, 1), chunks)[0];
  assert.deepEqual([o.answered, o.card, o.rejected], [false, undefined, undefined]);
  assert.equal(resolveCards({}, slotsOf(12).slice(0, 1), chunks)[0].answered, false);
});

const reasons = (over) => one(good(over));
test("each check rejects, for its own reason, and every one is OUR check", () => {
  const cases = [
    [{ question: "  " }, "bad_question"],
    [{ answer: "" }, "bad_answer"],
    [{ explanation: "" }, "bad_explanation"],
    [{ question: "Suppose the venture doubled its output. What changes?" }, "hypothetical"],
    [{ question: "What if the venture had no outputs?" }, "hypothetical"],
    [{ question: "x".repeat(QUESTION_MAX + 1) }, "too_long"],
    [{ answer: "x".repeat(ANSWER_MAX + 1) }, "too_long"],
    [{ explanation: "x".repeat(EXPLANATION_MAX + 1) }, "too_long"],
    [{ chunk_id: "c999" }, "unknown_chunk"],
    [{ chunk_id: "c012" }, "unknown_chunk"], // another slot's chunk
    [{ evidence: [] }, "evidence_count"],
    [{ evidence: [SENT, "Another sentence copied from somewhere else in here.", "A third sentence, long enough to count.", "A fourth sentence, long enough to count."] }, "evidence_count"],
    [{ evidence: ["too short"] }, "evidence_length"],
    [{ evidence: ["This sentence is nowhere in the cited chunk, however long it is."] }, "evidence_not_found"],
    [{ answer: "999 people" }, "numbers_not_in_text"],
    [{ question: "Why were 999 people trained?" }, "numbers_not_in_text"],
  ];
  for (const [over, why] of cases) {
    const o = reasons(over);
    assert.equal(o.rejected, why, JSON.stringify(over).slice(0, 80));
    assert.equal(o.card, undefined);
    assert.ok(o.attempted, "a rejected card keeps what the model wrote");
    assert.equal(rejectedBy(why), "check");
  }
});

test("an answer or question number the chunk GIVES is fine, as digits or as a word", () => {
  assert.equal(reasons({ answer: "500 people trained." }).card?.slot, 1);
  assert.equal(reasons({ question: "How many people were trained: 500?" }).card?.slot, 1);
});

test("the numbers check names the offending number, never the card's words", () => {
  const o = reasons({ answer: "999 people" });
  assert.deepEqual(o.values, ["999"]);
  assert.match(o.detail, /numbers \[999\] not in the chunk/);
  assert.doesNotMatch(JSON.stringify([o.detail, o.rejected]), /people/);
});

test("evidence: a bare string is a list of one, exact duplicates collapse, up to three are kept", () => {
  assert.equal(reasons({ evidence: SENT }).card.evidence.length, 1);
  assert.equal(reasons({ evidence: [SENT, SENT] }).card.evidence.length, 1);
  // Up to three sentences are kept.
  const three = [SENT, "It reports 500 people trained." + " This passage goes on to describe how a venture can show", "This passage goes on to describe how a venture can show that the change it claims to create is really happening"];
  assert.equal(reasons({ evidence: three }).card?.evidence.length, 3);
});

test("a short evidence line that is a whole sentence of the chunk is allowed (the shared exception)", () => {
  const c = { id: "c001", page: 1, text: `Design finished. No code yet. Two people have tested the prototype. ${"Padding text goes here. ".repeat(20)}` };
  const o = resolveCards(
    { cards: [{ slot: 1, card: { ...good(), evidence: ["No code yet."], chunk_id: "c001", answer: "Not yet.", question: "Is there code?" } }] },
    [{ slot: 1, chunkIds: ["c001"] }],
    [c],
  )[0];
  assert.equal(o.card?.evidence[0].text, "No code yet.", o.rejected);
});

test("each slot is judged on its own chunks: a chunk from another slot is not credited", () => {
  const slots = allocateSlots(chunks, 4);
  const reply = { cards: slots.map((s) => ({ slot: s.slot, card: { ...good(), chunk_id: s.chunkIds[0] === "c001" ? "c004" : s.chunkIds[0] } })) };
  const out = resolveCards(reply, slots, chunks);
  assert.equal(out[0].rejected, "unknown_chunk");
});

test("duplicate slot entries: the first wins; entries for slots not asked about are ignored", () => {
  const reply = { cards: [{ slot: 1, card: good() }, { slot: 1, card: null }, { slot: 77, card: good() }] };
  const out = resolveCards(reply, slotsOf(12).slice(0, 1), chunks);
  assert.equal(out.length, 1);
  assert.ok(out[0].card);
});

test("the audit copy of a rejected card is bounded and never throws on junk", () => {
  const junk = { question: 5, answer: { a: 1 }, evidence: [1, null, "x".repeat(5000)], chunk_id: 7 };
  const o = one(junk);
  assert.equal(o.rejected, "bad_question");
  assert.equal(o.attempted.question, "");
  assert.ok(o.attempted.evidence.every((e) => e.length <= 2000));
  assert.equal(o.attempted.chunk_id, null);
});

test("every reason has a sentence the model can act on, and none contains a card's words", () => {
  for (const r of ["declined", "bad_question", "bad_answer", "bad_explanation", "too_long", "hypothetical", "unknown_chunk", "evidence_count", "evidence_length", "evidence_not_found", "numbers_not_in_text"]) {
    assert.ok(reasonSentence(r, ["999"]).length > 10, r);
  }
  assert.match(reasonSentence("numbers_not_in_text", ["999", "12"]), /numbers 999, 12 are not written/);
});

test("finishing is decided from counts alone, and a lost slot makes a partial set, never a short complete one", () => {
  assert.deepEqual(finishState({ requested: 10, slotCount: 10, delivered: 10, stoppedCode: null }), { status: "ready", errorCode: null });
  assert.deepEqual(finishState({ requested: 10, slotCount: 10, delivered: 9, stoppedCode: null }), { status: "partial", errorCode: "cards_not_written" });
  assert.deepEqual(finishState({ requested: 10, slotCount: 10, delivered: 0, stoppedCode: null }), { status: "failed", errorCode: "no_valid_cards" });
  assert.deepEqual(finishState({ requested: 10, slotCount: 10, delivered: 4, stoppedCode: "no_credit" }), { status: "partial", errorCode: "no_credit" });
  assert.deepEqual(finishState({ requested: 20, slotCount: 6, delivered: 6, stoppedCode: null }), { status: "partial", errorCode: "too_little_text" });
});

test("the checks are the shared ones: this module defines none of them", () => {
  const src = readFileSync(new URL("./flashcards.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /export (const|function) (matchEvidence|isStandalone|isWholeLine|numbersNotInText|hypotheticalMarker)\b/);
  assert.match(src, /from "\.\/evidence\.ts"/);
  assert.doesNotMatch(src, /import \{[^}]*(matchEvidence|isStandalone|numbersNotInText)[^}]*\} from "\.\/quiz\.ts"/);
});

test("the slicing is the shared one", () => {
  const src = readFileSync(new URL("./flashcards.ts", import.meta.url), "utf8");
  assert.match(src, /from "\.\/slots\.ts"/);
  assert.doesNotMatch(src, /const base = Math\.floor/, "the slicing loop was copied instead of imported");
});

test("a decline keeps what the model said: the reason, trimmed and clipped", () => {
  const slots = slotsOf(12).slice(0, 1);
  const o = resolveCards({ cards: [{ slot: 1, card: null, reason: "  This slot repeats the previous one.  " }] }, slots, chunks)[0];
  assert.deepEqual([o.rejected, o.modelReason], ["declined", "This slot repeats the previous one."]);
  const long = resolveCards({ cards: [{ slot: 1, card: null, reason: "x".repeat(REASON_MAX + 300) }] }, slots, chunks)[0];
  assert.equal(long.modelReason.length, REASON_MAX);
});

test("a decline with no usable reason has none: absent, blank or not a string", () => {
  const slots = slotsOf(12).slice(0, 1);
  for (const reason of [undefined, "", "   ", 7, { a: 1 }, null]) {
    const o = resolveCards({ cards: [{ slot: 1, card: null, ...(reason === undefined ? {} : { reason }) }] }, slots, chunks)[0];
    assert.equal(o.rejected, "declined");
    assert.equal(o.modelReason, undefined, String(JSON.stringify(reason)));
  }
});

test("only a decline carries a reason: a card the checks rejected, or accepted, does not", () => {
  assert.equal(one(good({ answer: "999 people" })).modelReason, undefined);
  const accepted = resolveCards({ cards: [{ slot: 1, card: good(), reason: "ignored" }] }, slotsOf(12).slice(0, 1), chunks)[0];
  assert.equal(accepted.modelReason, undefined);
  assert.ok(accepted.card);
});

console.log("never infer intent from the absence of structure");
const slot1 = () => slotsOf(12).slice(0, 1);
const entryOf = (entry) => resolveCards({ cards: [{ slot: 1, ...entry }] }, slot1(), chunks)[0];
const MARK = "PRIVATE-DOCUMENT-WORDS-8842";

test("only an explicit null is a decline", () => {
  const o = entryOf({ card: null });
  assert.deepEqual([o.answered, o.rejected], [true, "declined"]);
  assert.equal(rejectedBy("declined"), "model");
});

test("anything else that is not an object is a shape problem, never a decline", () => {
  const flat = { question: "What is an output?", answer: "What you produce.", explanation: "e", evidence: [SENT], chunk_id: first.id };
  const cases = {
    "missing key, fields flat": flat,
    "missing key, nothing else": {},
    "a JSON string": { card: JSON.stringify(good()) },
    "a plain string": { card: "What is an output? What you produce." },
    "an empty string": { card: "" },
    "a number": { card: 0 },
    "a boolean": { card: false },
    "an array": { card: [good()] },
    "flat, with a reason beside it": { ...flat, reason: "Nothing to ask here." },
    "a string card, with a reason beside it": { card: "text", reason: "Nothing to ask here." },
  };
  for (const [name, entry] of Object.entries(cases)) {
    const o = entryOf(entry);
    assert.equal(o.rejected, "bad_shape", name);
    assert.equal(o.answered, true, name);
    assert.equal(o.card, undefined, `${name}: a malformed entry must not be accepted as a card`);
    assert.equal(rejectedBy(o.rejected), "check", name);
    assert.equal(o.modelReason, undefined, `${name}: a reason is read only beside an explicit null`);
  }
});

test("NO LENIENCY: a flat entry is not read as a card, however obviously it is one", () => {
  const o = entryOf({ ...good() });
  assert.equal(o.card, undefined);
  assert.equal(o.rejected, "bad_shape");
});

test("what the model wrote is kept for the audit trail: flat, stringified, or an unparseable string", () => {
  const flat = entryOf({ ...good() });
  assert.deepEqual([flat.attempted.question, flat.attempted.answer, flat.attempted.chunk_id], ["What is an output?", "What you produce.", first.id]);
  assert.deepEqual(flat.attempted.evidence, [SENT]);
  const str = entryOf({ card: JSON.stringify(good()) });
  assert.deepEqual([str.attempted.question, str.attempted.answer], ["What is an output?", "What you produce."]);
  const raw = entryOf({ card: "just some words the model wrote" });
  assert.equal(raw.attempted.question, "just some words the model wrote");
  const nothing = entryOf({});
  assert.equal(nothing.attempted.question, "");
});

test("the logged detail is STRUCTURE ONLY: what card was, and our own keys, with unknown keys counted not named", () => {
  assert.equal(entryOf({ ...good() }).detail, "card is missing; keys [slot, question, answer, explanation, evidence, chunk_id]");
  assert.equal(entryOf({ card: JSON.stringify(good()) }).detail, `card is string (${JSON.stringify(good()).length} chars); keys [slot, card]`);
  assert.equal(entryOf({ card: [1, 2] }).detail, "card is array (2 items); keys [slot, card]");
  assert.equal(entryOf({ card: 7 }).detail, "card is number; keys [slot, card]");
  const odd = entryOf({ [MARK]: "x", another_key: "y", question: "q" }).detail;
  assert.equal(odd, "card is missing; keys [slot, question, +2 other]");
  assert.doesNotMatch(odd, new RegExp(MARK), "a model-invented key reached the detail");
});

test("no VALUE ever reaches the detail", () => {
  const d = entryOf({ question: MARK, answer: MARK, explanation: MARK, evidence: [MARK], chunk_id: MARK }).detail;
  assert.doesNotMatch(d, new RegExp(MARK));
  assert.doesNotMatch(shapeDetail({ card: MARK, slot: 1 }), new RegExp(MARK));
});

test("the retry is told the exact shape", () => {
  const s = reasonSentence("bad_shape");
  assert.match(s, /\{"slot": number, "card": \{\.\.\.\}\} or \{"slot": number, "card": null, "reason": string\}/);
  assert.match(s, /never a string, never missing/);
  assert.match(retryNote(3, "bad_shape"), /^- Slot 3: each entry must be exactly/);
});

test("an explicit null with an object card of its own is not a decline: the object is judged", () => {
  assert.equal(entryOf({ card: good(), reason: "ignored" }).card?.slot, 1);
});

test("an empty object is a card with an empty question, not a shape problem and not a decline", () => {
  assert.equal(entryOf({ card: {} }).rejected, "bad_question");
});

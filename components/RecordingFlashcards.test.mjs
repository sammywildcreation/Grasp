/**
 * A flashcard deck of timed media, as the reader sees it. A deck PERSISTS, so what a card cites is written once and read for as long
 * as the deck lives: these render the real components and fail if a page chip, a page number or the word "page" can reach the
 * screen for audio or video anywhere in the flashcard path, and check the document's path is as it was.
 */
import { strict as assert } from "node:assert";
import fs from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlashcardReview } from "./FlashcardReview.tsx";
import { FlashcardAllCards } from "./FlashcardAllCards.tsx";
import { FlashcardDeckHome } from "./FlashcardDeckHome.tsx";
import { FlashcardSetup } from "./FlashcardSetup.tsx";
import { applyTimes, idsNeedingTimes, parseQueue, allCardsLineFor, REVIEW_COPY } from "../lib/flashcard-review.ts";
import { flashcardCapacityLine, flashcardSetupCopy, scopeLabel } from "../lib/flashcard-setup.ts";
import { mediaTopics, topicOptions, countOptions, reconcileCount, canGenerateCount } from "../lib/generation-setup.ts";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const html = (el) => renderToStaticMarkup(el);
const visible = (h) => h.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&ldquo;|&rdquo;/g, '"');

const TIME = { startMs: 240_000, endMs: 360_000 };
const card = (over = {}) => ({
  id: "c1", position: 1, question: "What is described?", answer: "The idea.", explanation: "Because.",
  page: 0, evidence: [{ text: "The speaker explains it plainly." }], reps: 0, isNew: true, ...over,
});
const review = (c, timed) => html(createElement(FlashcardReview, {
  owed: 3, card: c, revealed: true, returning: false, explanationShown: true,
  onReveal: () => {}, onToggleExplanation: () => {}, onRate: () => {}, timed,
}));

test("a timed card shows its moment as the time chip that plays it, and no page", () => {
  const h = review(card({ time: TIME }), true);
  assert.match(h, /4:00–6:00/);
  assert.match(h, /aria-label="Play from 4:00"/);
  assert.ok(!/page/i.test(visible(h)), visible(h));
});

test("a timed card with no time shows NO chip: never 'Page 0', never a page", () => {
  const h = review(card({ page: 0, time: null }), true);
  assert.ok(!/Page|Play from/.test(visible(h)) && !/aria-label="Play from/.test(h));
  const h2 = review(card({ page: 7, time: null }), true);
  assert.ok(!/Page 7/.test(h2), "a page on a card of timed media is not shown");
});

test("a document's card is unchanged: a page chip, and a time earns nothing", () => {
  assert.match(review(card({ page: 7 }), false), /Page 7/);
  assert.ok(!/Play from/.test(review(card({ page: 7, time: TIME }), false)));
  assert.match(review(card({ page: 7 }), undefined), /Page 7/, "the default is a document's");
});

const all = (c, media) => html(createElement(FlashcardAllCards, { cards: [c], now: Date.now(), tz: "UTC", media }));
const dueCard = (over = {}) => ({ id: "c1", position: 1, question: "Q?", answer: "A.", explanation: "E.", page: 0, dueAt: null, lastRating: null, ...over });

test("the all-cards screen for timed media says the moment, plays it, and never says page", () => {
  const h = all(dueCard({ time: TIME }), "audio");
  const v = visible(h);
  assert.match(v, /4:00–6:00/);
  assert.match(v, /stays tied to the moment it came from/);
  assert.ok(!/page/i.test(v), v);
  assert.match(h, /aria-label="Play from 4:00"/);
  assert.ok(!/page/i.test(visible(all(dueCard({ page: 5, time: null }), "video"))), "even a stray page on a timed card is not shown");
});

test("the all-cards screen for a document is exactly as it was", () => {
  const v = visible(all(dueCard({ page: 12 }), null));
  assert.match(v, /Page 12/);
  assert.match(v, /stays tied to the page it came from/);
  assert.equal(allCardsLineFor(null), REVIEW_COPY.allCardsLine);
});

test("every deck-home screen for timed media names the source's noun and no page or document", () => {
  const summary = { inDeck: 10, dueToday: 4, newCount: 2, learningCount: 3, knownCount: 5, dueTomorrow: 2, nextDueDate: "2026-11-30", nextDueCount: 3, oldestOverdueDays: 0 };
  for (const noun of ["audio", "video", "recording"]) {
    const screens = [
      { summary: null, hasSessions: false },
      { summary, hasSessions: false },
      { summary, hasSessions: true },
      { summary: { ...summary, dueToday: 0, dueTomorrow: 0 }, hasSessions: true },
      { summary: { ...summary, dueToday: 0, dueTomorrow: 0, nextDueDate: "2027-02-01" }, hasSessions: true },
    ];
    for (const s of screens) {
      const v = visible(html(createElement(FlashcardDeckHome, { ...s, today: "2026-11-07", media: noun })));
      assert.ok(!/\bpages?\b|\bdocuments?\b/i.test(v), `${noun}: ${v}`);
      const wrong = { audio: /recording|video/i, video: /recording|audio/i, recording: /audio|video/i }[noun];
      assert.ok(!wrong.test(v), `${noun}: ${v}`);
    }
  }
  const doc = visible(html(createElement(FlashcardDeckHome, { summary: null, hasSessions: false, today: "2026-11-07" })));
  assert.match(doc, /Grasp turns this document into cards/, "a document's first screen is unchanged");
});

test("the flashcard setup form for timed media says its noun, offers one scope, and never a page or a document", () => {
  for (const noun of ["audio", "video", "recording"]) {
    const v = visible(html(createElement(FlashcardSetup, {
      topics: mediaTopics(noun), media: noun, replaces: true,
      loadCapacity: async () => ({ ok: true, capacity: 2 }), onGenerate: async () => ({ ok: true }),
    })));
    assert.match(v, new RegExp(`The whole ${noun}`));
    assert.match(v, new RegExp(`Cards written from this ${noun}, each one showing the moment it came from`));
    assert.ok(!/\bpages?\b|\bdocuments?\b|section|heading|chapter/i.test(v), v);
  }
  const doc = visible(html(createElement(FlashcardSetup, { topics: topicOptions([], null), replaces: false, loadCapacity: async () => ({ ok: true, capacity: 2 }), onGenerate: async () => ({ ok: true }) })));
  assert.match(doc, /each one showing the page it came from/);
});

test("the short-file lines for cards: none is 'too short to make flashcards from', a few says how many; a document is unchanged", () => {
  assert.equal(flashcardSetupCopy("audio").tooShort, "This audio is too short to make flashcards from. Try one a few minutes long.");
  assert.equal(flashcardCapacityLine(0, "audio"), flashcardSetupCopy("audio").tooShort);
  assert.equal(flashcardCapacityLine(2, "audio"), "You can make up to 2 cards from this audio.");
  assert.equal(flashcardCapacityLine(1, "audio"), "You can make 1 card from this audio.");
  assert.equal(flashcardCapacityLine(12, "audio"), "You can make up to 12 cards from this audio.");
  assert.equal(flashcardCapacityLine(20, "audio"), null);
  assert.equal(flashcardSetupCopy("video").capacityFailed, "We couldn't work out how many cards this video can make.");
  assert.equal(flashcardCapacityLine(3, null), "This document is too short for flashcards", "the document's own lines are unchanged");
  assert.equal(flashcardCapacityLine(7, null), "This document supports 7 cards");
  assert.equal(scopeLabel(mediaTopics("audio")[0], "audio"), "Whole audio");
  assert.equal(scopeLabel({ id: "document", label: "This document", scope: { kind: "document" } }), "Whole document");
  // The counts are the same builders the quiz uses.
  assert.deepEqual(countOptions(2, true), [{ value: 2, disabled: false }]);
  assert.equal(reconcileCount(5, 2, true), 2);
  assert.equal(canGenerateCount({ count: 2 }, { status: "ready", capacity: 2 }, false, true), true);
  assert.equal(canGenerateCount({ count: 2 }, { status: "ready", capacity: 2 }, false), false, "a document cannot");
});

test("the review queue: a card with no page asks for its times, a card with one does not, and times are applied by id", () => {
  const rows = [
    { card_id: "a", question: "Q", answer: "A", page: null, evidence: [], reps: 0, is_new: true },
    { card_id: "b", question: "Q", answer: "A", page: 4, evidence: [], reps: 0, is_new: true },
    { card_id: "c", question: "Q", answer: "A", evidence: [], reps: 0, is_new: true },
  ];
  assert.deepEqual(idsNeedingTimes(rows), ["a", "c"]);
  assert.deepEqual(idsNeedingTimes([{ card_id: "b", page: 4 }]), [], "a document's deck needs none: the document path makes no extra read");
  assert.deepEqual(idsNeedingTimes(null), []);
  const cards = parseQueue(rows);
  const out = applyTimes(cards, [{ id: "a", start_ms: 1000, end_ms: 2000 }, { id: "zzz", start_ms: 1, end_ms: 2 }, { id: "c", start_ms: "x", end_ms: 2 }]);
  assert.deepEqual(out[0].time, { startMs: 1000, endMs: 2000 });
  assert.equal(out[1].time, undefined, "a card with a page is returned as it was");
  assert.equal(out[2].time, undefined, "a malformed time is not applied");
  assert.equal(out[1].page, 4);
});

test("the document path makes exactly the calls it always did, and the timed path reads times only when a card has no page", () => {
  const actions = read("../app/(app)/actions.ts");
  assert.match(actions, /const needing = idsNeedingTimes\(queue\.data\);\s+if \(needing\.length > 0\)/);
  assert.match(actions, /\.select\("id, start_ms, end_ms"\)\.in\("id", needing\)/);
  assert.match(actions, /start_ms, end_ms, flashcard_card_state\(due_at\)/, "the all-cards read carries the times");
  // The schedule is not touched: no migration of this block redefines a review function.
  const mig = read("../supabase/migrations/20261107131552_flashcards_time_citation.sql");
  assert.ok(!/create (or replace )?function|drop function/i.test(mig), "the migration changes no function");
  assert.match(mig, /flashcards_one_citation_check/);
});

test("the flashcard path reaches no page for timed media by any other road", () => {
  const panel = read("./FlashcardPanel.tsx");
  assert.match(panel, /timed=\{media !== null\}/, "the review is told");
  assert.match(panel, /media=\{media\}\s+onBack/, "the all-cards screen is told");
  assert.match(panel, /<FlashcardSetup\s+topics=\{topics\}\s+media=\{media\}/);
  assert.match(read("./SummaryPanel.tsx"), /media=\{media\}\s+liveTitle=/, "the summary panel tells the flashcards");
  assert.match(read("./FlashcardReview.tsx"), /timed \? \(\s+card\.time \?/, "a page chip only on the document branch");
  assert.equal((read("./FlashcardReview.tsx").match(/<PageChip\b/g) ?? []).length, 1);
  for (const f of ["./FlashcardPanel.tsx", "./FlashcardSetup.tsx", "./FlashcardAllCards.tsx", "./FlashcardReview.tsx", "./FlashcardDeckHome.tsx"]) {
    assert.ok(!/["'`][^"'`\n]*\brecording\b[^"'`\n]*["'`]/i.test(read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")), `${f} hard-codes "recording"`);
  }
});

test("the states a static render cannot reach are wired to the source's noun (read from the source, as the effect loads them)", () => {
  const setup = read("./FlashcardSetup.tsx");
  assert.match(setup, /countOptions\(capacity\.capacity, media !== null\)/, "a short file's one honest count");
  assert.match(setup, /canGenerateCount\(\{ count \}, capacity, busy, media !== null\)/, "and Generate is live for it");
  assert.match(setup, /reconcileCount\(c, result\.capacity, media !== null\)/, "and a chosen count falls to it");
// CHANGED ON PURPOSE (10 Nov 2026): with a range picked the copy says "that part", so these functions take a `part` flag (false by default: every
  // existing string is unchanged) and the picker takes the range.
  assert.match(setup, /flashcardCapacityLine\(capacity\.capacity, media, part\)/, "the line under the field");
  assert.match(setup, /scopeLabel\(topic, media\)/, "the deck's name");
  assert.ok(!/FLASHCARD_SETUP_COPY\b/.test(setup), "the form never reads the document's copy directly");
  const panel = read("./FlashcardPanel.tsx");
  assert.match(panel, /today=\{today\}\s+media=\{media\}/, "the deck home is told");
  assert.match(panel, /flashcardSetupCopy\(media, hasPart\(topics\)\)\.replaces/);
  assert.match(panel, /flashcardSetupCopy\(media, hasPart\(topics\)\)\.supports\(result\.capacity\)/);
  assert.match(panel, /copy=\{flashcardsGeneratingCopy\(media\)\}/);
  assert.match(panel, /copy=\{flashcardsFailedCopy\(media\)\}/);
  assert.ok(!/FLASHCARD_SETUP_COPY\b|FLASHCARDS_GENERATING_COPY\b|FLASHCARDS_FAILED_COPY\b/.test(panel));
  assert.match(read("./FlashcardAllCards.tsx"), /onClick=\{\(\) => seekSourceTime\(c\.time!\.startMs\)\}/, "the source of a timed card plays it");
});

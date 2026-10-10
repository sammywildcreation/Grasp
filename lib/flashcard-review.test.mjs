import { readFileSync } from "node:fs";
import { lastRatings } from "./flashcard-review.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSummary, parseQueue, localDate, cardStateLabel, outcomeBadge, doneLine, DELAYS, REVIEW_COPY } from "./flashcard-review.ts";

test("the summary row becomes numbers, and a missing row is null", () => {
  assert.equal(parseSummary(null), null);
  assert.deepEqual(
    parseSummary({ in_deck: "10", due_today: 6, new_count: 4, learning_count: 4, known_count: 2, due_tomorrow: 3, next_due_date: "2026-10-09", next_due_count: 6, oldest_overdue_days: 4 }),
    { inDeck: 10, dueToday: 6, newCount: 4, learningCount: 4, knownCount: 2, dueTomorrow: 3, nextDueDate: "2026-10-09", nextDueCount: 6, oldestOverdueDays: 4 },
  );
  assert.equal(parseSummary({ next_due_date: null }).nextDueDate, null);
});

test("queue rows are read as cards; a row that is not a card is dropped", () => {
  const rows = [
    { card_id: "a", card_position: 1, question: "q", answer: "a", explanation: "e", page: 3, evidence: [{ text: "x", match: "exact" }], reps: 2, is_new: false },
    { card_id: "b", question: 5, answer: "a" },
    { nope: true },
  ];
  const out = parseQueue(rows);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], { id: "a", position: 1, question: "q", answer: "a", explanation: "e", page: 3, evidence: [{ text: "x" }], reps: 2, isNew: false });
  assert.deepEqual(parseQueue(null), []);
});

test("the local date is the reader's calendar, not UTC's", () => {
  const instant = "2026-10-08T23:30:00Z";
  assert.equal(localDate(instant, "UTC"), "2026-10-08");
  assert.equal(localDate(instant, "Africa/Lagos"), "2026-10-09");
  assert.equal(localDate(instant, "America/Los_Angeles"), "2026-10-08");
});

test("all-cards badge: speaks only when it has something to say (four cases)", () => {
  const NOW = Date.parse("2026-10-08T12:00:00Z");
  const at = (iso) => iso;
  // never reviewed
  assert.equal(cardStateLabel({ dueAt: null, lastRating: null }, NOW, "UTC"), "Not seen yet");
  // cleared, nothing waiting: NO BADGE, whatever date the scheduler picked
  assert.equal(cardStateLabel({ dueAt: "2026-10-09T08:00:00Z", lastRating: "got_it" }, NOW, "UTC"), null, "cleared, due tomorrow");
  assert.equal(cardStateLabel({ dueAt: "2026-10-13T08:00:00Z", lastRating: "got_it" }, NOW, "UTC"), null, "cleared, due Tuesday");
  assert.equal(cardStateLabel({ dueAt: "2026-12-01T08:00:00Z", lastRating: "got_it" }, NOW, "UTC"), null, "cleared, months away");
  // due right now
  assert.equal(cardStateLabel({ dueAt: "2026-10-07T10:00:00Z", lastRating: "got_it" }, NOW, "UTC"), "Due today", "overdue, cleared before");
  assert.equal(cardStateLabel({ dueAt: "2026-10-08T18:00:00Z", lastRating: "got_it" }, NOW, "UTC"), "Due today", "due on today's calendar, in the queue");
  assert.equal(cardStateLabel({ dueAt: "2026-10-08T11:00:00Z", lastRating: "bring_back" }, NOW, "UTC"), "Due today", "a bring-back whose time is up");
  // brought back, not yet returned: the real wait, asymmetric with the cleared card above
  assert.equal(cardStateLabel({ dueAt: "2026-10-08T12:10:00Z", lastRating: "bring_back" }, NOW, "UTC"), "Due in 10 minutes");
  assert.equal(cardStateLabel({ dueAt: "2026-10-08T12:01:00Z", lastRating: "bring_back" }, NOW, "UTC"), "Due in 1 minute");
  assert.equal(cardStateLabel({ dueAt: "2026-10-09T12:00:00Z", lastRating: "bring_back" }, NOW, "UTC"), "Due tomorrow", "sent to 1 day");
  assert.equal(cardStateLabel({ dueAt: "2026-10-10T12:00:00Z", lastRating: "bring_back" }, NOW, "UTC"), "Due Saturday", "sent to 2 days");
  assert.equal(cardStateLabel({ dueAt: "2026-10-17T12:00:00Z", lastRating: "bring_back" }, NOW, "UTC"), "Due in 9 days");
  void at;
});

test("session badges: Cleared, the date of a day-scale bring-back, none for a card left waiting", () => {
  const T = Date.parse("2026-10-08T12:00:00Z");
  assert.equal(outcomeBadge({ kind: "cleared" }, T, "UTC"), "Cleared");
  assert.equal(outcomeBadge({ kind: "later", days: 1 }, T, "UTC"), "Tomorrow");
  assert.equal(outcomeBadge({ kind: "later", days: 2 }, T, "UTC"), "Saturday", "the real date of a 2-day bring-back, on the one ladder");
  assert.equal(outcomeBadge({ kind: "not_seen" }, T, "UTC"), "Not seen yet");
  assert.equal(outcomeBadge({ kind: "due_soon", readyAt: T + 10 * 60_000 }, T, "UTC"), "In 10 minutes", "a card left waiting shows its real wait");
  assert.equal(outcomeBadge({ kind: "due_soon", readyAt: T - 1 }, T, "UTC"), "Due today", "its minutes are up");
});

test("frame 09's paragraph, word for word", () => {
  assert.equal(doneLine(10, 2, 6), "You reviewed 10 cards, and 2 came back during the session. Six are due tomorrow — come back then and they will be waiting.");
});

test("the other cases: none came back, one due, none due, a big number", () => {
  assert.equal(doneLine(5, 0, 0), "You reviewed 5 cards.");
  assert.equal(doneLine(1, 0, 1), "You reviewed 1 card. One is due tomorrow — come back then and it will be waiting.");
  assert.equal(doneLine(20, 3, 12), "You reviewed 20 cards, and 3 came back during the session. 12 are due tomorrow — come back then and they will be waiting.");
});

test("the four bring-back buttons are the four delays, in order, with the frame's labels", () => {
  assert.deepEqual(DELAYS.map((d) => [d.delay, d.label]), [[1, "1 min"], [10, "10 min"], [1440, "1 day"], [2880, "2 days"]]);
});

test("the frame's strings, verbatim", () => {
  assert.equal(REVIEW_COPY.gotIt, "Got it — next card");
  assert.equal(REVIEW_COPY.bringBack, "Not quite? Bring it back in:");
  assert.equal(REVIEW_COPY.returningStrip, "Back again — you said Again on this one earlier");
  assert.equal(REVIEW_COPY.tryStrip, "Try to answer, then check");
  assert.equal(REVIEW_COPY.allCardsLine, "Every card in this deck, in full. Read-only — each card stays tied to the page it came from.");
});

import { laterDue } from "./flashcard-review.ts";

test("09b: nothing tomorrow, cards later: the sentence, the tile and the count carry the real day", () => {
  const later = laterDue({ dueTomorrow: 0, nextDueDate: "2026-10-11", nextDueCount: 6 }, "2026-10-08");
  assert.deepEqual(later, { count: 6, when: "on Sunday", tileLabel: "Due Sunday" });
  assert.equal(
    doneLine(10, 2, 0, later),
    "You reviewed 10 cards, and 2 came back during the session. Six come back on Sunday — open the deck then and they will be waiting.",
  );
  assert.equal(doneLine(3, 0, 0, laterDue({ dueTomorrow: 0, nextDueDate: "2026-10-11", nextDueCount: 1 }, "2026-10-08")),
    "You reviewed 3 cards. One comes back on Sunday — open the deck then and it will be waiting.");
});

test("09b: seven or more days away reads 'in N days', and the tile says so", () => {
  const later = laterDue({ dueTomorrow: 0, nextDueDate: "2026-10-17", nextDueCount: 2 }, "2026-10-08");
  assert.equal(later.when, "in 9 days");
  assert.equal(later.tileLabel, "Due in 9 days");
});

test("09b only applies when nothing is due tomorrow and something is coming", () => {
  assert.equal(laterDue({ dueTomorrow: 3, nextDueDate: "2026-10-09", nextDueCount: 3 }, "2026-10-08"), null);
  assert.equal(laterDue({ dueTomorrow: 0, nextDueDate: null, nextDueCount: 0 }, "2026-10-08"), null);
  assert.equal(laterDue(null, "2026-10-08"), null);
  assert.equal(doneLine(5, 0, 0, null), "You reviewed 5 cards.");
  // tomorrow wins even if a later date is also supplied
  assert.match(doneLine(5, 0, 2, { count: 9, when: "on Friday", tileLabel: "Due Friday" }), /Two are due tomorrow/);
});

test("the badge and the session-done sentence agree: one card cannot say Friday and In 2 days", () => {
  // today Thu 8 Oct; a card due Sat 10 Oct reads the same weekday on every surface that names it
  const now = Date.parse("2026-10-08T12:00:00Z");
  assert.equal(outcomeBadge({ kind: "later", days: 2 }, now, "UTC"), "Saturday");
  assert.equal(cardStateLabel({ dueAt: "2026-10-10T12:00:00Z", lastRating: "bring_back" }, now, "UTC"), "Due Saturday");
  assert.equal(laterDue({ dueTomorrow: 0, nextDueDate: "2026-10-10", nextDueCount: 1 }, "2026-10-08").tileLabel, "Due Saturday");
  assert.equal(laterDue({ dueTomorrow: 0, nextDueDate: "2026-10-10", nextDueCount: 1 }, "2026-10-08").when, "on Saturday");
});

test("a card cleared this morning has no badge, and is not due today", () => {
  // reviewed 08:00 Thu with Got it: due 08:00 Fri
  assert.equal(cardStateLabel({ dueAt: "2026-10-09T08:00:00Z", lastRating: "got_it" }, Date.parse("2026-10-08T12:00:00Z"), "UTC"), null);
});

test("the badge reads intent from the last rating, never from reps: reps 0 for another reason shows no badge", () => {
  const NOW = Date.parse("2026-10-08T12:00:00Z");
  // reps is 0 here for a reason that is NOT a bring-back (say a future scheduler resets it on a lapse):
  // the reader said Got it, so the screen says nothing, whatever reps holds.
  assert.equal(cardStateLabel({ dueAt: "2026-10-10T12:00:00Z", lastRating: "got_it", reps: 0 }, NOW, "UTC"), null);
  // and a bring-back is a bring-back whatever reps holds (the reset rule changing must not unsay it)
  assert.equal(cardStateLabel({ dueAt: "2026-10-10T12:00:00Z", lastRating: "bring_back", reps: 5 }, NOW, "UTC"), "Due Saturday");
  // the function does not read reps
  assert.doesNotMatch(readFileSync(new URL("./flashcard-review.ts", import.meta.url), "utf8").match(/export function cardStateLabel[\s\S]*?\n}\n/)[0], /\.reps|reps\b/);
});

test("the last rating is the newest by time, whatever order the rows arrive in", () => {
  const m = lastRatings([
    { card_id: "a", rating: "bring_back", rated_at: "2026-10-08T10:00:00Z" },
    { card_id: "a", rating: "got_it", rated_at: "2026-10-08T10:05:00Z" },
    { card_id: "b", rating: "got_it", rated_at: "2026-10-07T10:00:00Z" },
    { card_id: "b", rating: "bring_back", rated_at: "2026-10-08T09:00:00Z" },
    { card_id: "c", rating: "mystery", rated_at: "2026-10-08T09:00:00Z" },
  ]);
  assert.equal(m.get("a"), "got_it", "brought back, then got it: cleared");
  assert.equal(m.get("b"), "bring_back", "the later one wins even when it arrives later in the list");
  assert.equal(m.has("c"), false, "an unknown rating is not a rating");
});

test("a card with a due date but no rating on record claims no bring-back: no badge until it is due", () => {
  const NOW = Date.parse("2026-10-08T12:00:00Z");
  assert.equal(cardStateLabel({ dueAt: "2026-10-10T12:00:00Z", lastRating: null }, NOW, "UTC"), null);
  assert.equal(cardStateLabel({ dueAt: "2026-10-08T08:00:00Z", lastRating: null }, NOW, "UTC"), "Due today");
});

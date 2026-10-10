import { whenFrom, deckFar, farLine, farSpan, FAR_AFTER_DAYS } from "./flashcard-deck.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deckScreen, deckHeadline, deckLine, deckShape, deckAction, showsDeckRows,
  dayGap, waitingCopy, leftLabel, NO_DECK, WAITING_NOTE_AFTER_DAYS, whenText, weekdayName, showsWaitingNote, DECK_COPY,
} from "./flashcard-deck.ts";

const S = (over = {}) => ({
  inDeck: 10, dueToday: 6, newCount: 4, learningCount: 4, knownCount: 2, dueTomorrow: 3,
  nextDueDate: "2026-10-09", nextDueCount: 6, oldestOverdueDays: 0, ...over,
});
const TODAY = "2026-10-08";

test("frame 10: the due home, word for word", () => {
  const s = S();
  assert.equal(deckScreen(s, true), "due");
  assert.equal(deckHeadline(s, "due"), "6 cards due today");
  assert.equal(deckLine(s, "due", TODAY), "10 cards in this deck, from this document.");
  assert.equal(deckShape(s), "4 new · 4 learning · 2 known");
  assert.equal(deckAction(s, "due"), "Start review");
  assert.equal(showsDeckRows("due"), true);
});

test("frame 11: caught up, and the number is the number Review early gives", () => {
  const s = S({ dueToday: 0, newCount: 0, nextDueCount: 6 });
  assert.equal(deckScreen(s, true), "caught_up");
  assert.equal(deckHeadline(s, "caught_up"), "All caught up");
  assert.equal(deckLine(s, "caught_up", TODAY), "Nothing due today. Your next 6 cards are due tomorrow.");
  assert.equal(deckAction(s, "caught_up"), "Review early");
});


test("nothing due and nothing coming: no early button, no invented date", () => {
  const s = S({ dueToday: 0, nextDueDate: null, nextDueCount: 0 });
  assert.equal(deckLine(s, "caught_up", TODAY), "Nothing due today.");
  assert.equal(deckAction(s, "caught_up"), null);
});

test("frame 05: a deck never studied is 'ready', with how the timing works", () => {
  const s = S({ dueToday: 10, newCount: 10, learningCount: 0, knownCount: 0 });
  assert.equal(deckScreen(s, false), "ready");
  assert.equal(deckHeadline(s, "ready"), "10 cards ready");
  assert.equal(deckLine(s, "ready", TODAY), DECK_COPY.readyBody);
  assert.equal(showsDeckRows("ready"), false);
  assert.equal(deckAction(s, "ready"), "Start review");
});

test("once studied it is never 'ready' again, and with nothing due it is caught up", () => {
  assert.equal(deckScreen(S({ dueToday: 10 }), true), "due");
  assert.equal(deckScreen(S({ dueToday: 0 }), false), "caught_up");
});

test("one card says card, not cards", () => {
  assert.equal(deckHeadline(S({ dueToday: 1 }), "due"), "1 card due today");
  assert.equal(deckLine(S({ inDeck: 1 }), "due", TODAY), "1 card in this deck, from this document.");
});


test("day gaps are whole calendar days, across a month and a year", () => {
  assert.equal(dayGap("2026-10-09", "2026-10-08"), 1);
  assert.equal(dayGap("2026-11-01", "2026-10-30"), 2);
  assert.equal(dayGap("2027-01-01", "2026-12-31"), 1);
});

test("the waiting copy: one card, a countdown in minutes and seconds", () => {
  assert.deepEqual(waitingCopy(1, 60), { title: "You’re waiting on one card", line: "It comes back in 1:00." });
  assert.equal(waitingCopy(1, 42).line, "It comes back in 0:42.");
  assert.equal(waitingCopy(1, 9).line, "It comes back in 0:09.");
  assert.equal(waitingCopy(2, 75).title, "You’re waiting on 2 cards");
  assert.equal(waitingCopy(2, 75).line, "The first comes back in 1:15.");
});

test("copy is the frames', verbatim", () => {
  assert.equal(DECK_COPY.firstCta, "Make my first cards");
  assert.equal(DECK_COPY.viewAll.subtitle, "Question, answer, source page and when it comes back");
  assert.equal(DECK_COPY.makeNew.subtitle, "Replaces the cards you have now");
  assert.equal(DECK_COPY.waitingNote, "Some of these have been waiting a while. Do what you can.");
});

test("the counter label, singular and plural", () => {
  assert.equal(leftLabel(10), "10 cards left");
  assert.equal(leftLabel(1), "1 card left");
});

test("screen 02 is a state of the same home: no deck, or an empty one", () => {
  assert.equal(deckScreen(null, false), "first");
  assert.equal(deckScreen(NO_DECK, true), "first");
  assert.equal(deckHeadline(NO_DECK, "first"), "Flashcards");
  assert.equal(deckLine(NO_DECK, "first", TODAY), DECK_COPY.firstBody);
  assert.equal(deckAction(NO_DECK, "first"), "Make my first cards");
  assert.equal(showsDeckRows("first"), false);
});

test("when the next cards are due: tomorrow, a weekday, or a count of days", () => {
  const T = "2026-10-08"; // a Thursday
  assert.equal(weekdayName(T), "Thursday");
  assert.equal(whenText("2026-10-09", T), "tomorrow");
  assert.equal(whenText("2026-10-10", T), "on Saturday", "two days away");
  assert.equal(whenText("2026-10-14", T), "on Wednesday", "six days away");
  assert.equal(whenText("2026-10-15", T), "in 7 days", "seven days away");
  assert.equal(whenText("2026-10-17", T), "in 9 days");
  assert.equal(whenText("2026-11-02", "2026-10-30"), "on Monday", "across a month");
});

test("the sentence carries the date, one card is singular, and nothing coming drops it", () => {
  const caught = (over) => S({ dueToday: 0, newCount: 0, ...over });
  assert.equal(deckLine(caught({ nextDueDate: "2026-10-10", nextDueCount: 3 }), "caught_up", "2026-10-08"), "Nothing due today. Your next 3 cards are due on Saturday.");
  assert.equal(deckLine(caught({ nextDueDate: "2026-10-14", nextDueCount: 2 }), "caught_up", "2026-10-08"), "Nothing due today. Your next 2 cards are due on Wednesday.", "six days out is still screen 11");
  assert.equal(deckLine(caught({ nextDueCount: 1 }), "caught_up", "2026-10-08"), "Nothing due today. Your next 1 card is due tomorrow.");
  for (const none of [{ nextDueDate: null, nextDueCount: 0 }, { nextDueDate: "2026-10-09", nextDueCount: 0 }]) {
    const line = deckLine(caught(none), "caught_up", "2026-10-08");
    assert.equal(line, "Nothing due today.");
    assert.doesNotMatch(line, /in 0 days|none are due|next/i);
  }
});

test("the kind line is about AGE: three days over earns it, forty cards due today do not", () => {
  assert.equal(WAITING_NOTE_AFTER_DAYS, 3);
  assert.equal(showsWaitingNote(S({ oldestOverdueDays: 2 }), "due"), false);
  assert.equal(showsWaitingNote(S({ oldestOverdueDays: 3 }), "due"), true);
  assert.equal(showsWaitingNote(S({ dueToday: 6, oldestOverdueDays: 9 }), "due"), true, "six cards a week over");
  assert.equal(showsWaitingNote(S({ inDeck: 40, dueToday: 40, oldestOverdueDays: 0 }), "due"), false, "forty due on schedule");
  assert.equal(showsWaitingNote(S({ oldestOverdueDays: 9 }), "ready"), false);
  assert.equal(showsWaitingNote(S({ oldestOverdueDays: 9 }), "caught_up"), false);
});

test("the ladder's bottom: minutes, later today, tomorrow, a weekday, a count", () => {
  const NOW = Date.parse("2026-10-08T12:00:00Z");
  const at = (min) => NOW + min * 60_000;
  assert.equal(whenFrom(NOW + 20_000, NOW, "UTC"), "in 1 minute", "twenty seconds is still a minute, never \"in 0 minutes\"");
  assert.equal(whenFrom(at(1), NOW, "UTC"), "in 1 minute");
  assert.equal(whenFrom(at(10), NOW, "UTC"), "in 10 minutes");
  assert.equal(whenFrom(at(59), NOW, "UTC"), "in 59 minutes", "59 minutes is still minutes");
  assert.equal(whenFrom(at(61), NOW, "UTC"), "later today", "61 minutes is the next rung");
  assert.equal(whenFrom(at(60), NOW, "UTC"), "later today", "exactly an hour is the next rung");
  assert.equal(whenFrom(at(11 * 60 + 59), NOW, "UTC"), "later today", "23:59 local is still today");
  assert.equal(whenFrom(at(12 * 60), NOW, "UTC"), "tomorrow", "midnight is tomorrow");
  assert.equal(whenFrom(at(24 * 60), NOW, "UTC"), "tomorrow");
  assert.equal(whenFrom(at(2 * 24 * 60), NOW, "UTC"), "on Saturday");
  assert.equal(whenFrom(at(6 * 24 * 60), NOW, "UTC"), "on Wednesday");
  assert.equal(whenFrom(at(7 * 24 * 60), NOW, "UTC"), "in 7 days");
  assert.equal(whenFrom(at(9 * 24 * 60), NOW, "UTC"), "in 9 days");
  assert.equal(whenFrom(NOW, NOW, "UTC"), "now");
  assert.equal(whenFrom(at(-5), NOW, "UTC"), "now");
});

test("across local midnight: minutes win under an hour, the calendar decides from an hour up", () => {
  const NOW = Date.parse("2026-10-08T23:30:00Z"); // 23:30 in UTC
  const at = (min) => NOW + min * 60_000;
  assert.equal(whenFrom(at(29), NOW, "UTC"), "in 29 minutes", "23:59");
  assert.equal(whenFrom(at(45), NOW, "UTC"), "in 45 minutes", "00:15 tomorrow is still under an hour");
  assert.equal(whenFrom(at(61), NOW, "UTC"), "tomorrow", "00:31: an hour and across midnight");
  assert.equal(whenFrom(at(90), NOW, "UTC"), "tomorrow");
  // the same instants for a reader in Lagos (UTC+1): 00:30 local now, so 61 minutes is still today
  assert.equal(whenFrom(at(61), NOW, "Africa/Lagos"), "later today");
  assert.equal(whenFrom(at(23 * 60), NOW, "Africa/Lagos"), "later today", "23:30 Lagos, same local date");
  assert.equal(whenFrom(at(24 * 60), NOW, "Africa/Lagos"), "tomorrow");
  // Los Angeles (UTC-7): 16:30 local
  assert.equal(whenFrom(at(7 * 60 + 29), NOW, "America/Los_Angeles"), "later today");
  assert.equal(whenFrom(at(7 * 60 + 31), NOW, "America/Los_Angeles"), "tomorrow", "00:01 local");
});

test("11b: the threshold is seven days, read from the real next-due date", () => {
  const caught = (over) => S({ dueToday: 0, newCount: 0, ...over });
  assert.equal(FAR_AFTER_DAYS, 7);
  assert.equal(deckFar(caught({ nextDueDate: "2026-10-14", nextDueCount: 2 }), "caught_up", "2026-10-08"), false, "6 days: within the week");
  assert.equal(deckFar(caught({ nextDueDate: "2026-10-15", nextDueCount: 2 }), "caught_up", "2026-10-08"), true, "7 days: a week or more");
  assert.equal(deckFar(caught({ nextDueDate: "2026-10-29", nextDueCount: 2 }), "caught_up", "2026-10-08"), true);
  assert.equal(deckFar(caught({ nextDueDate: null, nextDueCount: 0 }), "caught_up", "2026-10-08"), false, "nothing coming is not far");
  assert.equal(deckFar(S({ dueToday: 4, nextDueDate: "2026-10-29" }), "due", "2026-10-08"), false, "only the caught-up screen has a far shape");
  assert.equal(deckLine(caught({ nextDueDate: "2026-10-29", nextDueCount: 6 }), "caught_up", "2026-10-08"),
    "Nothing comes back for three weeks \u2014 you\u2019ve worked through everything this document gave you.");
});

test("11b: how long, in words: one rounding rule, weeks to 24 days, months from 25, a year from 11 months", () => {
  assert.equal(farSpan(7), "a week");
  assert.equal(farSpan(9), "a week");
  assert.equal(farSpan(10), "a week");
  assert.equal(farSpan(11), "two weeks");
  assert.equal(farSpan(14), "two weeks");
  assert.equal(farSpan(20), "three weeks");
  assert.equal(farSpan(21), "three weeks");
  assert.equal(farSpan(24), "three weeks", "24 is the last day of the weeks rule");
  assert.equal(farSpan(25), "a month", "25 is the first day of the months rule");
  assert.equal(farSpan(26), "a month");
  assert.equal(farSpan(44), "a month");
  assert.equal(farSpan(46), "two months");
  assert.equal(farSpan(50), "two months");
  assert.equal(farSpan(56), "two months", "never \"eight weeks\"");
  assert.equal(farSpan(75), "three months");
  assert.equal(farSpan(300), "ten months", "10 months");
  assert.equal(farSpan(314), "ten months");
  assert.equal(farSpan(315), "a year", "11 months on");
  assert.equal(farSpan(330), "a year", "11 months");
  assert.equal(farSpan(400), "a year");
  assert.doesNotMatch(farLine("2026-12-03", "2026-10-08"), /eight weeks|seven weeks|six weeks|five weeks|four weeks/);
  assert.match(farLine("2026-11-01", "2026-10-08"), /^Nothing comes back for three weeks/);
});

test("the badge says the exact day and the screen rounds: same card, two phrasings, both right", () => {
  // a card due in 9 days: its badge (exact) and the caught-up screen (approximate)
  assert.equal(whenText("2026-10-17", "2026-10-08"), "in 9 days");
  assert.equal(farSpan(9), "a week");
});

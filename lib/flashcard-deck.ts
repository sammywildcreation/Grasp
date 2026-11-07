import { thingOf, type MediaNoun } from "./source-noun";
/**
 * What the flashcards home says, from the deck's counts. Frames 02, 05, 10 and 11 of
 * "Flashcards — how it should work" (5986:7487, 5992:7624, 5986:9431, 5986:9674).
 *
 * Pure: the screen is a function of the summary `flashcard_deck_summary` returns and
 * whether a session has ever been started. **The numbers on the screen and the cards
 * a review pulls come from the same definition of "due" in the database**, so
 * "Your next 6 cards are due tomorrow" and Review early give the same 6.
 */
export type DeckSummary = {
  inDeck: number;
  dueToday: number;
  newCount: number;
  learningCount: number;
  knownCount: number;
  dueTomorrow: number;
  /** The next local calendar day (YYYY-MM-DD) the deck has anything due, if any. */
  nextDueDate: string | null;
  nextDueCount: number;
  /** Days the oldest WAITING card is past its due date (new and held cards do not wait); 0 if none. */
  oldestOverdueDays: number;
};

/** "first" is screen 02: no deck yet. One home, four states. */
export type DeckScreen = "first" | "ready" | "due" | "caught_up";

export const NO_DECK: DeckSummary = {
  inDeck: 0, dueToday: 0, newCount: 0, learningCount: 0, knownCount: 0, dueTomorrow: 0, nextDueDate: null, nextDueCount: 0, oldestOverdueDays: 0,
};

/**
 * The kind line ("Some of these have been waiting a while. Do what you can.") is about
 * AGE, not size (Sam, 10 Oct 2026): shown when the oldest due card is this many days past
 * its due date, with no count condition. Twenty cards all due today is someone exactly on
 * schedule, and calling that a backlog reads as punishment for showing up; six cards a
 * week overdue has earned the line.
 */
export const WAITING_NOTE_AFTER_DAYS = 3;

/** The deck home's words. The source's noun is `thingOf(media)`; "source page" becomes "source moment" for timed media. */
export function deckCopy(media: MediaNoun | null = null) {
  const thing = thingOf(media);
  return {
  // Screen 02: no deck yet.
  firstTitle: "Flashcards",
  firstBody:
    `Grasp turns this ${thing} into cards. Each one asks you something; you try to remember it, then check. Tell Grasp how you did, and it brings the hard ones back sooner. Five minutes a day is enough.`,
  firstCta: "Make my first cards",
  // Screen 05: a deck has been made and not yet studied.
  readyBody:
    "Try to answer each card before you check it. Getting one wrong is fine — that is how Grasp learns which cards to bring back.",
  startReview: "Start review",
  reviewEarly: "Review early",
  caughtUp: "All caught up",
  waitingNote: "Some of these have been waiting a while. Do what you can.",
  viewAll: { title: "View all cards in full", subtitle: `Question, answer, source ${media ? "moment" : "page"} and when it comes back` },
  makeNew: { title: "Make new cards", subtitle: "Replaces the cards you have now" },
  } as const;
}
export const DECK_COPY = deckCopy(null);

const cards = (n: number) => `${n} ${n === 1 ? "card" : "cards"}`;

/**
 * Which home. "ready" is screen 05, shown while the deck has never been studied
 * (derived from there being no session, so it needs no flag of its own and cannot
 * stick). With nothing due it is "caught up" whatever else is true.
 */
export function deckScreen(s: DeckSummary | null, hasSessions: boolean): DeckScreen {
  if (s === null || s.inDeck === 0) return "first";
  if (!hasSessions && s.dueToday > 0) return "ready";
  return s.dueToday > 0 ? "due" : "caught_up";
}

/** The headline. Screen 05 reads "10 cards ready"; 10 reads "6 cards due today". */
export function deckHeadline(s: DeckSummary, screen: DeckScreen): string {
  if (screen === "first") return DECK_COPY.firstTitle;
  if (screen === "ready") return `${cards(s.inDeck)} ready`;
  if (screen === "due") return `${cards(s.dueToday)} due today`;
  return DECK_COPY.caughtUp;
}

/** Whole local calendar days from `today` to `date` (both YYYY-MM-DD, no clock involved). */
export function dayGap(date: string, today: string): number {
  const ms = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((ms(date) - ms(today)) / 86_400_000);
}

export function weekdayName(date: string): string {
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)));
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(d);
}

/**
 * When the next cards are due, in the one sentence shape the screen has (Sam, 10 Oct 2026):
 * tomorrow, "on Friday" from two to six days away, "in 9 days" from seven. "Tomorrow" is the
 * only one the frame draws, because it is the only one a first session can produce; the
 * others are the same sentence with a real date in it.
 */
export function whenText(nextDueDate: string, today: string): string {
  const gap = dayGap(nextDueDate, today);
  if (gap <= 1) return "tomorrow";
  if (gap <= 6) return `on ${weekdayName(nextDueDate)}`;
  return `in ${gap} days`;
}

/** The reader's calendar date (YYYY-MM-DD) for an instant. Local copy: this file must not import review. */
function localDay(at: number, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/**
 * THE ONE WORDING LADDER, with a bottom (Sam, 10 Oct 2026), for when something comes back:
 *
 *   under an hour      "in 10 minutes"   (real minutes, rounded; "in 1 minute")
 *   today, an hour+    "later today"
 *   tomorrow           "tomorrow"
 *   2 to 6 days        "on Friday"
 *   7 or more days     "in 9 days"
 *
 * It started at "tomorrow", so a card held for ten minutes had no wording and fell through to a
 * date. The minute rung wins over the calendar (23:50 to 00:20 is "in 30 minutes", not
 * "tomorrow"); from an hour up it is the reader's calendar: "later today" only if the local date
 * is still today, so an hour and a half across midnight reads "tomorrow". The date rungs are
 * `whenText`, so the deck home, session done and the all-cards badge cannot disagree.
 * Something already due is the caller's case ("Due today"); this returns "now" for it.
 */
export function whenFrom(due: number | string | Date, now: number | string | Date, tz: string): string {
  const d = new Date(due).getTime();
  const n = new Date(now).getTime();
  const mins = Math.round((d - n) / 60_000);
  if (d <= n) return "now";
  if (mins < 60) {
    const m = Math.max(1, mins);
    return `in ${m} ${m === 1 ? "minute" : "minutes"}`;
  }
  const dueDay = localDay(d, tz);
  const today = localDay(n, tz);
  if (dueDay === today) return "later today";
  return whenText(dueDay, today);
}

/**
 * The line under the headline. Screen 10: "10 cards in this deck, from this document."
 * Screen 11: "Nothing due today. Your next 6 cards are due tomorrow." With nothing due at all
 * the second sentence is dropped entirely: never "in 0 days", never "none are due".
 */
/** Seven days: where "All caught up" changes shape (screen 11b). */
export const FAR_AFTER_DAYS = 7;

/**
 * The real variable behind "All caught up" is how far away the next card is (Sam, 10 Oct 2026):
 * a deck with cards and nothing scheduled does not exist, because Got it pushes a card further out
 * and never finishes it. One screen, two shapes, driven by the real next-due date: within the week
 * (screen 11) or a week or more away (screen 11b). Held cards are not "next"; the date is the next
 * day with something due, the same one Review early pulls.
 */
export function deckFar(s: DeckSummary, screen: DeckScreen, today: string): boolean {
  return screen === "caught_up" && s.nextDueDate !== null && s.nextDueCount > 0 && dayGap(s.nextDueDate, today) >= FAR_AFTER_DAYS;
}

/**
 * How long until the next card, for 11b's sentence. ONE rounding rule, no bands (Sam, 10 Oct 2026):
 *
 *   7 to 24 days     the nearest week:   "a week", "two weeks", "three weeks"
 *   25 days onward   the nearest month:  "a month", "two months", ...
 *   11 months on     "a year"
 *
 * Nobody counts past about three weeks before switching to months: a deck back in eight weeks reads as
 * "two months" to every reader. So 9 days is "a week", 20 is "three weeks", 26 is "a month", 50 is
 * "two months". Months are 30 days.
 *
 * **This is deliberately APPROXIMATE, and deliberately not the badge's wording.** A card's badge says
 * "Due in 9 days": it answers a question about ONE card and is exact. This sentence summarises a whole
 * deck and rounds, because nobody planning their week needs the ninth day. Same card, two phrasings,
 * both right. Do not flatten them into one.
 */
export function farSpan(gapDays: number): string {
  if (gapDays < 25) {
    const weeks = Math.max(1, Math.round(gapDays / 7));
    return ["", "a week", "two weeks", "three weeks"][weeks] ?? "three weeks";
  }
  const months = Math.round(gapDays / 30); // 25 days or more rounds to at least 1
  if (months >= 11) return "a year";
  return `${["", "a", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][months]} ${months === 1 ? "month" : "months"}`;
}

/** 11b's line. */
export function farLine(nextDueDate: string, today: string, media: MediaNoun | null = null): string {
  return `Nothing comes back for ${farSpan(dayGap(nextDueDate, today))} \u2014 you\u2019ve worked through everything this ${thingOf(media)} gave you.`;
}

export function deckLine(s: DeckSummary, screen: DeckScreen, today: string, media: MediaNoun | null = null): string {
  if (screen === "first") return deckCopy(media).firstBody;
  if (screen === "ready") return DECK_COPY.readyBody;
  if (screen === "due") return `${cards(s.inDeck)} in this deck, from this ${thingOf(media)}.`;
  if (s.nextDueDate === null || s.nextDueCount === 0) return "Nothing due today.";
  if (deckFar(s, screen, today)) return farLine(s.nextDueDate, today, media);
  return `Nothing due today. Your next ${cards(s.nextDueCount)} ${s.nextDueCount === 1 ? "is" : "are"} due ${whenText(s.nextDueDate, today)}.`;
}

/** "4 new · 4 learning · 2 known", on the due screen only. */
export function deckShape(s: DeckSummary): string {
  return `${s.newCount} new · ${s.learningCount} learning · ${s.knownCount} known`;
}

export function showsWaitingNote(s: DeckSummary, screen: DeckScreen): boolean {
  return screen === "due" && s.oldestOverdueDays >= WAITING_NOTE_AFTER_DAYS;
}

/** The button: Start review, or Review early when nothing is due and something will be. */
export function deckAction(s: DeckSummary, screen: DeckScreen): string | null {
  if (screen === "first") return DECK_COPY.firstCta;
  if (screen === "caught_up") return s.nextDueCount > 0 ? DECK_COPY.reviewEarly : null;
  return DECK_COPY.startReview;
}

/** The two rows at the foot of screens 10 and 11 (not on 05, which is about starting). */
export function showsDeckRows(screen: DeckScreen): boolean {
  return screen === "due" || screen === "caught_up";
}

/**
 * The waiting screen: the last card was brought back for a minute, the counter holds
 * at 1, and the session cannot end yet (`lib/flashcard-session.ts`). **The words are
 * mine, flagged**: the design has no frame for this moment.
 */
export function waitingCopy(count: number, secondsUntilNext: number): { title: string; line: string } {
  const m = Math.floor(secondsUntilNext / 60);
  const sec = String(secondsUntilNext % 60).padStart(2, "0");
  return {
    title: count === 1 ? "You’re waiting on one card" : `You’re waiting on ${count} cards`,
    line: `${count === 1 ? "It comes" : "The first comes"} back in ${m}:${sec}.`,
  };
}

/** The review header: cards still owed, including the one on screen ("10 cards left"). */
export function leftLabel(owed: number): string {
  return `${owed} ${owed === 1 ? "card" : "cards"} left`;
}

export const WAITING_LEAVE = "Finish for now";

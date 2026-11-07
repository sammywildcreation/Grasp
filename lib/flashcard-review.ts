import type { DeckSummary } from "./flashcard-deck";
import { dayGap, weekdayName, whenFrom, whenText } from "./flashcard-deck";
import type { Outcome } from "./flashcard-session";
import type { MediaNoun } from "./source-noun";

/**
 * The review and all-cards screens' data and words: screens 07-09 and 12 of
 * "Flashcards — how it should work". Pure, so the strings and the shapes the database
 * returns are tested apart from any component.
 */
export type ReviewCard = {
  id: string;
  position: number;
  question: string;
  answer: string;
  /** Grasp's own words. NOT a quotation, and shown apart from the evidence. */
  explanation: string;
  page: number;
  /** A card of timed media cites the stretch it came from, as real times; its `page` is then 0 and never shown. */
  time?: { startMs: number; endMs: number } | null;
  /** Verbatim sentences from the cited page, as stored. */
  evidence: { text: string }[];
  reps: number;
  isNew: boolean;
};

const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0)) || 0;

/** `flashcard_deck_summary` returns one row; every count is an integer, the date a string or null. */
export function parseSummary(row: Record<string, unknown> | null | undefined): DeckSummary | null {
  if (!row) return null;
  return {
    inDeck: num(row.in_deck),
    dueToday: num(row.due_today),
    newCount: num(row.new_count),
    learningCount: num(row.learning_count),
    knownCount: num(row.known_count),
    dueTomorrow: num(row.due_tomorrow),
    nextDueDate: typeof row.next_due_date === "string" ? row.next_due_date : null,
    nextDueCount: num(row.next_due_count),
    oldestOverdueDays: num(row.oldest_overdue_days),
  };
}

/** `flashcard_review_queue` rows, in the order the database chose. A row that is not a card is dropped. */
export function parseQueue(rows: unknown): ReviewCard[] {
  if (!Array.isArray(rows)) return [];
  const out: ReviewCard[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    if (typeof r?.card_id !== "string" || typeof r.question !== "string" || typeof r.answer !== "string") continue;
    const ev = Array.isArray(r.evidence) ? (r.evidence as { text?: unknown }[]) : [];
    out.push({
      id: r.card_id,
      position: num(r.card_position),
      question: r.question,
      answer: r.answer,
      explanation: typeof r.explanation === "string" ? r.explanation : "",
      page: num(r.page),
      evidence: ev.filter((e) => typeof e?.text === "string").map((e) => ({ text: e.text as string })),
      reps: num(r.reps),
      isNew: r.is_new === true,
    });
  }
  return out;
}

/**
 * A card of timed media has no page: the queue returns it with a null `page`, and its times are read from the table (the review
 * functions are untouched, so the verified schedule is too). Which cards those are, from the raw queue rows.
 */
export function idsNeedingTimes(rows: unknown): string[] {
  if (!Array.isArray(rows)) return [];
  return (rows as Record<string, unknown>[])
    .filter((r) => typeof r?.card_id === "string" && (r.page === null || r.page === undefined))
    .map((r) => r.card_id as string);
}

/** Puts the times read from `flashcards` on the cards that have no page. A card with a page is returned as it was. */
export function applyTimes(cards: ReviewCard[], times: unknown): ReviewCard[] {
  const byId = new Map<string, { startMs: number; endMs: number }>();
  for (const t of Array.isArray(times) ? (times as Record<string, unknown>[]) : []) {
    if (typeof t?.id === "string" && typeof t.start_ms === "number" && typeof t.end_ms === "number") {
      byId.set(t.id, { startMs: t.start_ms, endMs: t.end_ms });
    }
  }
  return cards.map((c) => (byId.has(c.id) ? { ...c, time: byId.get(c.id)! } : c));
}

/** What the all-cards screen says under its title. For timed media each card is tied to the MOMENT it came from. */
export function allCardsLineFor(media: MediaNoun | null): string {
  return media
    ? "Every card in this deck, in full. Read-only — each card stays tied to the moment it came from."
    : REVIEW_COPY.allCardsLine;
}

/** The reader's calendar date (YYYY-MM-DD) for an instant, in their time zone. */
export function localDate(iso: string | Date | number, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    typeof iso === "string" ? new Date(iso) : iso,
  );
}

/** `today` plus whole calendar days, as YYYY-MM-DD (no clock, no time zone: dates only). */
export function addDays(date: string, days: number): string {
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10) + days));
  return d.toISOString().slice(0, 10);
}

const sentence = (w: string) => w.replace(/^on /, "").replace(/^./, (c) => c.toUpperCase());

/** How the reader last rated a card, from the event log (`flashcard_ratings`): null if never. */
export type LastRating = "got_it" | "bring_back" | null;

/** The latest rating of each card from `flashcard_ratings` rows, by `rated_at`, not by the order they arrive in. */
export function lastRatings(rows: { card_id: string; rating: string; rated_at: string }[]): Map<string, "got_it" | "bring_back"> {
  const best = new Map<string, { at: number; rating: "got_it" | "bring_back" }>();
  for (const r of rows) {
    if (r.rating !== "got_it" && r.rating !== "bring_back") continue;
    const at = Date.parse(r.rated_at);
    const cur = best.get(r.card_id);
    if (!cur || at > cur.at) best.set(r.card_id, { at, rating: r.rating });
  }
  return new Map([...best].map(([k, v]) => [k, v.rating]));
}

/**
 * The badge on a card of the all-cards screen (12). It speaks ONLY WHEN IT HAS SOMETHING TO SAY
 * (Sam, 10 Oct 2026, from the real session), four cases and no others:
 *
 *   never reviewed                          "Not seen yet"
 *   due right now                           "Due today"
 *   brought back, not yet returned          the real wait, on the one ladder (`whenFrom`):
 *                                           "Due in 10 minutes", "Due later today", "Due tomorrow",
 *                                           "Due Friday", "Due in 9 days"
 *   cleared, nothing waiting                NO BADGE (null)
 *
 * It reports WHAT THE READER ASKED FOR, not what the scheduler decided: a cleared card due Tuesday
 * shows nothing, a card the reader sent to "2 days" shows Tuesday. That asymmetry is intended.
 *
 * **"Brought back" is the card's LAST RATING, never `reps === 0` (Sam, 10 Oct 2026).** `reps` exists
 * to drive the intervals and this badge exists to report intent; they agree today only by the
 * coincidence of the reset rule, so a scheduling change would silently rewrite what the screen says
 * with no test watching that link. This function does not read `reps` at all, and a test pins it.
 * "Due" is the reader's calendar, as the deck home counts it, so it agrees with the queue.
 */
export function cardStateLabel(c: { dueAt: string | null; lastRating: LastRating }, now: number, tz: string): string | null {
  if (c.dueAt === null) return "Not seen yet";
  const due = new Date(c.dueAt).getTime();
  if (c.lastRating === "bring_back") {
    if (due <= now) return "Due today";
    return `Due ${whenFrom(due, now, tz).replace(/^on /, "")}`;
  }
  // got it (or no rating on record): the date is the scheduler's, so only "due now" is said
  return localDate(c.dueAt, tz) <= localDate(now, tz) ? "Due today" : null;
}

/**
 * The badge on a card of the session-done screen (09). A card brought back for a day or two reads
 * from its real due date on the same ladder as everything else, so the same card cannot say
 * "Friday" here and "In 2 days" beside it: tomorrow, then the weekday. A card left waiting on its
 * minutes shows the real wait ("In 10 minutes", "Later today"), or "Due today" once it is up.
 * A card cleared has "Cleared", and a card never seen is "Not seen yet".
 */
export function outcomeBadge(o: Outcome, now: number, tz: string): string | null {
  switch (o.kind) {
    case "cleared":
      return "Cleared";
    case "later": {
      const today = localDate(now, tz);
      const date = addDays(today, o.days);
      return sentence(whenText(date, today));
    }
    case "not_seen":
      return "Not seen yet";
    case "due_soon":
      return o.readyAt <= now ? "Due today" : sentence(whenFrom(o.readyAt, now, tz));
  }
}

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const word = (n: number) => (n <= 10 ? WORDS[n] : String(n));

/**
 * Session done when nothing is due tomorrow but something is coming later (frame 09b,
 * "Session done: later than tomorrow"): the same sentence with the real day in it, and the
 * tile that said "Due tomorrow" says "Due Friday". It is the next-due wording ruling
 * (`whenText`) applied here: "on Friday" from two to six days, "in 9 days" from seven.
 */
export type LaterDue = { count: number; when: string; tileLabel: string };

export function laterDue(
  deck: { dueTomorrow: number; nextDueDate: string | null; nextDueCount: number } | null,
  today: string,
): LaterDue | null {
  if (!deck || deck.dueTomorrow > 0 || deck.nextDueDate === null || deck.nextDueCount <= 0) return null;
  const gap = dayGap(deck.nextDueDate, today);
  if (gap < 2) return null;
  return {
    count: deck.nextDueCount,
    when: whenText(deck.nextDueDate, today),
    tileLabel: gap <= 6 ? `Due ${weekdayName(deck.nextDueDate)}` : `Due in ${gap} days`,
  };
}

/**
 * Screen 09's paragraph: "You reviewed 10 cards, and 2 came back during the session. Six
 * are due tomorrow — come back then and they will be waiting." The singular forms, and the
 * sentences for no returns and nothing due tomorrow, are **mine, flagged**: the frame
 * draws one case. With nothing tomorrow but cards later (09b): "Six come back on Friday —
 * open the deck then and they will be waiting."
 */
export function doneLine(reviewed: number, cameBack: number, dueTomorrow: number, later: LaterDue | null = null): string {
  const cards = (n: number) => `${n} ${n === 1 ? "card" : "cards"}`;
  const first =
    cameBack > 0
      ? `You reviewed ${cards(reviewed)}, and ${cameBack} came back during the session.`
      : `You reviewed ${cards(reviewed)}.`;
  if (dueTomorrow > 0) {
    return `${first} ${word(dueTomorrow)} ${dueTomorrow === 1 ? "is" : "are"} due tomorrow — come back then and ${
      dueTomorrow === 1 ? "it" : "they"
    } will be waiting.`;
  }
  if (later) {
    return `${first} ${word(later.count)} ${later.count === 1 ? "comes" : "come"} back ${later.when} — open the deck then and ${
      later.count === 1 ? "it" : "they"
    } will be waiting.`;
  }
  return first;
}

export const REVIEW_COPY = {
  // Screen 06 / 07 / 08 strips and buttons, verbatim from the frames.
  tryStrip: "Try to answer, then check",
  answerStrip: "Answer",
  returningStrip: "Back again — you said Again on this one earlier",
  showAnswer: "Show answer",
  showQuestion: "Show question",
  gotIt: "Got it — next card",
  bringBack: "Not quite? Bring it back in:",
  hideExplanation: "Hide Explanation",
  showExplanation: "Show Explanation",
  // Screen 09 and 12.
  doneTitle: "Nice work",
  reviewed: "Reviewed",
  cameBack: "Came back",
  dueTomorrow: "Due tomorrow",
  inDeck: "In deck",
  done: "Done",
  allCards: "All cards",
  allCardsLine: "Every card in this deck, in full. Read-only — each card stays tied to the page it came from.",
  back: "Back",
  question: "Question",
  response: "Response",
  explanation: "Explanation",
  source: "Source",
  // The same verb as the review card: "Show answer" means one thing in this product.
  // "Hide answer" is mine, flagged: the frames draw only the first.
  hideAnswer: "Hide answer",
  // Mine, flagged: the design has no frame for these two moments.
  startFailed: "Couldn’t start your review.",
  saveFailed: "Couldn’t save your last answer.",
  deckFailed: "Couldn\u2019t load your cards.",
  tryAgain: "Try again",
} as const;

export const DELAYS = [
  { delay: 1, label: "1 min" },
  { delay: 10, label: "10 min" },
  { delay: 1440, label: "1 day" },
  { delay: 2880, label: "2 days" },
] as const;

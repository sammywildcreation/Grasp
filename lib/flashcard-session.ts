/**
 * The review session's queue: pure state, no clock of its own (every operation is told
 * the time), no network. The rules are Sam's, FLASHCARDS-UI.md (8 Oct 2026).
 *
 * **The counter is cards still owed in THIS session, including the one on screen.**
 *   - Got it                      -> the card is settled; the counter DROPS.
 *   - Bring it back in 1 / 10 min -> the card re-enters the queue; the counter HOLDS.
 *   - Bring it back in 1 / 2 days -> the card is settled for today; the counter DROPS.
 *   - It never goes up.
 *
 * Whether a bring-back re-enters the queue is a property of its delay alone
 * (`reQueues`), so no caller can decide it differently.
 *
 * **The last card, brought back for a minute.** The counter holds at 1, the session
 * cannot end, and the card is not due yet. There is a third phase for exactly that
 * moment, `waiting`, which is neither a card nor done: the screen says what it is
 * waiting on and for how long (`waitingInfo`), the card comes back by itself when its
 * minute is up (`tick`), and the reader may leave (`finish`), which loses nothing
 * because the rating is already saved with its own due date. A spinner, or a dead
 * screen, would be the system hiding a fact it knows.
 *
 * Scheduling (due dates, the ladder) lives in the database (`rate_flashcard`); this
 * module only decides what is on screen and what is owed.
 */
export type BringBackDelay = 1 | 10 | 1440 | 2880;

export type Rating =
  | { kind: "got_it" }
  | { kind: "bring_back"; delay: BringBackDelay };

/** A minute-scale bring-back comes back before the session ends; a day-scale one does not. */
export function reQueues(delay: BringBackDelay): boolean {
  return delay <= 10;
}

type Waiting = { id: string; readyAt: number };
type Last = { rating: "got_it" | "bring_back"; delay: BringBackDelay | null; /** when it was rated (ms) */ at: number };

export type SessionState = {
  /** Cards not yet shown, in the order they will be. */
  pending: string[];
  /** Cards brought back in minutes, with the time they come back. */
  waiting: Waiting[];
  /** The card on screen, or null (waiting for one, or finished). */
  current: string | null;
  /** The answer is showing. Rating is only possible then. */
  revealed: boolean;
  /** Times each card has been put on screen. */
  shown: Record<string, number>;
  /** The latest rating of each card rated this session. */
  last: Record<string, Last>;
  /** Cards brought back for minutes at least once: they "came back" into the queue, whether
      or not the reader stayed to see them again. */
  requeued: Record<string, true>;
  /** The reader left, or nothing is left to do. */
  ended: boolean;
};

export type Phase = "card" | "waiting" | "done";

/** Cards still owed, including the one on screen. */
export function owed(s: SessionState): number {
  return s.pending.length + s.waiting.length + (s.current === null ? 0 : 1);
}

export function phase(s: SessionState): Phase {
  if (s.ended) return "done";
  if (s.current !== null) return "card";
  if (s.waiting.length > 0) return "waiting";
  return "done";
}

/** The next card: one whose minute is up first (it has waited longest), then the queue. */
function advance(s: SessionState, now: number): SessionState {
  if (s.ended) return { ...s, current: null, revealed: false };
  const ready = s.waiting
    .filter((w) => w.readyAt <= now)
    .sort((a, b) => a.readyAt - b.readyAt)[0];
  let id: string | null = null;
  let pending = s.pending;
  let waiting = s.waiting;
  if (ready) {
    id = ready.id;
    waiting = s.waiting.filter((w) => w !== ready);
  } else if (s.pending.length > 0) {
    id = s.pending[0];
    pending = s.pending.slice(1);
  }
  if (id === null) return { ...s, current: null, revealed: false, ended: s.waiting.length === 0 };
  return {
    ...s,
    pending,
    waiting,
    current: id,
    revealed: false,
    shown: { ...s.shown, [id]: (s.shown[id] ?? 0) + 1 },
  };
}

export function start(ids: string[], now: number): SessionState {
  return advance(
    { pending: [...ids], waiting: [], current: null, revealed: false, shown: {}, last: {}, requeued: {}, ended: false },
    now,
  );
}

export function reveal(s: SessionState): SessionState {
  if (s.current === null) throw new Error("no card to reveal");
  return { ...s, revealed: true };
}

/**
 * Rate the card on screen. The buttons exist only once the answer has been shown
 * (rating a card whose answer you have not seen is meaningless), so rating before
 * that is a bug in the caller, not something to quietly accept.
 */
export function rate(s: SessionState, rating: Rating, now: number): SessionState {
  if (s.current === null) throw new Error("no card to rate");
  if (!s.revealed) throw new Error("the answer has not been shown");
  const id = s.current;
  const last: Record<string, Last> = {
    ...s.last,
    [id]: rating.kind === "got_it" ? { rating: "got_it", delay: null, at: now } : { rating: "bring_back", delay: rating.delay, at: now },
  };
  const held = rating.kind === "bring_back" && reQueues(rating.delay);
  const waiting = held ? [...s.waiting, { id, readyAt: now + rating.delay * 60_000 }] : s.waiting;
  const requeued = held ? { ...s.requeued, [id]: true as const } : s.requeued;
  return advance({ ...s, current: null, revealed: false, waiting, last, requeued }, now);
}

/** Time has passed: if nothing is on screen and a card's minute is up, show it. */
export function tick(s: SessionState, now: number): SessionState {
  if (s.ended || s.current !== null) return s;
  return advance(s, now);
}

/** While waiting: how many cards, and how long until the first comes back. */
export function waitingInfo(s: SessionState, now: number): { count: number; secondsUntilNext: number } | null {
  if (phase(s) !== "waiting") return null;
  const next = Math.min(...s.waiting.map((w) => w.readyAt));
  return { count: s.waiting.length, secondsUntilNext: Math.max(0, Math.ceil((next - now) / 1000)) };
}

/**
 * The reader leaves. Nothing is lost: every rating is already saved with its own due
 * date, so a card waiting on its minute is simply due again soon.
 */
export function finish(s: SessionState): SessionState {
  return { ...s, current: null, revealed: false, ended: true };
}

/** The card on screen is one that came back (frame 08: "You said Again, so here it is"). */
export function isReturning(s: SessionState): boolean {
  return s.current !== null && (s.shown[s.current] ?? 0) > 1;
}

export type Outcome =
  | { kind: "cleared" }
  | { kind: "later"; days: 1 | 2 }
  /** brought back for minutes and still waiting: `readyAt` is when it comes back (ms), the real wait */
  | { kind: "due_soon"; readyAt: number }
  | { kind: "not_seen" };

/** How a card stands at the end: the badge on the session-done screen. */
export function outcome(s: SessionState, id: string): Outcome {
  const l = s.last[id];
  if (!l) return { kind: "not_seen" };
  if (l.rating === "got_it") return { kind: "cleared" };
  if (l.delay === 1440) return { kind: "later", days: 1 };
  if (l.delay === 2880) return { kind: "later", days: 2 };
  return { kind: "due_soon", readyAt: l.at + (l.delay ?? 0) * 60_000 };
}

/**
 * Reviewed, and how many came back, for the session-done screen.
 *
 * **Reviewed counts a card once**, however many times it was rated. **Came back counts every
 * card that was brought back for minutes**, including one the reader left held with "Finish
 * for now": it did come back, into the queue (Sam, 10 Oct 2026). A card is therefore in both
 * numbers, and in "Reviewed" only once.
 */
export function sessionCounts(s: SessionState): { reviewed: number; cameBack: number } {
  return {
    reviewed: Object.keys(s.last).length,
    cameBack: Object.keys(s.requeued).length,
  };
}

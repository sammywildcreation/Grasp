"use client";

import { Button } from "./Button";
import { WAITING_LEAVE, leftLabel, waitingCopy } from "@/lib/flashcard-deck";

/**
 * The moment the last card in the queue was brought back for a minute: the counter
 * holds, the session cannot end, and the card is not due yet. It says what it is waiting
 * on and for how long, and brings the card back by itself (the caller ticks the queue).
 * "Finish for now" is the PRIMARY action (Sam, 10 Oct 2026): someone who pressed 10 min is not
 * going to sit and watch 9:58 count down, so the countdown is a quiet line and not the offer.
 * It leaves with nothing lost: the rating is already saved with its own minute-scale due
 * time, so the card is due the moment the deck is opened again (proved in PGlite).
 *
 * **There is no frame for this moment and the words are mine, flagged.** It follows the
 * review screens' header ("10 cards left") so the counter is visibly still owed.
 */
export function FlashcardWaiting({
  owed,
  count,
  secondsUntilNext,
  onLeave,
}: {
  /** Cards still owed: held, not dropped. */
  owed: number;
  count: number;
  secondsUntilNext: number;
  onLeave?: () => void;
}) {
  const copy = waitingCopy(count, secondsUntilNext);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <h3 className="text-cal-2xl text-text-strong-950">{leftLabel(owed)}</h3>
      <div
        className="flex flex-1 flex-col items-center justify-center gap-2 text-center"
        role="status"
        aria-live="polite"
      >
        <p className="text-cal-lg text-text-strong-950">{copy.title}</p>
        <p className="text-small text-text-sub-600">{copy.line}</p>
      </div>
      <Button onClick={onLeave}>{WAITING_LEAVE}</Button>
    </div>
  );
}

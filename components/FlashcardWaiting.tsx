"use client";

import Image from "next/image";
import { Button } from "./Button";
import { FlashcardCard } from "./FlashcardCard";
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
    <div className="flex min-h-0 flex-1 flex-col gap-4 border-t border-dashed border-stroke-soft-200 pt-4">
      <h3 className="text-cal-2xl text-text-strong-950">{leftLabel(owed)}</h3>
      {/* The card of the review screens, with what it is waiting on in the strip (08b). */}
      <FlashcardCard strip={copy.title} className="flex-1">
        <div
          className="flex flex-1 flex-col items-center justify-center gap-5.5 px-5.5 py-10 text-center"
          role="status"
          aria-live="polite"
        >
          <Image src="/illustrations/card-front.png" alt="" width={118} height={118} className="rounded-full dark:hidden" />
          <Image src="/illustrations/card-front-dark.png" alt="" width={118} height={118} className="hidden rounded-full dark:block" />
          <p className="text-onest-medium-xl text-text-strong-950">{copy.line}</p>
        </div>
      </FlashcardCard>
      <Button onClick={onLeave}>{WAITING_LEAVE}</Button>
    </div>
  );
}

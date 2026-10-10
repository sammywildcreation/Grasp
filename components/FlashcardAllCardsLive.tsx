"use client";

import { FlashcardAllCards, type AllCard } from "./FlashcardAllCards";
import { useReaderClock } from "@/lib/use-reader-clock";

/**
 * All cards on the reader's own live clock (`useReaderClock`), the way the panel mounts it.
 * Used by the style guide so the overnight case can be driven in a real browser: mount, move
 * the clock past midnight, return to the tab, and the badges move.
 */
export function FlashcardAllCardsLive({ cards }: { cards: AllCard[] }) {
  const { now, tz } = useReaderClock();
  return <FlashcardAllCards cards={cards} now={now} tz={tz} />;
}

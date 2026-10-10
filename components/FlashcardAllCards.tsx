"use client";

import { Button } from "./Button";
import { scrollToSourcePage } from "@/lib/source-view";
import { REVIEW_COPY, cardStateLabel } from "@/lib/flashcard-review";

/**
 * All cards in full (screen 12): the whole deck, read-only. Question, Response,
 * Explanation and Source, plus when the card comes back. **Read-only is the point and
 * there is no control to edit or remove**: every card stays tied to the page it came
 * from, and letting someone rewrite one while keeping its page reference would break
 * that quietly. (The database enforces it too: cards are select-only for their owner.)
 *
 * "Key concept" is not shown: nothing writes it, and the frame has dropped it.
 */
export type AllCard = {
  id: string;
  position: number;
  question: string;
  answer: string;
  explanation: string;
  page: number;
  dueAt: string | null;
};

export function FlashcardAllCards({
  cards,
  today,
  tz,
  onBack,
}: {
  cards: AllCard[];
  /** The reader's local date, YYYY-MM-DD. */
  today: string;
  tz: string;
  onBack?: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        <div className="flex flex-col gap-2">
          <h3 className="text-cal-2xl text-text-strong-950">{REVIEW_COPY.allCards}</h3>
          <p className="text-body text-text-sub-600">{REVIEW_COPY.allCardsLine}</p>
        </div>
        <ul className="flex flex-col gap-3">
          {cards.map((c) => (
            <li key={c.id} className="flex flex-col gap-4 rounded-14 bg-bg-soft-200 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-ui-label text-text-sub-600">Card {c.position}</span>
                <span className="rounded-6 border border-stroke-soft-200 bg-bg-white-0 px-2 py-px text-caption text-text-strong-950">
                  {cardStateLabel(c, today, tz)}
                </span>
              </div>
              <Field label={REVIEW_COPY.question}>{c.question}</Field>
              <Field label={REVIEW_COPY.response}>{c.answer}</Field>
              <Field label={REVIEW_COPY.explanation}>{c.explanation}</Field>
              <div className="flex flex-col gap-2">
                <p className="text-ui-label text-text-strong-950">{REVIEW_COPY.source}</p>
                {/* Plain text, as the frame draws it (Sam, 10 Oct 2026): no chip. Pressing it
                    still takes the reader to the page. */}
                <button
                  type="button"
                  onClick={() => scrollToSourcePage(c.page)}
                  className="cursor-pointer self-start ps-3 text-left text-small text-text-strong-950"
                >
                  Page {c.page}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <Button variant="ghostSoft" onClick={onBack} className="shrink-0">
        {REVIEW_COPY.back}
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: string }) {
  if (!children) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-ui-label text-text-strong-950">{label}</p>
      <p className="ps-3 text-small text-text-strong-950 [word-break:break-word]">
        {children}
      </p>
    </div>
  );
}

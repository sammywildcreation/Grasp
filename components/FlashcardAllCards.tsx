"use client";

import { useState } from "react";
import { Button } from "./Button";
import { useUnitWords } from "./SourceUnit";
import { scrollToSourcePage } from "@/lib/source-view";
import { REVIEW_COPY, allCardsLineFor, cardStateLabel, type LastRating } from "@/lib/flashcard-review";
import { formatMediaTime } from "@/lib/media-time";
import { seekSourceTime } from "@/lib/source-view";
import type { MediaNoun } from "@/lib/source-noun";

/**
 * All cards in full (screen 12): the whole deck, read-only. Question, Response,
 * Explanation and Source, plus when the card comes back. **Read-only is the point and
 * there is no control to edit or remove**: every card stays tied to the page it came
 * from, and letting someone rewrite one while keeping its page reference would break
 * that quietly. (The database enforces it too: cards are select-only for their owner.)
 *
 * **Reveal on tap (Sam, 10 Oct 2026):** each row shows its question, its page and its state; the
 * response and the explanation are behind the card's own "Show answer" (the same verb as the
 * review card). Rejected: hiding answers only for cards that are due, which makes the screen change
 * with the date and breaks "every card in this deck, in full".
 *
 * Four fields, no more (Sam, 10 Oct 2026): Question, Response, Explanation, Source. "Key concept" is
 * removed from the frame; the section-heading idea will change what Source says, not add a row.
 */
export type AllCard = {
  id: string;
  position: number;
  question: string;
  answer: string;
  explanation: string;
  page: number;
  /** A card of timed media cites its moment (its `page` is then 0 and never shown). */
  time?: { startMs: number; endMs: number } | null;
  dueAt: string | null;
  /** How the reader last rated it (the badge reports intent, not the scheduler's count). */
  lastRating: LastRating;
};

export function FlashcardAllCards({
  cards,
  now,
  tz,
  media = null,
  onBack,
}: {
  cards: AllCard[];
  /** The source's noun when it is timed media: each card then cites a moment, never a page. */
  media?: MediaNoun | null;
  /** The reader's clock (ms), kept current by `useReaderClock`: the badges are worked out from it. */
  now: number;
  tz: string;
  onBack?: () => void;
}) {
  // Per card, and not remembered: opening one card opens no other, and leaving the screen forgets.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const w = useUnitWords();
  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        <div className="flex flex-col gap-2">
          <h3 className="text-cal-2xl text-text-strong-950">{REVIEW_COPY.allCards}</h3>
          <p className="text-body text-text-sub-600">{w(allCardsLineFor(media))}</p>
        </div>
        <ul className="flex flex-col gap-3">
          {cards.map((c) => {
            const shown = open.has(c.id);
            const badge = cardStateLabel(c, now, tz);
            return (
              <li key={c.id} className="flex flex-col gap-4 rounded-14 bg-bg-soft-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-ui-label text-text-sub-600">Card {c.position}</span>
                  {badge ? (
                    <span className="rounded-6 border border-stroke-soft-200 bg-bg-white-0 px-2 py-px text-caption text-text-strong-950">
                      {badge}
                    </span>
                  ) : null}
                </div>
                <Field label={REVIEW_COPY.question}>{c.question}</Field>
                <div className="flex flex-col gap-2">
                  <p className="text-ui-label text-text-strong-950">{REVIEW_COPY.source}</p>
                  {/* Plain text, as the frame draws it: no chip, no drop-down. Pressing it still
                      scrolls the document to the page. */}
                  {media ? (
                    // Timed media: the moment the card came from, as plain text that plays the source from there.
                    c.time ? (
                      <button
                        type="button"
                        onClick={() => seekSourceTime(c.time!.startMs)}
                        aria-label={`Play from ${formatMediaTime(c.time.startMs)}`}
                        className="cursor-pointer rounded-12 bg-bg-white-0 p-3 text-left text-small text-text-strong-950"
                      >
                        {formatMediaTime(c.time.startMs)}–{formatMediaTime(c.time.endMs)}
                      </button>
                    ) : null
                  ) : (
                    <button
                      type="button"
                      onClick={() => scrollToSourcePage(c.page)}
                      className="cursor-pointer rounded-12 bg-bg-white-0 p-3 text-left text-small text-text-strong-950"
                    >
                      {w("Page")} {c.page}
                    </button>
                  )}
                </div>
                {/* The response and the explanation sit behind the card's own "Show answer", so an
                    answer cannot be read by scrolling and can always be had in one tap. */}
                <div>
                  <Button variant="outline" onClick={() => toggle(c.id)} aria-expanded={shown}>
                    {shown ? REVIEW_COPY.hideAnswer : REVIEW_COPY.showAnswer}
                  </Button>
                </div>
                {shown ? (
                  <>
                    <Field label={REVIEW_COPY.response}>{c.answer}</Field>
                    <Field label={REVIEW_COPY.explanation}>{c.explanation}</Field>
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      {/* The footer's ground is the panel's own and runs under the row to the panel's bottom edge
          (the panel pads its content 16px, 24px from xl): a row with a background of its own would
          leave that gap showing whatever scrolls behind it. */}
      <div className="-mx-4 -mb-4 shrink-0 bg-bg-white-0 px-4 pb-4 xl:-mx-6 xl:-mb-6 xl:px-6 xl:pb-6">
        <Button variant="ghostSoft" onClick={onBack} className="w-49">
          {REVIEW_COPY.back}
        </Button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: string }) {
  if (!children) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-ui-label text-text-strong-950">{label}</p>
      <p className="rounded-12 bg-bg-white-0 p-3 text-small text-text-strong-950 [word-break:break-word]">{children}</p>
    </div>
  );
}

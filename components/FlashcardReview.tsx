"use client";

import Image from "next/image";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { PageChip } from "./PageChip";
import { displayEvidence } from "@/lib/evidence";
import { leftLabel } from "@/lib/flashcard-deck";
import { DELAYS, REVIEW_COPY, type ReviewCard } from "@/lib/flashcard-review";
import type { Rating } from "@/lib/flashcard-session";

/**
 * One card of a review: 06 (the question alone), 07 (the answer, its page, and the two
 * decisions) and 08 (a card that came back), from "Flashcards — how it should work".
 * One component, because they are one card in three moments.
 *
 * **There is no separate Next.** Every path on the back advances: "Got it — next card",
 * or one of the four bring-it-back-in buttons. The rating buttons exist only once the
 * answer has been shown: rating a card whose answer you have not seen is meaningless.
 *
 * **The counter is cards still owed, including the one on screen** (`leftLabel`).
 *
 * **The document's words and Grasp's are told apart.** The page chip and the verbatim
 * evidence sit in their own card as quotations (a rule and quotation marks), and the
 * explanation, which is Grasp's own and unchecked, is plain text beside the toggle. The
 * frame draws one card; this splits it because the two are different kinds of claim.
 * The toggle hides the explanation only: the citation never hides.
 *
 * The strip across the top is `fill/primary` with `text/on-primary` ink. **The frame
 * draws white 14px text on it, which is 3.16:1 and fails AA; flagged for the design to
 * move, as the auth panel's was.**
 */
export function FlashcardReview({
  owed,
  card,
  revealed,
  returning,
  explanationShown,
  onReveal,
  onToggleExplanation,
  onRate,
}: {
  owed: number;
  card: ReviewCard;
  revealed: boolean;
  /** The card came back this session (screen 08's strip). */
  returning: boolean;
  explanationShown: boolean;
  onReveal?: () => void;
  onToggleExplanation?: () => void;
  onRate?: (rating: Rating) => void;
}) {
  const strip = !revealed
    ? returning
      ? REVIEW_COPY.returningStrip
      : REVIEW_COPY.tryStrip
    : REVIEW_COPY.answerStrip;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 border-t border-dashed border-stroke-soft-200 pt-4">
      <h3 className="text-cal-2xl text-text-strong-950">{leftLabel(owed)}</h3>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-14 bg-fill-primary">
        <p className="py-2 text-center text-ui-label text-text-on-primary">{strip}</p>
        <div className="flex min-h-0 flex-1 flex-col rounded-t-14 bg-bg-weak-50">
          {!revealed ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto px-4 py-6 text-center">
              <Image src="/illustrations/card-front.png" alt="" width={118} height={118} className="rounded-full dark:hidden" />
              <Image src="/illustrations/card-front-dark.png" alt="" width={118} height={118} className="hidden rounded-full dark:block" />
              <p className="text-cal-xl text-text-strong-950 [word-break:break-word]">{card.question}</p>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-1 py-4 text-center">
                <p className="text-small text-text-strong-950 [word-break:break-word]">{card.answer}</p>
                {card.explanation ? (
                  <>
                    <Button variant="ghost" onClick={onToggleExplanation} aria-expanded={explanationShown}>
                      <Icon name="eye" className="mr-2 size-4" />
                      {explanationShown ? REVIEW_COPY.hideExplanation : REVIEW_COPY.showExplanation}
                    </Button>
                    {explanationShown ? (
                      <p className="text-small text-text-sub-600 [word-break:break-word]">{card.explanation}</p>
                    ) : null}
                  </>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col gap-2 rounded-12 bg-bg-white-0 p-3">
                <div>
                  <PageChip page={card.page} />
                </div>
                {card.evidence.map((e, i) => (
                  <blockquote
                    key={i}
                    className="border-l-[3px] border-stroke-soft-200 ps-3 text-small text-text-strong-950"
                  >
                    &ldquo;{displayEvidence(e.text)}&rdquo;
                  </blockquote>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {!revealed ? (
        <Button onClick={onReveal}>{REVIEW_COPY.showAnswer}</Button>
      ) : (
        <div className="flex shrink-0 flex-col gap-3">
          <Button onClick={() => onRate?.({ kind: "got_it" })}>{REVIEW_COPY.gotIt}</Button>
          <p className="text-center text-caption text-text-strong-950">{REVIEW_COPY.bringBack}</p>
          <div className="grid grid-cols-4 gap-2">
            {DELAYS.map((d) => (
              <Button
                key={d.delay}
                variant="ghost"
                className="px-2"
                onClick={() => onRate?.({ kind: "bring_back", delay: d.delay })}
              >
                {d.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

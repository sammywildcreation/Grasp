"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "./Button";
import { FlashcardCard } from "./FlashcardCard";
import { Icon } from "./Icon";
import { PageChip } from "./PageChip";
import { TimeRangeChip } from "./TimeRangeChip";
import { displayEvidence } from "@/lib/evidence";
import { leftLabel } from "@/lib/flashcard-deck";
import { DELAYS, REVIEW_COPY, type ReviewCard } from "@/lib/flashcard-review";
import type { Rating } from "@/lib/flashcard-session";
import { FADE_MS, FLIP_MS, canRate, createFlipController } from "@/lib/flashcard-flip";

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
 * **The card turns.** Show answer turns it over and "Show question" turns it back: one
 * card with two faces, each carrying its own orange strip. The turn is presentation only
 * (`lib/flashcard-flip.ts`): it re-fetches nothing, re-orders nothing, counts as no review,
 * and a rating cannot be given until the back is facing and the turn has landed. Under
 * prefers-reduced-motion the faces cross-fade instead.
 *
 * **The document's words and Grasp's are told apart, in two cards.** The page chip and the
 * verbatim evidence sit in the upper card and are never hidden. The explanation, which is
 * Grasp's own and unchecked, is in the lower card, and "Hide Explanation" sits directly
 * above it and hides that card alone (Sam, 10 Oct 2026: a checked quotation tied to a page
 * and unchecked prose must not share a container or a toggle).
 *
 * The strip is `fill/primary` with `text/on-primary` ink, the token the design now binds.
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
  timed = false,
}: {
  /** The source is timed media: the card cites its moment (a chip that plays it), never a page. */
  timed?: boolean;
  owed: number;
  card: ReviewCard;
  /** The answer was already shown when this card appeared: it opens with the back facing. */
  revealed: boolean;
  /** The card came back this session (screen 08's strip). */
  returning: boolean;
  explanationShown: boolean;
  /** Called once, the first time the card is turned to its back. */
  onReveal?: () => void;
  onToggleExplanation?: () => void;
  onRate?: (rating: Rating) => void;
}) {
  const [ctl] = useState(() =>
    createFlipController<Rating>({
      face: revealed ? "back" : "front",
      duration: () => (reducedMotion() ? FADE_MS : FLIP_MS),
      schedule: (fn, ms) => {
        const t = setTimeout(fn, ms);
        return () => clearTimeout(t);
      },
    }),
  );
  ctl.setHandlers({ onReveal, onRate });
  useEffect(() => () => ctl.dispose(), [ctl]);
  const f = useSyncExternalStore(ctl.subscribe, ctl.getSnapshot, ctl.getSnapshot);
  const rateable = canRate(f);
  const ms = reducedMotion() ? FADE_MS : FLIP_MS;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 border-t border-dashed border-stroke-soft-200 pt-4">
      <h3 className="text-cal-2xl text-text-strong-950">{leftLabel(owed)}</h3>

      <div className="flip-scene flex min-h-0 flex-1 flex-col">
        <div
          className="flip-inner grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)]"
          data-face={f.face}
          style={{ "--flip-ms": `${ms}ms` } as React.CSSProperties}
        >
          {/* The strip belongs to the face it is on, and turns with the card. */}
          <FlashcardCard
            className={`flip-face flip-face-front col-start-1 row-start-1 ${f.face === "front" ? "" : "pointer-events-none"}`}
            strip={returning ? REVIEW_COPY.returningStrip : REVIEW_COPY.tryStrip}
            aria-hidden={f.face !== "front"}
            inert={f.face !== "front"}
          >
            <div className="flex flex-1 flex-col items-center justify-center gap-5.5 overflow-y-auto px-5.5 py-10 text-center">
              <Image src="/illustrations/card-front.png" alt="" width={118} height={118} className="rounded-full dark:hidden" />
              <Image src="/illustrations/card-front-dark.png" alt="" width={118} height={118} className="hidden rounded-full dark:block" />
              <p className="text-onest-medium-xl text-text-strong-950 [word-break:break-word]">{card.question}</p>
            </div>
          </FlashcardCard>
          <FlashcardCard
            className={`flip-face flip-face-back col-start-1 row-start-1 ${f.face === "back" ? "" : "pointer-events-none"}`}
            strip={REVIEW_COPY.answerStrip}
            aria-hidden={f.face !== "back"}
            inert={f.face !== "back"}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-1.5">
              <div className="flex flex-1 flex-col items-center justify-center px-1 pb-3 pt-20 text-center">
                <p className="text-onest-regular-xs text-text-strong-950 [word-break:break-word]">{card.answer}</p>
              </div>
              {/* The document's words: the page and the checked quotation, in their own card.
                  Never hidden, and not the explanation's container. */}
              <div className="flex shrink-0 flex-col gap-2.5 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4">
                <div>
                  {timed ? (
                    card.time ? <TimeRangeChip startMs={card.time.startMs} endMs={card.time.endMs} /> : null
                  ) : (
                    <PageChip page={card.page} />
                  )}
                </div>
                {card.evidence.map((e, i) => (
                  <p key={i} className="text-onest-light-xs text-text-strong-950 [word-break:break-word]">
                    &ldquo;{displayEvidence(e.text)}&rdquo;
                  </p>
                ))}
              </div>
              {/* Grasp's words: unchecked, in a card of their own with a toggle of their own. */}
              {card.explanation ? (
                <div className="flex shrink-0 flex-col gap-3">
                  <div>
                    <button
                      type="button"
                      onClick={onToggleExplanation}
                      aria-expanded={explanationShown}
                      className="inline-flex h-9.25 items-center justify-center gap-2 rounded-10 border border-stroke-soft-200 bg-bg-white-0 p-3 text-onest-medium-xs-1 text-text-strong-950 transition-colors hover:bg-hover-weak"
                    >
                      <Icon name="eye" className="size-4.5" />
                      {explanationShown ? REVIEW_COPY.hideExplanation : REVIEW_COPY.showExplanation}
                    </button>
                  </div>
                  {explanationShown ? (
                    <div className="rounded-18 bg-bg-white-0 p-4">
                      <p className="text-onest-light-xs text-text-strong-950 [word-break:break-word]">{card.explanation}</p>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="shrink-0">
                <Button variant="ghost" onClick={ctl.flip} disabled={f.turning}>
                  {REVIEW_COPY.showQuestion}
                </Button>
              </div>
            </div>
          </FlashcardCard>
        </div>
      </div>

      {f.face === "front" ? (
        <Button onClick={ctl.flip} disabled={f.turning}>
          {REVIEW_COPY.showAnswer}
        </Button>
      ) : (
        <div className="flex shrink-0 flex-col gap-3">
          <Button disabled={!rateable} onClick={() => ctl.rate({ kind: "got_it" })}>
            {REVIEW_COPY.gotIt}
          </Button>
          <p className="text-center text-caption text-text-strong-950">{REVIEW_COPY.bringBack}</p>
          <div className="grid grid-cols-4 gap-2">
            {DELAYS.map((d) => (
              <Button
                key={d.delay}
                variant="ghost"
                className="px-2"
                disabled={!rateable}
                onClick={() => ctl.rate({ kind: "bring_back", delay: d.delay })}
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

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

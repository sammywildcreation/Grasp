import { Button } from "./Button";
import { REVIEW_COPY, doneLine, outcomeBadge, type LaterDue } from "@/lib/flashcard-review";
import type { Outcome } from "@/lib/flashcard-session";

/**
 * Session done (screen 09): what happened, in counts. No score: a review queue does not
 * grade the reader, and nothing here says how well they did. The paragraph is a function
 * of three numbers (`doneLine`); the tiles are those and the deck size; each card carries
 * a neutral badge (Cleared, Tomorrow, In 2 days), a state and not a result.
 *
 * "Done" goes back to the deck home; "All cards" opens the whole deck, read-only.
 */
export type DoneCard = { id: string; position: number; question: string; outcome: Outcome };

export function FlashcardDone({
  reviewed,
  cameBack,
  dueTomorrow,
  inDeck,
  later = null,
  now,
  tz,
  cards,
  onDone,
  onAllCards,
}: {
  reviewed: number;
  cameBack: number;
  dueTomorrow: number;
  inDeck: number;
  /** Nothing is due tomorrow but cards come back later (09b). */
  later?: LaterDue | null;
  /** The reader's clock: a card's badge is its real due date or its real wait. */
  now: number;
  tz: string;
  cards: DoneCard[];
  onDone?: () => void;
  onAllCards?: () => void;
}) {
  const tiles: [string, number][] = [
    [REVIEW_COPY.reviewed, reviewed],
    [REVIEW_COPY.cameBack, cameBack],
    [later ? later.tileLabel : REVIEW_COPY.dueTomorrow, later ? later.count : dueTomorrow],
    [REVIEW_COPY.inDeck, inDeck],
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        <div className="flex flex-col gap-2">
          <h3 className="text-cal-2xl text-text-strong-950">{REVIEW_COPY.doneTitle}</h3>
          <p className="text-body text-text-sub-600">{doneLine(reviewed, cameBack, dueTomorrow, later)}</p>
        </div>

        <div className="rounded-14 bg-bg-soft-200 p-2">
          <dl className="grid grid-cols-4 rounded-12 bg-bg-white-0 py-3">
            {tiles.map(([label, n], i) => (
              <div
                key={label}
                className={`flex flex-col items-center gap-3 px-1 text-center ${
                  i > 0 ? "border-l border-dashed border-stroke-soft-200" : ""
                }`}
              >
                <dt className="text-caption text-text-sub-600">{label}</dt>
                <dd className="text-cal-lg text-text-strong-950">{n}</dd>
              </div>
            ))}
          </dl>
        </div>

        <ul className="flex flex-col gap-2 border-t border-dashed border-stroke-soft-200 pt-4">
          {cards.map((c) => {
            const badge = outcomeBadge(c.outcome, now, tz);
            return (
              <li key={c.id} className="flex flex-col gap-3 rounded-12 bg-bg-soft-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-ui-label text-text-sub-600">Card {c.position}</span>
                  {badge ? (
                    <span className="rounded-6 border border-stroke-soft-200 bg-bg-white-0 px-2 py-px text-caption text-text-strong-950">
                      {badge}
                    </span>
                  ) : null}
                </div>
                <p className="text-body text-text-strong-950 [word-break:break-word]">{c.question}</p>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-2">
        <Button variant="ghost" onClick={onDone}>
          {REVIEW_COPY.done}
        </Button>
        <Button onClick={onAllCards}>{REVIEW_COPY.allCards}</Button>
      </div>
    </div>
  );
}

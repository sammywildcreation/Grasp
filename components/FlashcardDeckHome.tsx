"use client";

import { Button } from "./Button";
import { FeatureIcon } from "./FeatureIcon";
import { Icon } from "./Icon";
import { useUnitWords } from "./SourceUnit";
import { StartBlob } from "./GetStarted";
import { FLASHCARDS_ART } from "@/lib/start-art";
import {
  DECK_COPY,
  deckCopy,
  deckAction,
  deckFar,
  deckHeadline,
  deckLine,
  deckScreen,
  deckShape,
  showsDeckRows,
  showsWaitingNote,
  NO_DECK,
  type DeckSummary,
} from "@/lib/flashcard-deck";
import type { MediaNoun } from "@/lib/source-noun";

/**
 * The flashcards home, in four states: 02 (no deck yet), 05 (never studied), 10 (cards due)
 * and 11 (all caught up) of "Flashcards — how it should work". One component, because
 * they are one screen in three states and the words are a function of the counts
 * (`lib/flashcard-deck.ts`).
 *
 * The two rows at the foot (10 and 11 only) are "View all cards in full" and "Make new
 * cards"; the second carries its consequence in its own line, "Replaces the cards you
 * have now", so there is no silent wipe. Both draw the cards glyph, as the frames do.
 * The handlers are optional so the style guide, a Server Component, can render it.
 */
export function FlashcardDeckHome({
  summary,
  hasSessions,
  today,
  loading = false,
  onStart,
  onViewAll,
  onMakeNew,
  media = null,
}: {
  /** The source's noun when it is timed media: "this audio", never "this document". */
  media?: MediaNoun | null;
  /** Null while the counts are loading, or when there is no deck: the first-time screen. */
  summary: DeckSummary | null;
  /** Whether this deck has ever been studied: false is screen 05. */
  hasSessions: boolean;
  /** A deck exists and its counts are on the way: the blob alone, never the first-time words
      (which would tell a reader with a deck that they have none). */
  loading?: boolean;
  /** The reader's local date, YYYY-MM-DD. */
  today: string;
  /** Start review, or Review early: the caller knows which from `deckScreen`. */
  onStart?: () => void;
  onViewAll?: () => void;
  onMakeNew?: () => void;
}) {
  const w = useUnitWords();
  if (loading) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-6">
        <StartBlob art={FLASHCARDS_ART} />
      </div>
    );
  }
  const screen = deckScreen(summary, hasSessions);
  const s = summary ?? NO_DECK;
  const action = deckAction(s, screen);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
        <StartBlob art={FLASHCARDS_ART} />
        <div className="flex w-full flex-col items-center gap-3">
          <h3 className="text-cal-2xl text-text-strong-950">{deckHeadline(s, screen)}</h3>
          <p className="max-w-104 text-body text-text-sub-600">{w(deckLine(s, screen, today, media))}</p>
          {screen === "due" ? (
            <p className="text-body text-text-sub-600">{deckShape(s)}</p>
          ) : null}
          {showsWaitingNote(s, screen) ? (
            <p className="max-w-104 text-small text-text-sub-600">{DECK_COPY.waitingNote}</p>
          ) : null}
        </div>
        {/* Within the week, Review early is the primary action. A week or more away (11b) there is NO
            primary action: the only other thing the screen could promote is Make new cards, which
            REPLACES the deck, and promoting a destructive action to hero status on a screen whose
            whole message is "there is nothing to do" is backwards. Review early drops to the outlined
            treatment the rating chips use, and the two rows carry everything else. */}
        {action ? (
          <Button variant={deckFar(s, screen, today) ? "ghost" : "primary"} onClick={onStart}>
            {action}
          </Button>
        ) : null}
      </div>
      {showsDeckRows(screen) ? (
        <div className="flex shrink-0 flex-col gap-2 pt-4">
          <DeckRow {...deckCopy(media).viewAll} onClick={onViewAll} />
          <DeckRow {...DECK_COPY.makeNew} onClick={onMakeNew} />
        </div>
      ) : null}
    </div>
  );
}

function DeckRow({
  title,
  subtitle,
  onClick,
}: {
  title: string;
  subtitle: string;
  onClick?: () => void;
}) {
  const w = useUnitWords();
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-12 bg-bg-soft-200 p-2 text-left transition-colors hover:bg-hover-weak"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-10 bg-bg-white-0 text-text-strong-950">
        <FeatureIcon feature="flashcards" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-ui-label text-text-strong-950">{title}</span>
        <span className="block text-small text-text-sub-600">{w(subtitle)}</span>
      </span>
      <Icon name="arrow-right-02" className="size-5 shrink-0 text-text-strong-950" />
    </button>
  );
}

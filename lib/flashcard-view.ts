/**
 * The flashcards' own words for the screens they share with the quiz, and the
 * History row's line. The screens and the rules are `generation-view.ts`.
 */
import { formatSourceDate } from "./source-format";
import { CANCELLED, type GenerationRowState } from "./generation-view";
import { thingOf, type MediaNoun } from "./source-noun";

export type FlashcardRowState = GenerationRowState;

/** "Generating Your Flashcards", 380:17142 with 5944:7332 and 5944:7333 (6 Oct 2026). The source's noun is `thingOf(media)`. */
export function flashcardsGeneratingCopy(media: MediaNoun | null = null) {
  return {
    heading: "Generating Your Flashcards",
    subtitle: `Writing one card for each part of the ${thingOf(media)}. This keeps going if you leave the page.`,
    count: (done: number, total: number) => `${done} of ${total} cards written`,
    cancel: "Cancel",
    /** The quiz's sentence, which the frame cannot draw. */
    stalled: "This is taking longer than it should. You can wait, or cancel and start again.",
  } as const;
}
export const FLASHCARDS_GENERATING_COPY = flashcardsGeneratingCopy(null);

/** The quiz's failure screen, headed as Sam ruled on 6 Oct 2026. */
export function flashcardsFailedCopy(media: MediaNoun | null = null) {
  return {
    title: "Flashcards didn't generate",
    body: `Something failed on our side — your ${thingOf(media)} is untouched. This usually works on a second try.`,
    retry: "Try again",
  } as const;
}
export const FLASHCARDS_FAILED_COPY = flashcardsFailedCopy(null);

/** The quiz's note with the noun changed. MINE: shown once, with Try again. */
export const FLASHCARDS_REPLACE_FAILED_COPY = {
  note: "That didn't work. Your previous deck is still here.",
  retry: "Try again",
} as const;

/**
 * What the History row says under "Flashcards": what exists and nothing about
 * what does not, in the shape of the quiz's and the summary's. A partial deck
 * says how many of the asked-for cards it has.
 */
export function flashcardsMeta(row: FlashcardRowState, now = new Date()): string {
  if (row.status === "processing" || row.status === "pending") return "Writing now";
  if (row.status === "failed") return "Stopped before finishing";
  const when = formatSourceDate(row.updatedAt, now);
  const made = when ? `Made ${when.toLowerCase()}` : "Made";
  const n = row.progressDone;
  const count =
    row.status === "partial" && row.progressTotal > n
      ? `${n} of ${row.progressTotal} cards`
      : `${n} ${n === 1 ? "card" : "cards"}`;
  return `${made} · ${count}`;
}

/** A row worth listing in History: something is running, broke, or is readable. */
export function showsFlashcardsInHistory(row: FlashcardRowState | null): boolean {
  if (!row || row.status === "none") return false;
  if (row.status === "failed" && row.errorCode === CANCELLED) return false;
  return true;
}

/** A finished deck exists for this document: the history card shows, and replacing warns. */
export function hasDeck(row: FlashcardRowState | null): boolean {
  return !!row && (row.status === "ready" || row.status === "partial") && row.liveRunId !== null;
}

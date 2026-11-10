/**
 * What the flashcard setup form decides that only flashcards decide: its words,
 * how a deck is named, and the exact request it sends. The rules it shares with
 * the quiz (counts, capacity, topics, when Generate may be pressed, what the
 * server's refusals mean) are in `generation-setup.ts`.
 *
 * From "Generate Flashcards" (380:17637, 380:19701) as redrawn on 6 Oct 2026:
 * Topics and How Many Cards? and nothing else. **Topics is the only scope picker**
 * and the same list the quiz offers. There is no Title field: the deck is NAMED,
 * never typed (`deckName`).
 */
import { capacityLine as capacityLineFor, MIN_COUNT, shortDate, type GenerationScope, type TopicOption } from "./generation-setup";
import { type MediaNoun } from "./source-noun";

/** Sam's words, from the frames and his rulings (6 Oct 2026), except where noted. */
export const FLASHCARD_SETUP_COPY = {
  heading: "Generate Flashcards",
  subtitle: "Cards written from this document, each one showing the page it came from.",
  getStarted: "Get Started",
  topicsLabel: "Topics",
  countLabel: "How Many Cards?",
  countPlaceholder: "Select",
  count: (n: number) => `${n} ${n === 1 ? "Card" : "Cards"}`,
  generate: "Generate Flashcards",
  /** While the start request is in flight. A button that is disabled with no word
      is how a second press happens (Sam). */
  starting: "Starting…",
  /** The quiz's two sentences with the noun changed. MINE: the frames do not draw them. */
  tooShort: "This document is too short for flashcards",
  supports: (n: number) => `This document supports ${n} cards`,
  capacityFailed: "Couldn't check how many cards this document supports.",
  /** Approved by Sam, 6 Oct 2026. */
  replaces:
    "Generating a new deck replaces the one you have, even if the new one comes out shorter. The old one can't be brought back.",
} as const;

/**
 * The same lines for timed media, in its own noun (`source-noun.ts`). COPY IS MINE, flagged: media has no document and no pages,
 * so "this document" and "the page it came from" would be untrue of it. The short-file lines are the quiz's with "cards".
 * The replace warning, the heading and every other line are the document's, unchanged.
 */
export function flashcardSetupCopy(media: MediaNoun | null, part = false) {
  if (!media) return FLASHCARD_SETUP_COPY;
  // A part picked ("Select Part"): "that part", never "this audio", so nothing on the form claims the whole file while the picker names a
  // stretch. COPY IS MINE, flagged (10 Nov 2026).
  if (part) {
    return {
      ...FLASHCARD_SETUP_COPY,
      subtitle: "Cards written from the part you picked, each one showing the moment it came from.",
      tooShort: "That part is too short to make flashcards from. Pick a longer one.",
      supports: (n: number) => (n === 1 ? "You can make 1 card from that part." : `You can make up to ${n} cards from that part.`),
      capacityFailed: "We couldn't work out how many cards that part can make.",
    };
  }
  return {
    ...FLASHCARD_SETUP_COPY,
    subtitle: `Cards written from this ${media}, each one showing the moment it came from.`,
    tooShort: `This ${media} is too short to make flashcards from. Try one a few minutes long.`,
    supports: (n: number) => (n === 1 ? `You can make 1 card from this ${media}.` : `You can make up to ${n} cards from this ${media}.`),
    capacityFailed: `We couldn't work out how many cards this ${media} can make.`,
  };
}

/** The line under the count field. Media that can carry a few cards says how many; only "none" is too short. */
export function flashcardCapacityLine(capacity: number, media: MediaNoun | null, part = false): string | null {
  const copy = flashcardSetupCopy(media, part);
  if (media && capacity >= 1 && capacity < MIN_COUNT) return copy.supports(capacity);
  return capacityLineFor(capacity, copy);
}

/** The tool's history card, drawn on 380:17895 (lowercase "flashcards": Sam). */
export const FLASHCARDS_HISTORY_COPY = {
  title: "Flashcards History",
  subtitle: "View your previously generated flashcards",
} as const;

/** What the form hands its caller: a count and where it applies. The name is not its business. */
export type FlashcardChoice = {
  count: number;
  scope: GenerationScope;
  /** `scopeLabel(topic)`, for naming the deck. */
  scopeLabel: string;
};

/** What the generator is sent. */
export type FlashcardForm = {
  title: string;
  count: number;
  scope: GenerationScope;
};

/**
 * "Whole document", or the chosen heading VERBATIM. The Topics list says "This
 * document" for the whole; a deck is named in its own words.
 */
export function scopeLabel(topic: TopicOption, media: MediaNoun | null = null): string {
  // A deck of a PART is named for the part, never "Whole audio".
  if (topic.rangeKey !== undefined) return topic.label;
  return topic.scope.kind === "document" ? (media ? `Whole ${media}` : "Whole document") : topic.label;
}

// `shortDate` lives in generation-setup.ts now (the quiz names itself with it too).
export { shortDate };

/**
 * The deck's name, generated and never typed (Sam, 6 Oct 2026): "<scope> · <date>".
 * A same-day repeat within one source appends " (2)", " (3)": if the deck already
 * here (only the latest is kept) has this very name, or this name with a number, the
 * new one takes the next number. Renaming lives in Manage (piece 8).
 */
export function deckName(scope: string, date: Date, previous: string | null): string {
  const base = `${scope} · ${shortDate(date)}`;
  if (previous === null) return base;
  if (previous === base) return `${base} (2)`;
  if (previous.startsWith(`${base} (`) && previous.endsWith(")")) {
    const n = Number(previous.slice(base.length + 2, -1));
    if (Number.isInteger(n) && n >= 2) return `${base} (${n + 1})`;
  }
  return base;
}

/**
 * The exact body sent to `generate-flashcards`. Pure so the one thing that must
 * never happen — a topic string reaching the generator — can be tested. The
 * generator takes a scope and nothing about topics.
 */
export function startBody(
  sourceId: string,
  form: FlashcardForm,
  replace: boolean,
): Record<string, unknown> {
  return {
    sourceId,
    title: form.title.trim(),
    count: form.count,
    scope: form.scope,
    replace,
  };
}

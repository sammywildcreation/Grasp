/**
 * What the quiz setup form decides that only a quiz decides: its two extra
 * fields and its own words. The rules the quiz shares with the flashcards (counts,
 * capacity, topics, when Generate may be pressed, what the server's refusals mean)
 * live in `generation-setup.ts`.
 *
 * The form is `380:13884`.
 */
import { capacityLine as capacityLineFor, MIN_COUNT, shortDate, THIS_DOCUMENT } from "./generation-setup";
import { thingOf, type MediaNoun } from "./source-noun";

export type QuestionTypeChoice = "multiple_choice" | "true_false" | "mixed";
export type LevelChoice = "easy" | "medium" | "hard" | "mixed";

/**
 * "Mixed" is drawn; the other two labels are not. They are this project's own
 * names for the two kinds ("multiple choice and true/false", PHASE-3.md), the
 * only strings in this form that the frame does not carry.
 */
export const TYPE_OPTIONS: { value: QuestionTypeChoice; label: string }[] = [
  { value: "multiple_choice", label: "Multiple choice" },
  { value: "true_false", label: "True/false" },
  { value: "mixed", label: "Mixed" },
];

export const LEVEL_OPTIONS: { value: LevelChoice; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
  { value: "mixed", label: "Mixed" },
];

/** Drawn, and a sensible default (Sam, 5 Oct 2026). */
export const DEFAULT_LEVEL: LevelChoice = "medium";
export const DEFAULT_TYPE: QuestionTypeChoice = "mixed";

/** Sam's strings, 5 Oct 2026. */
export const QUIZ_SETUP_COPY = {
  tooShort: "This document is too short for a quiz",
  supports: (n: number) => `This document supports ${n} questions`,
  capacityFailed: "Couldn't check how many questions this document supports.",
  replaces: "Generating a new quiz replaces the one you have, even if the new one comes out shorter. The old one can't be brought back.",
} as const;

/**
 * The same lines for timed media, in its own noun (`source-noun.ts`). COPY IS MINE, flagged: media has no document and no
 * pages, so "this document" and "the page it came from" would be untrue of it. The replace warning is unchanged.
 *
 * Reworded (7 Nov): "supports N questions" and "Couldn't check how many questions this X supports" read like machinery.
 */
export function setupCopy(media: MediaNoun | null, part = false) {
  if (!media) return QUIZ_SETUP_COPY;
  // A part picked ("Select Part"): the words say "that part", never "this audio", so nothing on the form claims the whole file while the
  // picker names a stretch. COPY IS MINE, flagged (10 Nov 2026).
  if (part) {
    return {
      tooShort: "That part is too short to make a quiz from. Pick a longer one.",
      supports: (n: number) => (n === 1 ? "You can make 1 question from that part." : `You can make up to ${n} questions from that part.`),
      capacityFailed: "We couldn't work out how many questions that part can make.",
      replaces: QUIZ_SETUP_COPY.replaces,
    };
  }
  return {
    tooShort: `This ${media} is too short to make a quiz from. Try one a few minutes long.`,
    supports: (n: number) => (n === 1 ? `You can make 1 question from this ${media}.` : `You can make up to ${n} questions from this ${media}.`),
    capacityFailed: `We couldn't work out how many questions this ${media} can make.`,
    replaces: QUIZ_SETUP_COPY.replaces,
  };
}

export const quizSubtitle = (media: MediaNoun | null, part = false): string =>
  media && part
    ? "Questions written from the part you picked, each one showing the moment it came from."
    : media
    ? `Questions written from this ${media}, each one showing the moment it came from.`
    : `Questions written from this ${thingOf(null)}, each one showing the page it came from.`;

/** The quiz's home screen (380:14966) and its history card. */
export const QUIZ_START_COPY = {
  heading: "Generate Quiz",
  subtitle: "Questions written from this document, each one showing the page it came from.",
  getStarted: "Get Started",
  historyTitle: "Quiz History",
  historySubtitle: "View your previously generated quizzes",
} as const;

/** The line under the count field, in the quiz's words. */
export function capacityLine(capacity: number, media: MediaNoun | null = null, part = false): string | null {
  const copy = setupCopy(media, part);
  // Media that can carry a few questions says how many, not that it is too short; only "none" is too short.
  if (media && capacity >= 1 && capacity < MIN_COUNT) return copy.supports(capacity);
  return capacityLineFor(capacity, copy);
}

export type QuizForm = {
  topicId: string;
  count: number | null;
  questionType: QuestionTypeChoice;
  level: LevelChoice;
};

/**
 * What a quiz is called, never typed (Sam, 10 Oct 2026): the source's own title and the date for a
 * quiz of the whole source ("Measuring Social Impact: A Practical Guide \u00b7 12 Oct"), the scope's label
 * for one scoped to something narrower. The name is internal today; if it ever surfaces, the source's title
 * is the one that means something. No same-day suffix: only the latest quiz per source is kept, so there
 * is never a pair to tell apart.
 */
export function quizName(
  topicId: string,
  topics: { id: string; label: string; rangeKey?: string }[],
  sourceTitle: string | undefined,
  date: Date,
): string {
  const picked = topics.find((t) => t.id === topicId);
  // A quiz of a PART is named for the part ("The part from 0:20 to 0:50"), never for the whole source it came from.
  const whole = topicId === THIS_DOCUMENT.id && picked?.rangeKey === undefined;
  const label = whole ? sourceTitle?.trim() || THIS_DOCUMENT.label : (topics.find((t) => t.id === topicId)?.label ?? THIS_DOCUMENT.label);
  return `${label} \u00b7 ${shortDate(date)}`;
}

/** The moment a quiz exists but its questions have not arrived (Sam, 10 Oct 2026: "Still loading" with Try again). */
export const QUIZ_OPENING_COPY = { late: "Still loading", tryAgain: "Try again" } as const;

/**
 * What the quiz setup form decides that only a quiz decides: its two extra
 * fields and its own words. The rules the quiz shares with the flashcards (counts,
 * capacity, topics, when Generate may be pressed, what the server's refusals mean)
 * live in `generation-setup.ts`.
 *
 * The form is `380:13884`.
 */
import { capacityLine as capacityLineFor, shortDate, THIS_DOCUMENT } from "./generation-setup";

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
 * The same four lines for a recording. COPY IS MINE, flagged: a recording has no document and no pages, so the lines
 * that said "this document" and "the page it came from" would be untrue of it. The replace warning is unchanged.
 */
export const QUIZ_SETUP_COPY_RECORDING = {
  tooShort: "This recording is too short for a quiz",
  supports: (n: number) => `This recording supports ${n} questions`,
  capacityFailed: "Couldn't check how many questions this recording supports.",
  replaces: QUIZ_SETUP_COPY.replaces,
} as const;

export const QUIZ_SUBTITLE_RECORDING = "Questions written from this recording, each one showing the moment it came from.";

export const setupCopy = (recording: boolean) => (recording ? QUIZ_SETUP_COPY_RECORDING : QUIZ_SETUP_COPY);

/** The quiz's home screen (380:14966) and its history card. */
export const QUIZ_START_COPY = {
  heading: "Generate Quiz",
  subtitle: "Questions written from this document, each one showing the page it came from.",
  getStarted: "Get Started",
  historyTitle: "Quiz History",
  historySubtitle: "View your previously generated quizzes",
} as const;

/** The line under the count field, in the quiz's words. */
export function capacityLine(capacity: number, recording = false): string | null {
  return capacityLineFor(capacity, setupCopy(recording));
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
  topics: { id: string; label: string }[],
  sourceTitle: string | undefined,
  date: Date,
): string {
  const whole = topicId === THIS_DOCUMENT.id;
  const label = whole ? sourceTitle?.trim() || THIS_DOCUMENT.label : (topics.find((t) => t.id === topicId)?.label ?? THIS_DOCUMENT.label);
  return `${label} \u00b7 ${shortDate(date)}`;
}

/** The moment a quiz exists but its questions have not arrived (Sam, 10 Oct 2026: "Still loading" with Try again). */
export const QUIZ_OPENING_COPY = { late: "Still loading", tryAgain: "Try again" } as const;

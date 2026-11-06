/**
 * Taking a quiz, as plain functions: grading, the rail, the streak, which state
 * each option is in, where a reload resumes, and what the results say.
 *
 * From `422:3461` (question), `422:4411` (correct), `422:4097` (wrong) and
 * `380:15464` (results). Everything here that could be silently wrong is pure so
 * it can be tested without a browser: a streak that survives a miss, a rail that
 * marks the wrong question, a score that counts a skipped one.
 */
import { displayEvidence } from "./evidence";

export type TakeOption = { id: string; text: string };
export type EvidenceLine = { text: string; match: string };

export type TakeQuestion = {
  id: string;
  position: number;
  kind: "multiple_choice" | "true_false";
  stem: string;
  options: TakeOption[];
  correctOption: string;
  explanation: string;
  /** One to three sentences exactly as they matched the document. */
  evidence: EvidenceLine[];
  /** A document's question cites a page. A recording's never does: see `time`. */
  page: number | null;
  /** A recording's question cites the stretch of audio it came from, as real times. */
  time?: { startMs: number; endMs: number } | null;
};

/** What the page loads for a quiz that can be taken: its questions and any open attempt. */
export type QuizTakeData = {
  runId: string;
  activityId: string;
  title: string;
  questions: TakeQuestion[];
  /** An unfinished attempt at THIS quiz, with the answers it holds. */
  attempt: { id: string; answers: TakeAnswer[] } | null;
  /**
   * The LATEST finished attempt, which reopening a taken quiz shows. Older finished
   * attempts are kept in the database and not shown — showing attempt history ("you
   * got 6, then 8") is a deliberate later choice, not an oversight, and deleting them
   * would be unrecoverable.
   */
  finished: { id: string; finishedAt: string | null; answers: TakeAnswer[] } | null;
};

/**
 * Is this loaded quiz the one the activity points at NOW? IDENTITY, not presence (Sam, 10 Oct 2026).
 *
 * After a generation the OLD quiz's questions are still in the page until the server's refresh brings
 * the new ones, so "are there questions?" is already true the moment it is asked, and the result view
 * rendered the quiz that was still loaded: two seconds of the old result with the old score. The right
 * question is whether these questions belong to the quiz just made, and the activity's live-run
 * pointer says which quiz that is. A null pointer means nothing is known, which is not a mismatch.
 */
export function takeIsCurrent(take: { runId: string } | null, liveRunId: string | null): boolean {
  return !!take && (liveRunId === null || take.runId === liveRunId);
}

/**
 * A quiz exists and is being opened, but its questions are not here yet. In this state the reader is NEVER
 * shown the setup form, however long it lasts (Sam, 10 Oct 2026): the quiz still exists, and a Generate Quiz
 * button under their thumb would replace the one they just made.
 */
export function isOpening(a: {
  mode: string;
  canTake: boolean;
  liveRunId: string | null;
  status: string;
}): boolean {
  return a.mode === "take" && !a.canTake && a.liveRunId !== null && (a.status === "ready" || a.status === "partial");
}

/** `chosen` is an option id. Correctness is always derived, never stored on the client. */
export type TakeAnswer = { questionId: string; chosen: string };

/**
 * A question row as the database stores it (`options`, `evidence` and `cite` are
 * jsonb), or null if it is not shaped like one. A question that cannot be read is
 * dropped rather than shown half-formed: a card with no options is worse than a
 * quiz one question short, and the short quiz is visible in the rail.
 */
export function parseQuestion(row: Record<string, unknown>, recording = false): TakeQuestion | null {
  const options = Array.isArray(row.options)
    ? (row.options as Record<string, unknown>[])
        .filter((o) => o && typeof o.id === "string" && typeof o.text === "string")
        .map((o) => ({ id: o.id as string, text: o.text as string }))
    : [];
  if (typeof row.id !== "string" || typeof row.stem !== "string") return null;
  if (typeof row.correct_option !== "string" || typeof row.position !== "number") return null;
  if (options.length < 2 || !options.some((o) => o.id === row.correct_option)) return null;

  const evidence = Array.isArray(row.evidence)
    ? (row.evidence as Record<string, unknown>[])
        .filter((e) => e && typeof e.text === "string" && (e.text as string).trim())
        .map((e) => ({ text: e.text as string, match: typeof e.match === "string" ? e.match : "exact" }))
    : [];

  const cite = (row.cite ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    position: row.position,
    kind: row.kind === "true_false" ? "true_false" : "multiple_choice",
    stem: row.stem,
    options,
    correctOption: row.correct_option,
    explanation: typeof row.explanation === "string" ? row.explanation : "",
    evidence,
    // By the kind of source, not by whatever the row happens to hold: a recording shows no page whatever is stored.
    page: !recording && typeof cite.page === "number" ? cite.page : null,
    time:
      recording && typeof cite.start_ms === "number" && typeof cite.end_ms === "number"
        ? { startMs: cite.start_ms, endMs: cite.end_ms }
        : null,
  };
}

export function isCorrect(q: TakeQuestion, chosen: string): boolean {
  return chosen === q.correctOption;
}

/** "Question 1 of 7" — the frame's "Question N °1" was a typo (Sam, 5 Oct 2026). */
export function questionHeading(index: number, total: number): string {
  return `Question ${index + 1} of ${total}`;
}

/** The first question without an answer, or `questions.length` when all are answered. */
export function resumeIndex(questions: TakeQuestion[], answers: TakeAnswer[]): number {
  const answered = new Set(answers.map((a) => a.questionId));
  const i = questions.findIndex((q) => !answered.has(q.id));
  return i === -1 ? questions.length : i;
}

/**
 * The CURRENT run of correct answers, counted back from the latest answered
 * question. A miss ends it (Sam's ruling, 5 Oct 2026, over the 3 Oct one that kept
 * the best run): a badge reading "3X" on a broken run is praise that was true of
 * the past and is false of the present.
 */
export function currentStreak(questions: TakeQuestion[], answers: TakeAnswer[]): number {
  const byQuestion = new Map(answers.map((a) => [a.questionId, a.chosen]));
  let streak = 0;
  for (let i = questions.length - 1; i >= 0; i--) {
    const chosen = byQuestion.get(questions[i].id);
    if (chosen === undefined) continue; // later, unanswered questions do not break it
    if (!isCorrect(questions[i], chosen)) break;
    streak += 1;
  }
  return streak;
}

/** Hidden below 2: a streak of one is just a correct answer. */
export function showStreak(streak: number): boolean {
  return streak >= 2;
}

export type RailState = "correct" | "wrong" | "current" | "upcoming";

/** One state per question, in order. */
export function railStates(
  questions: TakeQuestion[],
  answers: TakeAnswer[],
  currentIndex: number,
): RailState[] {
  const byQuestion = new Map(answers.map((a) => [a.questionId, a.chosen]));
  return questions.map((q, i) => {
    const chosen = byQuestion.get(q.id);
    if (chosen !== undefined) return isCorrect(q, chosen) ? "correct" : "wrong";
    return i === currentIndex ? "current" : "upcoming";
  });
}

export type OptionState = "idle" | "chosen-correct" | "chosen-wrong" | "missed-answer" | "inactive";

/**
 * Before an answer every option is idle. After one: the chosen option is correct
 * or wrong, and when it was wrong the right one is marked `missed-answer` (dashed,
 * "this was the answer" and not "you picked this"). Everything else is inactive.
 */
export function optionState(optionId: string, chosen: string | null, correct: string): OptionState {
  if (chosen === null) return "idle";
  if (optionId === chosen) return chosen === correct ? "chosen-correct" : "chosen-wrong";
  if (optionId === correct) return "missed-answer";
  return "inactive";
}

/** The evidence sentences as the reader sees them: whitespace collapsed, nothing else. */
export function evidenceLines(q: TakeQuestion): string[] {
  return q.evidence.map((e) => displayEvidence(e.text)).filter(Boolean);
}

/* ------------------------------------------------------------------ results */

export type ResultItem = {
  /** Its place in the quiz (0-based), which is what opening a review needs. */
  index: number;
  position: number;
  stem: string;
  kind: TakeQuestion["kind"];
  correct: boolean;
  /** What the reader chose, and the right answer, as text. */
  chosenText: string;
  correctText: string;
};

export type QuizResult = {
  total: number;
  correct: number;
  wrong: number;
  /**
   * Whole percents of the quiz's questions, for the WIDTH of the bar only. They are
   * never shown as words: "6 of 10 correct" is the fact, and 60% is the same fact
   * with a step of arithmetic between the reader and it (Sam, 5 Oct 2026).
   */
  correctPercent: number;
  wrongPercent: number;
  items: ResultItem[];
};

/**
 * What the results say, from the answers and nothing else. A question with no
 * answer is not counted as wrong and not counted as right: it cannot happen
 * through the screen (Next is disabled until an answer is chosen, so a quiz is
 * finished only when every question is answered), and if it ever did, a score that
 * quietly treated it as either would be a number nobody earned.
 */
export function quizResult(questions: TakeQuestion[], answers: TakeAnswer[]): QuizResult {
  const byQuestion = new Map(answers.map((a) => [a.questionId, a.chosen]));
  const items: ResultItem[] = [];
  for (const [index, q] of questions.entries()) {
    const chosen = byQuestion.get(q.id);
    if (chosen === undefined) continue;
    const text = (id: string) => q.options.find((o) => o.id === id)?.text ?? "";
    items.push({
      index,
      position: q.position,
      stem: q.stem,
      kind: q.kind,
      correct: isCorrect(q, chosen),
      chosenText: text(chosen),
      correctText: text(q.correctOption),
    });
  }
  const correct = items.filter((i) => i.correct).length;
  const wrong = items.length - correct;
  const total = questions.length;
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const correctPercent = pct(correct);
  // The two figures on the bar and its legend must add to 100 when every question
  // was answered; rounding each on its own does not (7 of 8 is 88% and 1 of 8 is
  // 13%), and a legend that reads 101% is a small lie about a number.
  const wrongPercent = total > 0 && items.length === total ? Math.max(0, 100 - correctPercent) : pct(wrong);
  return { total, correct, wrong, correctPercent, wrongPercent, items };
}

/* ------------------------------------------------------------------- copy */

/** Sam's words (5 Oct 2026). */
export const QUIZ_ATTEMPT_COPY = {
  title: "You have a quiz in progress",
  body: (answered: number) =>
    `You're ${answered} ${answered === 1 ? "question" : "questions"} into this quiz. Starting a new one discards it.`,
  continue: "Continue quiz",
  discard: "Discard and start new",
  saveFailed: "Couldn't save your results.",
  retry: "Try again",
} as const;

export const QUIZ_TAKE_COPY = {
  next: "Next Question",
  correctTitle: "Correct Answer",
  wrongTitle: "Wrong Answer",
  streak: (n: number) => `${n}X Streak`,
  pageLabel: (page: number) => `Page ${page}`,
} as const;

/**
 * What the results screen says. The headline is two tiles: "3 of 5" over "correct",
 * and "60%" over "score" (Sam, 5 Oct 2026). **That REVERSES the same day's earlier
 * ruling to drop the percentage**, which Sam took back: the percentage is back, as
 * "score". "Accuracy" stays gone — it implies a measurement of precision, which is not
 * what happened — and the bar's legend still reads in counts ("3 correct", "2 wrong").
 */
export const QUIZ_RESULT_COPY = {
  questions: (n: number) => `${n} ${n === 1 ? "Question" : "Questions"}`,
  /** "6 of 10 correct" — what History's row says after a quiz has been taken. */
  headline: (correct: number, total: number) => `${correct} of ${total} correct`,
  /** The two tiles: the count and the score, each over its own label. */
  tileCount: (correct: number, total: number) => `${correct} of ${total}`,
  tileCountLabel: "correct",
  tileScore: (percent: number) => `${percent}%`,
  tileScoreLabel: "score",
  legendCorrect: (n: number) => `${n} correct`,
  legendWrong: (n: number) => `${n} wrong`,
  correct: "Correct",
  wrong: "Wrong",
  multipleChoice: "Multiple choice",
  trueFalse: "True/false",
  correctAnswerIs: "Correct Answer:",
  /** Sam's words (5 Oct 2026). */
  retake: "Take it again",
  newQuiz: "New quiz",
} as const;

/** What the History row says once a quiz has been taken: "6 of 10 correct". */
export function resultLine(correct: number, total: number): string {
  return QUIZ_RESULT_COPY.headline(correct, total);
}

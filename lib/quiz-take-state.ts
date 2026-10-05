/**
 * The state of one attempt at a quiz, as a reducer-shaped set of pure functions.
 *
 * It lives in the panel and not in the screen, because the panel stays mounted
 * while the reader goes to History and back, and an attempt in progress has to
 * survive that — it blocks a replacement at the database until it is finished or
 * discarded. Keeping it pure also keeps the rules a browser would otherwise be the
 * only place to find: an answer cannot be changed, Next is shut until the current
 * question is answered, and the last Next finishes rather than advances.
 */
import { resumeIndex, type TakeAnswer, type TakeQuestion } from "./quiz-take";

export type TakePhase = "taking" | "saving" | "save-failed" | "results";

export type TakeState = {
  /** Null until the first answer has been recorded. */
  attemptId: string | null;
  answers: TakeAnswer[];
  /** The question on screen. When it has an answer, its result is showing. */
  index: number;
  phase: TakePhase;
  /**
   * On the results, the question being reviewed as answered, or null for the list.
   * Review is reading, not answering: every option is already in its final state.
   */
  review: number | null;
};

/**
 * What opening this quiz shows, in this order: an attempt still open (the reader's
 * place — it blocks a replacement, so it wins), else the latest FINISHED attempt's
 * results ("reopening a taken quiz shows the results", Sam, 5 Oct 2026), else a
 * fresh start.
 */
export function initialTake(
  questions: TakeQuestion[],
  attempt: { id: string; answers: TakeAnswer[] } | null,
  finished: { answers: TakeAnswer[] } | null = null,
): TakeState {
  if (!attempt && finished && finished.answers.length > 0) {
    return {
      attemptId: null,
      answers: finished.answers,
      index: Math.max(0, questions.length - 1),
      phase: "results",
      review: null,
    };
  }
  const answers = attempt?.answers ?? [];
  // Resume at the first unanswered question, but never past the last: a quiz whose
  // every answer is in but which was never finished opens on its last question,
  // where Next is what finishes it.
  const index = Math.min(resumeIndex(questions, answers), Math.max(0, questions.length - 1));
  return { attemptId: attempt?.id ?? null, answers, index, phase: "taking", review: null };
}

export function currentQuestion(state: TakeState, questions: TakeQuestion[]): TakeQuestion | null {
  return questions[state.index] ?? null;
}

export function answerFor(state: TakeState, q: TakeQuestion): string | null {
  return state.answers.find((a) => a.questionId === q.id)?.chosen ?? null;
}

/**
 * Choosing an option grades it, and an answer is final. Ignored while saving or on
 * results, for an option that does not exist, or for a question that already has
 * one — a second tap on a revealed card changes nothing.
 */
export function choose(state: TakeState, questions: TakeQuestion[], chosen: string): TakeState {
  if (state.phase !== "taking") return state;
  const q = currentQuestion(state, questions);
  if (!q || answerFor(state, q) !== null) return state;
  if (!q.options.some((o) => o.id === chosen)) return state;
  return { ...state, answers: [...state.answers, { questionId: q.id, chosen }] };
}

/** Next is live only once the question on screen has an answer. */
export function canAdvance(state: TakeState, questions: TakeQuestion[]): boolean {
  if (state.phase !== "taking") return false;
  const q = currentQuestion(state, questions);
  return !!q && answerFor(state, q) !== null;
}

export function isLast(state: TakeState, questions: TakeQuestion[]): boolean {
  return state.index >= questions.length - 1;
}

/**
 * The next question, or — on the last one — `saving`, which is what finishing the
 * attempt is. Nothing is shown as done until the server says it is.
 */
export function advance(state: TakeState, questions: TakeQuestion[]): TakeState {
  if (!canAdvance(state, questions)) return state;
  if (isLast(state, questions)) return { ...state, phase: "saving" };
  return { ...state, index: state.index + 1 };
}

export function withAttemptId(state: TakeState, id: string): TakeState {
  return state.attemptId === id ? state : { ...state, attemptId: id };
}

/** The finish write failed. The score is not shown and the attempt is still open. */
export function saveFailed(state: TakeState): TakeState {
  return state.phase === "saving" ? { ...state, phase: "save-failed" } : state;
}

/** Try again after a failed finish. */
export function retrySave(state: TakeState): TakeState {
  return state.phase === "save-failed" ? { ...state, phase: "saving" } : state;
}

/** The server finished the attempt. Only now are results shown. */
export function saved(state: TakeState): TakeState {
  return state.phase === "saving" ? { ...state, phase: "results" } : state;
}

/** A fresh attempt: nothing answered, the first question. */
export function freshTake(): TakeState {
  return { attemptId: null, answers: [], index: 0, phase: "taking", review: null };
}

/** An attempt that is open on the server: it has answers or an id, and is not finished. */
export function isOpenAttempt(state: TakeState): boolean {
  return state.phase !== "results" && (state.attemptId !== null || state.answers.length > 0);
}

/* -------------------------------------------------------------------- review */

/** Open a question of the results as answered. Only from the results, only a real one. */
export function openReview(state: TakeState, questions: TakeQuestion[], index: number): TakeState {
  if (state.phase !== "results") return state;
  if (!Number.isInteger(index) || index < 0 || index >= questions.length) return state;
  return { ...state, review: index };
}

/** Next in review: the next question, or — after the last — back to the results list. */
export function reviewNext(state: TakeState, questions: TakeQuestion[]): TakeState {
  if (state.phase !== "results" || state.review === null) return state;
  return state.review >= questions.length - 1 ? { ...state, review: null } : { ...state, review: state.review + 1 };
}

export function closeReview(state: TakeState): TakeState {
  return state.review === null ? state : { ...state, review: null };
}

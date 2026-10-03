/**
 * When a quiz cannot be taken.
 *
 * While it is being written. The database refuses the attempt itself
 * (`quiz_attempts_not_while_generating`), so this is for the UI to show the
 * reason and disable the control BEFORE the reader presses it — not the thing
 * that makes it true. A page opened before the run began still gets the refusal.
 *
 * There is deliberately no time window: a quiz whose run died stays locked until
 * Try again finishes it, and `quiz-lock.test.mjs` fails if this list and the
 * migration's disagree.
 */
export const QUIZ_LOCKED_STATUSES = ["processing", "pending"] as const;

export function isQuizLocked(status: string | null | undefined): boolean {
  return (QUIZ_LOCKED_STATUSES as readonly string[]).includes(status ?? "");
}

/**
 * When a quiz cannot be taken, and when it cannot be rewritten.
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

/**
 * The same lock from the other side: a new quiz run — a replacement or a
 * resume — is refused while an attempt at it is in progress, because a
 * replacement would delete the attempt with its run and a resume would renumber
 * the quiz under the reader. In progress means not finished: `finished_at` is
 * null. Nothing expires, so an abandoned attempt blocks until it is finished or
 * discarded, and the screen that says why must offer both.
 */
export function hasAttemptInProgress(
  attempts: { finished_at: string | null }[] | null | undefined,
): boolean {
  return (attempts ?? []).some((a) => a.finished_at === null);
}

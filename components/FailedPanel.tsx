import { Button } from "./Button";
import { Icon } from "./Icon";

/** What the failure screen says. Each feature supplies its own words. */
export type FailedCopy = { title: string; body: string; retry: string };

/**
 * The failure screen, shared by the quiz and the flashcards (it was `QuizFailed`).
 * "Quiz didn't generate", from "Generation failed — quiz" (5624:7642); the
 * flashcards' is the same screen headed "Flashcards didn't generate" (Sam, 6 Oct 2026).
 *
 * The frame's first two lines and its button, verbatim. Its third line — a hint
 * about scanned pages — is left out because for a quiz it cannot be true; see
 * `copy`. The disc is `bg/weak-50` under the error mark, not the
 * frame's state tint, for the reason the delete dialog's badge is: that token
 * inverts to a saturated block in dark.
 */
export function FailedPanel({
  copy,
  busy,
  onRetry,
}: {
  copy: FailedCopy;
  busy: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-bg-weak-50">
        <Icon name="alert-01" className="size-7 text-state-error-base" />
      </span>
      <div className="flex flex-col items-center gap-2">
        <h3 className="text-cal-2xl text-text-strong-950">{copy.title}</h3>
        <p className="max-w-92.75 text-body text-text-sub-600">{copy.body}</p>
      </div>
      <Button onClick={onRetry} disabled={busy || !onRetry}>
        {copy.retry}
      </Button>
    </div>
  );
}

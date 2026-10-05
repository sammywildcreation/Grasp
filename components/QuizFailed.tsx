import { Button } from "./Button";
import { Icon } from "./Icon";
import { QUIZ_FAILED_COPY } from "@/lib/quiz-view";

/**
 * "Quiz didn't generate", from "Generation failed — quiz" (5624:7642).
 *
 * The frame's first two lines and its button, verbatim. Its third line — a hint
 * about scanned pages — is left out because for a quiz it cannot be true; see
 * `QUIZ_FAILED_COPY`. The disc is `bg/weak-50` under the error mark, not the
 * frame's state tint, for the reason the delete dialog's badge is: that token
 * inverts to a saturated block in dark.
 */
export function QuizFailed({
  busy,
  onRetry,
}: {
  busy: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-bg-weak-50">
        <Icon name="alert-01" className="size-7 text-state-error-base" />
      </span>
      <div className="flex flex-col items-center gap-2">
        <h3 className="text-cal-2xl text-text-strong-950">{QUIZ_FAILED_COPY.title}</h3>
        <p className="max-w-92.75 text-body text-text-sub-600">{QUIZ_FAILED_COPY.body}</p>
      </div>
      <Button onClick={onRetry} disabled={busy || !onRetry}>
        {QUIZ_FAILED_COPY.retry}
      </Button>
    </div>
  );
}

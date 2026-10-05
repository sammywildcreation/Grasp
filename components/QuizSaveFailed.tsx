import { Button } from "./Button";
import { Icon } from "./Icon";
import { QUIZ_ATTEMPT_COPY } from "@/lib/quiz-take";

/**
 * "Couldn't save your results." (Sam's words, 5 Oct 2026.) The finish write must
 * never fail silently: the score is lost and the attempt stays open, and an open
 * attempt blocks the next quiz. So this is shown INSTEAD of the results — a score
 * that has not been saved is not shown — with a retry. Mid-quiz write failures stay
 * silent on purpose, because finishing re-sends every answer and heals them.
 */
export function QuizSaveFailed({ busy, onRetry }: { busy: boolean; onRetry?: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-bg-weak-50">
        <Icon name="alert-01" className="size-7 text-state-error-base" />
      </span>
      <p role="alert" className="max-w-92.75 text-onest-medium-md text-text-strong-950">
        {QUIZ_ATTEMPT_COPY.saveFailed}
      </p>
      <Button onClick={onRetry} disabled={busy || !onRetry}>
        {QUIZ_ATTEMPT_COPY.retry}
      </Button>
    </div>
  );
}

import { Button } from "./Button";
import { QUIZ_ATTEMPT_COPY } from "@/lib/quiz-take";

/**
 * "You have a quiz in progress" — the screen a new quiz is refused with while an
 * attempt at the old one is open. Sam's words (5 Oct 2026), with the real number.
 *
 * **This screen is the warning.** There is no second confirmation behind "Discard
 * and start new": it deletes the reader's own attempt and nothing else. Nothing
 * expires — an abandoned attempt blocks a new quiz until it is finished or
 * discarded, and quietly deleting a half-finished attempt is exactly what this
 * exists to prevent, which is why the reader is asked.
 */
export function QuizAttemptInProgress({
  answered,
  busy,
  onContinue,
  onDiscard,
}: {
  answered: number;
  busy: boolean;
  onContinue?: () => void;
  onDiscard?: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-2 py-12 text-center">
      <div className="flex flex-col items-center gap-2">
        <h3 className="text-cal-2xl text-text-strong-950">{QUIZ_ATTEMPT_COPY.title}</h3>
        <p className="max-w-92.75 text-body text-text-sub-600">{QUIZ_ATTEMPT_COPY.body(answered)}</p>
      </div>
      <div className="flex w-full max-w-92.75 flex-col gap-2">
        <Button onClick={onContinue} disabled={busy || !onContinue} className="w-full">
          {QUIZ_ATTEMPT_COPY.continue}
        </Button>
        <Button variant="secondary" onClick={onDiscard} disabled={busy || !onDiscard} className="w-full">
          {QUIZ_ATTEMPT_COPY.discard}
        </Button>
      </div>
    </div>
  );
}

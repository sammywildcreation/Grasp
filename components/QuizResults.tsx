import { Button } from "./Button";
import { Icon } from "./Icon";
import { formatSourceDate } from "@/lib/source-format";
import { QUIZ_RESULT_COPY, type QuizResult } from "@/lib/quiz-take";

/**
 * The results screen, from `380:15464` — and built from what is TRUE of an attempt,
 * which is less than the frame draws. Where the frame and the product disagree the
 * product wins, and each case is recorded in CLAUDE.md:
 *
 *   Skipped       There is no Skip: Next is shut until an answer is chosen, so a
 *                 finished quiz has every question answered. The frame's "Skipped"
 *                 segment, legend entry and status badge are not drawn.
 *   Time          Neither the total ("30 min 25 s") nor the per-question times are
 *                 recorded. The gap between `started_at` and `finished_at` includes
 *                 every minute the quiz was left open, and a time that is wrong is
 *                 worse than none.
 *   Fill the blank  No such question type exists; the two kinds are multiple choice
 *                 and true/false.
 *   Accuracy      Sam's ruling: "Accuracy" is test-prep vocabulary that implies a
 *                 measurement of precision, which is not what happened. The word is
 *                 "score". (The percentage itself was dropped and then put back by Sam
 *                 the same day: two tiles, "3 of 5 / correct" and "60% / score". The
 *                 bar's legend stays in counts.)
 *   "Back to main feature"  The panel's header already has the History button — the
 *                 locked "always a way back" — so a second one, in words nobody
 *                 chose, is not drawn.
 *
 * The two tiles are on `bg/weak-50` with an orange border, not the frame's orange
 * tint (`orange/50` does not invert). The bar's colours carry nothing alone: the
 * legend under it says every figure in words.
 */
export function QuizResults({
  title,
  result,
  finishedAt,
  onReview,
  onRetake,
  onNewQuiz,
}: {
  title: string;
  result: QuizResult;
  /** When the attempt was finished, for the date line. */
  finishedAt: string | null;
  /** Opens a question as answered. `index` is its place in the quiz. */
  onReview?: (index: number) => void;
  onRetake?: () => void;
  onNewQuiz?: () => void;
}) {
  const when = formatSourceDate(finishedAt);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
      <div className="flex flex-col gap-2 border-b border-stroke-soft-200 pb-4">
        <h3 className="text-cal-2xl text-text-strong-950 [word-break:break-word]">{title}</h3>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-onest-medium-sm text-text-strong-950">
            {QUIZ_RESULT_COPY.questions(result.total)}
          </p>
          {when ? <p className="text-small text-text-sub-600">{when}</p> : null}
        </div>

        <div
          role="img"
          aria-label={`${QUIZ_RESULT_COPY.legendCorrect(result.correct)}, ${QUIZ_RESULT_COPY.legendWrong(result.wrong)}`}
          className="flex h-2 w-full overflow-hidden rounded-full bg-bg-weak-50"
        >
          <span className="h-full bg-state-error-base" style={{ width: `${result.wrongPercent}%` }} />
          <span className="h-full bg-state-success-base" style={{ width: `${result.correctPercent}%` }} />
        </div>

        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-text-sub-600">
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-state-error-base" />
            {QUIZ_RESULT_COPY.legendWrong(result.wrong)}
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-state-success-base" />
            {QUIZ_RESULT_COPY.legendCorrect(result.correct)}
          </li>
        </ul>
      </div>

      <div className="grid grid-cols-2 divide-x divide-stroke-soft-200 rounded-14 border-2 border-orange-500 bg-bg-weak-50 py-3">
        <div className="flex flex-col items-center gap-0.5">
          <p className="text-cal-lg text-text-strong-950">
            {QUIZ_RESULT_COPY.tileCount(result.correct, result.total)}
          </p>
          <p className="text-small text-text-sub-600">{QUIZ_RESULT_COPY.tileCountLabel}</p>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <p className="text-cal-lg text-text-strong-950">
            {QUIZ_RESULT_COPY.tileScore(result.correctPercent)}
          </p>
          <p className="text-small text-text-sub-600">{QUIZ_RESULT_COPY.tileScoreLabel}</p>
        </div>
      </div>

      <ol className="flex flex-col gap-3">
        {result.items.map((item) => (
          <li key={item.position}>
            {/* A button, with a chevron, because it opens: the question as the reader
                answered it, the document's own words and the page. A card that did
                this without saying so would be the same defect as a row that says it
                opens and does not. */}
            <button
              type="button"
              onClick={onReview ? () => onReview(item.index) : undefined}
              disabled={!onReview}
              className="flex w-full items-start gap-3 rounded-14 bg-bg-weak-50 p-4 text-left transition-colors enabled:hover:bg-bg-soft-200 disabled:cursor-default"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-onest-medium-sm text-text-sub-600">Question {item.position}</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-6 bg-bg-white-0 px-2 py-px text-caption ${
                      item.correct ? "text-state-success-text" : "text-state-error-text"
                    }`}
                  >
                    <Icon name={item.correct ? "check" : "cancel-01"} className="size-3.5" />
                    {item.correct ? QUIZ_RESULT_COPY.correct : QUIZ_RESULT_COPY.wrong}
                  </span>
                  <span className="rounded-6 bg-bg-white-0 px-2 py-px text-caption text-text-sub-600">
                    {item.kind === "true_false" ? QUIZ_RESULT_COPY.trueFalse : QUIZ_RESULT_COPY.multipleChoice}
                  </span>
                </span>
                <span className="text-body text-text-strong-950">{item.stem}</span>
                <span className="text-body text-text-sub-600">
                  {item.correct ? item.chosenText : `${QUIZ_RESULT_COPY.correctAnswerIs} ${item.correctText}`}
                </span>
              </span>
              {onReview ? (
                <Icon name="arrow-left" className="mt-1 size-5 shrink-0 rotate-180 text-text-soft-400" />
              ) : null}
            </button>
          </li>
        ))}
      </ol>
    </div>

    <div className="flex shrink-0 gap-2">
      <Button onClick={onRetake} disabled={!onRetake} className="flex-1">
        {QUIZ_RESULT_COPY.retake}
      </Button>
      <Button variant="secondary" onClick={onNewQuiz} disabled={!onNewQuiz} className="flex-1">
        {QUIZ_RESULT_COPY.newQuiz}
      </Button>
    </div>
    </div>
  );
}

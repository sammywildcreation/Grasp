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
 *   "19/20 Answered" next to "5 Questions"  The frame's numbers contradict each
 *                 other, and "Answered" would read as the quiz's length. The second
 *                 tile says what was got right out of what was asked.
 *   "Back to main feature"  The panel's header already has the History button — the
 *                 locked "always a way back" — so a second one, in words nobody
 *                 chose, is not drawn.
 *
 * The accuracy tile is on `bg/weak-50` with an orange border, not the frame's
 * orange tint (`orange/50` does not invert). The bar's colours carry nothing alone:
 * the legend under it says every figure in words.
 */
export function QuizResults({
  title,
  result,
  finishedAt,
}: {
  title: string;
  result: QuizResult;
  /** When the attempt was finished, for the date line. */
  finishedAt: string | null;
}) {
  const when = formatSourceDate(finishedAt);

  return (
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
          aria-label={`${result.correctPercent}% ${QUIZ_RESULT_COPY.correct}, ${result.wrongPercent}% ${QUIZ_RESULT_COPY.wrong}`}
          className="flex h-2 w-full overflow-hidden rounded-full bg-bg-weak-50"
        >
          <span className="h-full bg-state-error-base" style={{ width: `${result.wrongPercent}%` }} />
          <span className="h-full bg-state-success-base" style={{ width: `${result.correctPercent}%` }} />
        </div>

        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-text-sub-600">
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-state-error-base" />
            {result.wrongPercent}% {QUIZ_RESULT_COPY.wrong}
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-state-success-base" />
            {result.correctPercent}% {QUIZ_RESULT_COPY.correct}
          </li>
        </ul>
      </div>

      <div className="grid grid-cols-2 divide-x divide-stroke-soft-200 rounded-14 border-2 border-orange-500 bg-bg-weak-50 py-3">
        <div className="flex flex-col items-center gap-0.5">
          <p className="text-cal-lg text-text-strong-950">{result.accuracy}%</p>
          <p className="text-small text-text-sub-600">{QUIZ_RESULT_COPY.accuracy}</p>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <p className="text-cal-lg text-text-strong-950">
            {result.correct}
            <span className="text-text-sub-600">/{result.total}</span>
          </p>
          <p className="text-small text-text-sub-600">{QUIZ_RESULT_COPY.correct}</p>
        </div>
      </div>

      <ol className="flex flex-col gap-3">
        {result.items.map((item) => (
          <li key={item.position} className="flex flex-col gap-3 rounded-14 bg-bg-weak-50 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-onest-medium-sm text-text-sub-600">Question {item.position}</p>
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
            </div>
            <p className="text-body text-text-strong-950">{item.stem}</p>
            <p className="text-body text-text-sub-600">
              {item.correct ? item.chosenText : `${QUIZ_RESULT_COPY.correctAnswerIs} ${item.correctText}`}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

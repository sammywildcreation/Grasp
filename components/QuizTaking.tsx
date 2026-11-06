"use client";

import { Button } from "./Button";
import { QuizOption } from "./QuizOption";
import { QuizRail } from "./QuizRail";
import { QuizResultCard } from "./QuizResultCard";
import { QuizResults } from "./QuizResults";
import { QuizSaveFailed } from "./QuizSaveFailed";
import {
  QUIZ_TAKE_COPY,
  currentStreak,
  evidenceLines,
  isCorrect,
  optionState,
  questionHeading,
  quizResult,
  railStates,
  type QuizTakeData,
} from "@/lib/quiz-take";
import { answerFor, canAdvance, currentQuestion, type TakeState } from "@/lib/quiz-take-state";

/**
 * One question at a time, from `422:3461` (question), `422:4411` (correct) and
 * `422:4097` (wrong), and the results screen when the attempt is done.
 *
 * It owns nothing: the attempt lives in the panel (`lib/quiz-take-state.ts`), which
 * stays mounted while the reader goes to History and back. This renders it.
 *
 * Choosing an option reveals the answer at once — no Submit, no waiting on the
 * network — and the answer is final. Next is shut until the question on screen has
 * one. On the last question it finishes the attempt, and the results appear only
 * once the server has saved it; until then nothing is claimed.
 */
export function QuizTaking({
  take,
  state,
  finishedAt,
  onChoose,
  onNext,
  onRetrySave,
  onReview,
  onReviewSelect,
  onRetake,
  onNewQuiz,
}: {
  take: QuizTakeData;
  state: TakeState;
  finishedAt: string | null;
  onChoose?: (optionId: string) => void;
  onNext?: () => void;
  onRetrySave?: () => void;
  /** Open a question of the results as answered. */
  onReview?: (index: number) => void;
  /** Jump to another question while reviewing. */
  onReviewSelect?: (index: number) => void;
  onRetake?: () => void;
  onNewQuiz?: () => void;
}) {
  const { questions } = take;
  const reviewing = state.phase === "results" && state.review !== null;

  if (state.phase === "results" && !reviewing) {
    return (
      <QuizResults
        title={take.title}
        result={quizResult(questions, state.answers)}
        finishedAt={finishedAt}
        onReview={onReview}
        onRetake={onRetake}
        onNewQuiz={onNewQuiz}
      />
    );
  }
  if (state.phase === "save-failed") {
    return <QuizSaveFailed busy={false} onRetry={onRetrySave} />;
  }

  // A review is the same screen as taking, read-only: the question on screen is the
  // one being reviewed, every answer is already in, and Next moves through them.
  const view: TakeState = reviewing ? { ...state, phase: "taking", index: state.review as number } : state;
  const q = currentQuestion(view, questions);
  if (!q) return null;
  const chosen = answerFor(view, q);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pt-3">
        <QuizRail
          states={railStates(questions, view.answers, view.index)}
          // The streak is about the attempt as it happened; a review is not it.
          streak={reviewing ? 0 : currentStreak(questions, view.answers)}
          onSelect={reviewing ? onReviewSelect : undefined}
        />

        <div className="flex flex-col gap-2">
          <h3 className="text-cal-2xl text-text-strong-950">{questionHeading(view.index, questions.length)}</h3>
          <p className="text-body text-text-sub-600">{q.stem}</p>
        </div>

        <div role="radiogroup" aria-label={q.stem} className="flex flex-col gap-3">
          {q.options.map((o) => (
            <QuizOption
              key={o.id}
              text={o.text}
              state={optionState(o.id, chosen, q.correctOption)}
              onChoose={onChoose ? () => onChoose(o.id) : undefined}
            />
          ))}
        </div>

        {chosen !== null ? (
          <QuizResultCard
            correct={isCorrect(q, chosen)}
            page={q.page}
            time={q.time}
            evidence={evidenceLines(q)}
            explanation={q.explanation}
          />
        ) : null}
      </div>

      <Button
        onClick={onNext}
        disabled={!onNext || !canAdvance(view, questions)}
        className="w-full shrink-0"
      >
        {QUIZ_TAKE_COPY.next}
      </Button>
    </div>
  );
}

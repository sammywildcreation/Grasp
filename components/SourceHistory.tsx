"use client";

import { Button } from "./Button";
import { FeatureIcon } from "./FeatureIcon";
import { Icon } from "./Icon";
import { formatSourceDate } from "@/lib/source-format";
import { isStalled } from "@/lib/stall";
import type { SummaryState } from "./SummaryPanel";
import { quizMeta, showsInHistory, type QuizRowState } from "@/lib/quiz-view";
import {
  flashcardsMeta,
  showsFlashcardsInHistory,
  type FlashcardRowState,
} from "@/lib/flashcard-view";

/**
 * The panel's default view, from "File history — panel" (5631:7524) and
 * "File history — nothing yet" (5631:7813).
 *
 * Everything ever made from this source, which today means the summary. Only
 * the latest activity of each kind is kept — a new quiz replaces the old quiz
 * — which is why the subtitle says so rather than leaving the reader to
 * discover it by losing something.
 *
 * Flashcards are Phase 3: rendered and disabled rather than hidden, because the
 * row of three is what the frame draws and what tells the reader what this
 * source could become. A disabled button that says why beats a button that
 * silently does nothing.
 *
 * **A quiz is listed and opens.** The row states what exists — "Made 5 Oct 2026 ·
 * 10 questions" — and takes the reader to it: a finished quiz to be taken, one being
 * written to its progress and Cancel, one that failed to Try again. (It was a flat
 * information row while a quiz could not be taken yet.)
 */
const KIND_LABELS: Record<string, string> = {
  document: "Document",
  audio: "Audio",
  video: "Video",
  recording: "Recording",
  link: "Link",
};

export function sourceKindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? "Document";
}

/**
 * What the summary row says under its name.
 *
 * Four states, not two. A row that shows a partial summary as finished — or as
 * failed — is the same silence this project has spent weeks removing: the
 * reader cannot tell from the list that four pages are missing, so they open
 * it expecting the whole document.
 *
 * "Stopped before finishing" is deliberately the same wording family as the
 * truncated-generation copy, so the app speaks with one voice about the same
 * kind of event.
 */
function summaryMeta(state: SummaryState, pageCount: number | null): string {
  if (state.status === "processing" || state.status === "pending") {
    return "Writing now";
  }
  if (state.status === "failed") return "Stopped before finishing";

  if (state.status === "partial") {
    const covered = new Set(state.sections.map((s) => s.cite.page)).size;
    return pageCount
      ? `Covers ${covered} of ${pageCount} pages`
      : `Covers ${covered} ${covered === 1 ? "page" : "pages"}`;
  }

  const when = formatSourceDate(state.updatedAt);
  const made = when ? `Made ${when.toLowerCase()}` : "Made";
  return pageCount ? `${made} from all ${pageCount} pages` : made;
}

export function SourceHistory({
  state,
  pageCount,
  quiz = null,
  quizResult = null,
  flashcards = null,
  onOpenSummary,
  onNewSummary,
  onOpenQuiz,
  onNewQuiz,
  onOpenFlashcards,
  onNewFlashcards,
}: {
  state: SummaryState;
  pageCount: number | null;
  /** The quiz activity, or null when there is none. */
  quiz?: QuizRowState | null;
  /** The latest finished attempt's score, or null when the quiz has not been taken. */
  quizResult?: { correct: number; total: number } | null;
  /** The flashcards activity, or null when there is none. */
  flashcards?: FlashcardRowState | null;
  /** Omitted by the style guide, which is a Server Component and cannot pass
      a function across the boundary. The controls are then inert, which is
      what a gallery wants. */
  onOpenSummary?: () => void;
  onNewSummary?: () => void;
  /** Opens the quiz to take it, or its generating / failed screen. */
  onOpenQuiz?: () => void;
  onNewQuiz?: () => void;
  /** Opens a deck being written or one that failed (Cancel / Try again live there). */
  onOpenFlashcards?: () => void;
  onNewFlashcards?: () => void;
}) {
  const hasSummary = state.status !== "none";
  const hasQuiz = showsInHistory(quiz);
  const hasFlashcards = showsFlashcardsInHistory(flashcards);

  /**
   * A run is going, so a second one cannot be started from here.
   *
   * This button used to stay live during a run, and pressing it is how seven
   * generations were started on one source. The server now refuses (409), but a
   * control that does nothing when pressed is the same defect as a spinner that
   * lies, so it is disabled and the row above it already says why: "Writing
   * now". `title` repeats it for a pointer; the visible line is for everyone
   * else, because a tooltip does not exist on a phone.
   *
   * Re-enabled once the run has gone quiet for as long as the server waits
   * before it will take a new request, because a run that died should not lock
   * the reader out of starting another. Same clock, same constant.
   */
  const running =
    (state.status === "processing" || state.status === "pending") &&
    !isStalled(state.status, state.updatedAt);

  // Same rule as the summary's button: not while a run is going, and live again
  // once it has been silent for as long as the server waits.
  const quizRunning =
    !!quiz &&
    (quiz.status === "processing" || quiz.status === "pending") &&
    !isStalled(quiz.status, quiz.updatedAt);

  // Same rule again: not while a run is going, live once it has gone quiet.
  const flashcardsRunning =
    !!flashcards &&
    (flashcards.status === "processing" || flashcards.status === "pending") &&
    !isStalled(flashcards.status, flashcards.updatedAt);

  const startSomethingNew = (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        onClick={onNewQuiz}
        disabled={quizRunning}
        title={quizRunning && quiz ? quizMeta(quiz) : undefined}
      >
        New quiz
      </Button>
      <Button
        variant="secondary"
        onClick={onNewFlashcards}
        disabled={flashcardsRunning}
        title={flashcardsRunning && flashcards ? flashcardsMeta(flashcards) : undefined}
      >
        New flashcards
      </Button>
      <Button
        variant="secondary"
        onClick={onNewSummary}
        disabled={running}
        title={running ? summaryMeta(state, pageCount) : undefined}
      >
        {hasSummary ? "New summary" : "New summary"}
      </Button>
    </div>
  );

  if (!hasSummary && !hasQuiz && !hasFlashcards) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-12 bg-bg-weak-50 text-text-soft-400">
          <Icon name="file-02" className="size-6" />
        </span>
        <div className="flex flex-col gap-2">
          <h3 className="text-onest-medium-lg text-text-strong-950">
            Nothing made from this yet
          </h3>
          <p className="text-body text-text-sub-600">
            Make a quiz, flashcards or a summary and it will be listed here, so
            you can come back to it later.
          </p>
        </div>
        {startSomethingNew}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-onest-medium-lg text-text-strong-950">History</h3>
        <p className="text-small text-text-sub-600">
          Everything made from this document. Making a new one replaces the
          last.
        </p>
      </div>

      {hasSummary ? (
      <button
        type="button"
        onClick={onOpenSummary}
        className="flex items-center gap-3 rounded-14 border border-stroke-soft-200 bg-bg-white-0 px-4 py-3 text-left transition-colors hover:bg-hover-weak"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-10 bg-bg-weak-50 text-text-sub-600">
          <FeatureIcon feature="summary" className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-ui-label text-text-strong-950">
            Summary
          </span>
          <span className="block truncate text-caption text-text-sub-600">
            {summaryMeta(state, pageCount)}
          </span>
        </span>
        <Icon name="arrow-left" className="size-5 shrink-0 rotate-180 text-text-soft-400" />
        </button>
      ) : null}

      {hasQuiz && quiz ? (
        <button
          type="button"
          onClick={onOpenQuiz}
          className="flex items-center gap-3 rounded-14 border border-stroke-soft-200 bg-bg-white-0 px-4 py-3 text-left transition-colors hover:bg-hover-weak"
        >
          <QuizRowBody meta={quizMeta(quiz, new Date(), quizResult)} />
          <Icon name="arrow-left" className="size-5 shrink-0 rotate-180 text-text-soft-400" />
        </button>
      ) : null}

      {hasFlashcards && flashcards ? (
        // A finished deck is information until it can be studied (piece 7), so it is
        // flat, with no chevron, as the quiz's row was. One being written or that
        // failed opens the flashcards view, where Cancel and Try again live.
        flashcards.status === "ready" || flashcards.status === "partial" ? (
          <div className="flex items-center gap-3 rounded-14 border border-stroke-soft-200 bg-bg-white-0 px-4 py-3">
            <FlashcardsRowBody meta={flashcardsMeta(flashcards)} />
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenFlashcards}
            className="flex items-center gap-3 rounded-14 border border-stroke-soft-200 bg-bg-white-0 px-4 py-3 text-left transition-colors hover:bg-hover-weak"
          >
            <FlashcardsRowBody meta={flashcardsMeta(flashcards)} />
            <Icon name="arrow-left" className="size-5 shrink-0 rotate-180 text-text-soft-400" />
          </button>
        )
      ) : null}

      <div className="flex flex-col gap-2">
        <p className="text-micro-label uppercase tracking-wide text-text-soft-400">
          Start something new
        </p>
        {startSomethingNew}
      </div>
    </div>
  );
}

function QuizRowBody({ meta }: { meta: string }) {
  return (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-10 bg-bg-weak-50 text-text-sub-600">
        <FeatureIcon feature="quiz" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-ui-label text-text-strong-950">Quiz</span>
        <span className="block truncate text-caption text-text-sub-600">{meta}</span>
      </span>
    </>
  );
}

function FlashcardsRowBody({ meta }: { meta: string }) {
  return (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-10 bg-bg-weak-50 text-text-sub-600">
        <FeatureIcon feature="flashcards" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-ui-label text-text-strong-950">Flashcards</span>
        <span className="block truncate text-caption text-text-sub-600">{meta}</span>
      </span>
    </>
  );
}

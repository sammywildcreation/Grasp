"use client";

import { Button } from "./Button";
import { FeatureIcon, type Feature } from "./FeatureIcon";
import { Icon } from "./Icon";
import { useUnitWords } from "./SourceUnit";
import { formatSourceDate } from "@/lib/source-format";
import { isStalled } from "@/lib/stall";
import { coveredPages } from "@/lib/summary-cite";
import { type MediaNoun } from "@/lib/source-noun";
import { mediaCovers } from "@/lib/summary-copy";
import { historySubtitle } from "@/lib/panel-view";
import type { SummaryState } from "./SummaryPanel";
import { quizMeta, showsInHistory, type QuizRowState } from "@/lib/quiz-view";
import {
  flashcardsMeta,
  showsFlashcardsInHistory,
  type FlashcardRowState,
} from "@/lib/flashcard-view";

/**
 * Level 3: the file's history, from "File history — panel" (6012:9520) and "nothing
 * yet" (5972:14335). It is reached only from a tool home's history row, and the chips
 * above it switch WHICH tool's history shows, in place (PANEL-UI.md). It is the one
 * screen shared by all three tools: the frames draw it once per flow.
 *
 * Quiz and summary keep only the latest ("Making a new one replaces the last").
 * Flashcards accumulate, so their line does not say that.
 */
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
function summaryMeta(state: SummaryState, pageCount: number | null, media: MediaNoun | null = null): string {
  if (state.status === "processing" || state.status === "pending") {
    return "Writing now";
  }
  if (state.status === "failed") return "Stopped before finishing";

  // Timed media has no pages to count. COPY IS MINE, flagged.
  if (media && state.status === "partial") return mediaCovers(media);

  if (state.status === "partial") {
    const covered = new Set(coveredPages(state.sections)).size;
    return pageCount
      ? `Covers ${covered} of ${pageCount} pages`
      : `Covers ${covered} ${covered === 1 ? "page" : "pages"}`;
  }

  const when = formatSourceDate(state.updatedAt);
  const made = when ? `Made ${when.toLowerCase()}` : "Made";
  return pageCount ? `${made} from all ${pageCount} pages` : made;
}

export function SourceHistory({
  tool,
  state,
  pageCount,
  media = null,
  quiz = null,
  quizResult = null,
  flashcards = null,
  onOpenSummary,
  onOpenQuiz,
  onOpenFlashcards,
  onStartTool,
}: {
  /** Which tool's history is showing: the chip that is selected. */
  tool: Feature;
  state: SummaryState;
  pageCount: number | null;
  /** Timed media's summary cites moments, so its row never counts pages; the noun is the one for its kind. */
  media?: MediaNoun | null;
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
  /** Opens the quiz to take it, or its generating / failed screen. */
  onOpenQuiz?: () => void;
  /** Opens a deck being written or one that failed (Cancel / Try again live there). */
  onOpenFlashcards?: () => void;
  /** START SOMETHING NEW: the tool's home. */
  onStartTool?: (tool: Feature) => void;
}) {
  const w = useUnitWords();
  const hasSummary = state.status !== "none";
  const hasQuiz = showsInHistory(quiz);
  const hasFlashcards = showsFlashcardsInHistory(flashcards);
  const has = tool === "summary" ? hasSummary : tool === "quiz" ? hasQuiz : hasFlashcards;

  // A run is going, so a second one cannot be started from here. A control that does
  // nothing when pressed is the same defect as a spinner that lies, so it is disabled
  // and the row says why ("Writing now"). Re-enabled once the run has been silent for
  // as long as the server waits before taking a new request: same clock, same constant.
  const running =
    (state.status === "processing" || state.status === "pending") &&
    !isStalled(state.status, state.updatedAt);
  const quizRunning =
    !!quiz &&
    (quiz.status === "processing" || quiz.status === "pending") &&
    !isStalled(quiz.status, quiz.updatedAt);
  const flashcardsRunning =
    !!flashcards &&
    (flashcards.status === "processing" || flashcards.status === "pending") &&
    !isStalled(flashcards.status, flashcards.updatedAt);

  const startSomethingNew = (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        onClick={() => onStartTool?.("quiz")}
        disabled={quizRunning}
        title={quizRunning && quiz ? quizMeta(quiz) : undefined}
      >
        New quiz
      </Button>
      <Button
        variant="secondary"
        onClick={() => onStartTool?.("flashcards")}
        disabled={flashcardsRunning}
        title={flashcardsRunning && flashcards ? flashcardsMeta(flashcards) : undefined}
      >
        New flashcards
      </Button>
      <Button
        variant="secondary"
        onClick={() => onStartTool?.("summary")}
        disabled={running}
        title={running ? w(summaryMeta(state, pageCount, media)) : undefined}
      >
        New summary
      </Button>
    </div>
  );

  if (!has) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-12 bg-bg-weak-50 text-text-soft-400">
          <FeatureIcon feature={tool} className="size-6" />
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
        <p className="text-small text-text-sub-600">{historySubtitle(tool, media)}</p>
      </div>

      {tool === "summary" ? (
        <button
          type="button"
          onClick={onOpenSummary}
          className="flex items-center gap-3 rounded-14 border border-stroke-soft-200 bg-bg-white-0 px-4 py-3 text-left transition-colors hover:bg-hover-weak"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-10 bg-bg-weak-50 text-text-sub-600">
            <FeatureIcon feature="summary" className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-ui-label text-text-strong-950">Summary</span>
            <span className="block truncate text-caption text-text-sub-600">
              {w(summaryMeta(state, pageCount, media))}
            </span>
          </span>
          <Icon name="arrow-right-02" className="size-5 shrink-0 text-text-strong-950" />
        </button>
      ) : null}

      {tool === "quiz" && quiz ? (
        <button
          type="button"
          onClick={onOpenQuiz}
          className="flex items-center gap-3 rounded-14 border border-stroke-soft-200 bg-bg-white-0 px-4 py-3 text-left transition-colors hover:bg-hover-weak"
        >
          <QuizRowBody meta={quizMeta(quiz, new Date(), quizResult)} />
          <Icon name="arrow-right-02" className="size-5 shrink-0 text-text-strong-950" />
        </button>
      ) : null}

      {tool === "flashcards" && flashcards ? (
        // A finished deck is information until it can be studied (piece 7), so it is
        // flat, with no chevron. One being written or that failed opens the flashcards
        // view, where Cancel and Try again live.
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
            <Icon name="arrow-right-02" className="size-5 shrink-0 text-text-strong-950" />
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

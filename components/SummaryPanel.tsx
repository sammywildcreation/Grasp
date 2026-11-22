"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { CitationChip } from "./CitationChip";
import { useUnitWords } from "./SourceUnit";
import { RecordingPartialNotice } from "./RecordingPartialNotice";
import { PARTIAL_DEFAULT, partialReasons } from "@/lib/partial-reasons";
import { mediaNoun, type MediaNoun } from "@/lib/source-noun";
import {
  summaryFailures,
  summaryGenericFailure,
  summaryOverviewHeading,
  summaryStalled,
  summaryStillWriting,
  summarySubtitle,
  summaryUnreadable,
} from "@/lib/summary-copy";
import { coveredPages, type SectionCite } from "@/lib/summary-cite";
import { workingCopy } from "@/lib/upload-status";
import { ProcessingState } from "./ProcessingState";
import { createClient } from "@/lib/supabase/client";
import { startSummary } from "@/app/(app)/actions";
import { isStalled } from "@/lib/stall";
import { useWatchedRow } from "@/lib/use-watched-row";
import { ConnectionLost } from "./ConnectionLost";
import { lostFromError, type LostReason } from "@/lib/lost";
import { SourceHistory } from "./SourceHistory";
import { GetStarted } from "./GetStarted";
import { ToolHistoryCard } from "./ToolHistoryCard";
import { WelcomePanel } from "./WelcomePanel";
import { SUMMARY_ART } from "@/lib/start-art";
import { panelTitle, toolOfView, type PanelTool, type PanelView } from "@/lib/panel-view";
import { ActivityPills, type Activity } from "./ActivityPills";
import { FlashcardPanel } from "./FlashcardPanel";
import { QuizPanel, type QuizIntent } from "./QuizPanel";
import { showsInHistory, type QuizRowState } from "@/lib/quiz-view";
import { showsFlashcardsInHistory, type FlashcardRowState } from "@/lib/flashcard-view";
import { quizResult } from "@/lib/quiz-take";
import { hasPart, type TopicOption } from "@/lib/generation-setup";
import type { QuizTakeData } from "@/lib/quiz-take";
import { SOURCE_ACTIVITY_EVENT, SOURCE_MADE_EVENT } from "@/lib/source-view";
import { formatPageRange, formatPageSentence } from "@/lib/page-range";
import { phaseLine, type GenerationPhase } from "@/lib/phase-copy";
import { describeRow, nextInstanceId, trace } from "@/lib/watch-debug";
import { createRowGate } from "@/lib/row-version";

/** A document's section cites a page; timed media's cites a stretch of audio or video. See lib/summary-cite.ts. */
export type Section = { heading: string; body: string; cite: SectionCite };

export type SummaryState = {
  status: "none" | "pending" | "processing" | "ready" | "partial" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  overview: string;
  sections: Section[];
  updatedAt: string | null;
  /** Chunks summarised so far, and in total. Zero before the first batch. */
  progressDone: number;
  progressTotal: number;
  /**
   * What the run is doing, and the pages it is on. The server writes these
   * before each unit of work, so the line under a summary that is still
   * being written can name a page instead of showing a spinner.
   */
  phase: GenerationPhase | null;
  phasePages: number[];
};

/**
 * Failure copy.
 *
 * These words are mine, not the design's — Sam is drawing these states. They
 * exist because the alternative is one "something went wrong" covering causes
 * that are completely different problems to the person reading them.
 *
 * no_credit is the one that earns its keep: an exhausted Anthropic balance is
 * not a bug in this app, and saying so plainly is the difference between
 * topping up an account and spending an hour debugging working code.
 */
/**
 * A job that outlived any worker that could still be running it. Saying so is
 * the only honest option: the row will never change on its own, so a spinner
 * here would run until the tab is closed.
 */
function Stalled({ stage, media }: { stage: "reading" | "writing"; media: MediaNoun | null }) {
  const w = useUnitWords();
  return <Notice title="This stopped part-way">{w(summaryStalled(stage, media))}</Notice>;
}

/**
 * Shown under the sections that have already arrived, while later batches are
 * still being written.
 *
 * PLACEHOLDER COPY. Sam has not written this line, and the numbers need a
 * label he chooses — see the note in the message accompanying this change. The
 * bar and the fraction are real data: chunks summarised over chunks total.
 */
function StillWriting({
  state,
  pageCount,
  media = null,
}: {
  state: SummaryState;
  pageCount: number | null;
  media?: MediaNoun | null;
}) {
  const w = useUnitWords();
  const pct =
    state.progressTotal > 0
      ? Math.round((state.progressDone / state.progressTotal) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-2 border-t border-stroke-soft-200 pt-4">
      <div className="h-2 w-full overflow-hidden rounded-full bg-bg-weak-50">
        <div
          className="h-full rounded-full bg-orange-500 transition-[width]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-small text-text-sub-600">
        {w(
          phaseLine({
            kind: "summary",
            phase: state.phase,
            units: state.phasePages,
            pageCount,
          }) ?? summaryStillWriting(media),
        )}
      </p>
    </div>
  );
}

/**
 * Said above the summary, which renders normally underneath: the content is
 * real and worth reading, so this is not an error block.
 *
 * bg/weak-50 with a 3px orange/500 left border, the same treatment as Notice
 * and for the same reason — orange/50 does not invert and the state/*\/lighter
 * tokens go full-strength in dark. Both are in the token traps.
 *
 * The page numbers come from the sections actually on screen. Nothing else is
 * trustworthy: coverage can be non-contiguous when a middle batch fails, and
 * printing a range wider than what was measured is the same failure as a wrong
 * page number.
 */
/**
 * Why pages are missing, and whether retrying can do anything about it.
 *
 * Line two names whose problem it is without making the reader learn our
 * billing. "retry: false" is not a detail: a button that cannot succeed is its
 * own small lie, and nothing the reader presses will put credit on an account.
 */
/**
 * Reasons that name the pages themselves, so the "Missing:" line is suppressed
 * rather than saying the same numbers twice.
 *
 * The two are not interchangeable, and the difference is what we can evidence.
 * "Had nothing to summarise" is a claim about the reader's document, and it is
 * only made when the page's own extracted text is short enough to support it.
 * "Couldn't be summarised" is a claim about us, and it is what gets said when
 * the model declined a page that plainly has content — which is the honest
 * sentence, and the one that does not tell someone their page is empty when
 * they can see that it is not.
 *
 * Retry follows from that: nothing can be summarised out of an empty page, but
 * a page we failed on is worth another attempt.
 */
const SELF_NAMING: Record<
  string,
  (pages: string) => { reason: string; retry: boolean }
> = {
  pages_without_content: (pages) => ({
    reason: `${pages} had nothing to summarise.`,
    retry: false,
  }),
  pages_not_summarised: (pages) => ({
    reason: `${pages} couldn’t be summarised. You can try again.`,
    retry: true,
  }),
};

/**
 * Sits above the summary, which renders normally underneath: the content is
 * real and worth reading, so this is not an error block.
 *
 * bg/weak-50 with a 3px orange/500 left border, the same treatment as Notice
 * and for the same reason — orange/50 does not invert and the
 * state/*\/lighter tokens go full-strength in dark. Both are in the token traps.
 *
 * The count leads and the missing pages follow, because the four pages a reader
 * has to go and read themselves are the useful fact, not the sixteen they do
 * not. Both come from the sections actually on screen: coverage can be
 * non-contiguous when a middle batch fails, and printing a range wider than
 * what was measured is the same failure as a wrong page number.
 *
 * The button is `primary`. Secondary's ground IS bg/weak-50 — this notice's
 * ground — so it rendered as bare text with no edge, which is what Sam saw.
 * Ghost was not enough either: measured on the running page it sat 1.09:1
 * against the notice and its border 1.03:1, invisible in light. Every variant
 * that reads on a weak ground in BOTH themes is a filled one, and of those the
 * brand fill is the honest choice: this is the one action the notice offers.
 */
export function PartialNotice({
  pages,
  total,
  errorCode,
  onRetry,
  media = null,
}: {
  pages: number[];
  total: number | null;
  errorCode: string | null;
  /** Timed media has no pages: the notice names no count and no range, only that part of it is missing. */
  media?: MediaNoun | null;
  /** Omitted by the style guide, which is a Server Component and cannot pass
      a function across the boundary. The button is then inert, which is what
      a gallery wants. */
  onRetry?: () => void;
}) {
  // Pasted text says "part" where a document says "page" (12 Nov 2026); the numbers are the same, and they are parts.
  const w = useUnitWords();
  if (media) return <RecordingPartialNotice media={media} errorCode={errorCode} onRetry={onRetry} />;

  const covered = new Set(pages.filter(Number.isFinite));
  if (covered.size === 0) return null;

  const missing =
    total && total >= covered.size
      ? Array.from({ length: total }, (_, i) => i + 1).filter(
          (page) => !covered.has(page),
        )
      : [];

  const selfNaming = errorCode ? SELF_NAMING[errorCode] : undefined;
  const namesPages = Boolean(selfNaming) && missing.length > 0;

  const { reason, retry } = namesPages
    ? selfNaming!(formatPageSentence(missing))
    : (errorCode && partialReasons(null)[errorCode]) || PARTIAL_DEFAULT;

  return (
    <div className="flex flex-col items-start gap-3 rounded-14 border-l-[3px] border-orange-500 bg-bg-weak-50 px-5 py-4">
      <div className="flex flex-col gap-1">
        <p className="text-ui-label text-text-strong-950">
          {w(
            total
              ? `This summary covers ${covered.size} of ${total} pages.`
              : `This summary covers ${covered.size} ${covered.size === 1 ? "page" : "pages"}.`,
          )}
        </p>
        {missing.length > 0 && !namesPages ? (
          <p className="text-ui-label text-text-strong-950">
            Missing: {formatPageRange(missing)}.
          </p>
        ) : null}
        <p className="text-small text-text-sub-600">{w(reason)}</p>
      </div>

      {retry ? (
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function SummaryPanel({
  sourceId,
  sourceStatus,
  sourceError,
  sourceUpdatedAt,
  pageCount,
  sourceKind,
  sourceTitle,
  initial,
  quizInitial,
  quizTake,
  topics,
  flashcardsTitle,
  flashcardsInitial,
}: {
  sourceId: string;
  sourceStatus: string;
  sourceError: string | null;
  sourceUpdatedAt: string | null;
  /** The document's length, for the partial notice. Null when unknown. */
  pageCount: number | null;
  /** For the panel header: "History \u00b7 Document". */
  sourceKind: string;
  /** The source's own title: a quiz of the whole source is named after it. */
  sourceTitle?: string;
  initial: SummaryState;
  /** The quiz activity as the server saw it. The quiz view owns it from there. */
  quizInitial: QuizRowState;
  /** The live quiz's questions and any open attempt, or null when there is no quiz. */
  quizTake: QuizTakeData | null;
  /** "This document" and the document's own sections, for the setup form. */
  topics: TopicOption[];
  /** The name of the deck that exists now, or null: the next deck's name avoids it. */
  flashcardsTitle: string | null;
  /** The flashcards activity as the server saw it. The flashcards view owns it from there. */
  flashcardsInitial: FlashcardRowState;
}) {
  const w = useUnitWords();
  const [state, setState] = useState<SummaryState>(initial);
  const [starting, setStarting] = useState(false);
  // The row this panel is waiting on cannot be read (connection or session gone). A working message for work we can no longer see is a
  // spinner that lies, so while this is set the working states below say so instead (see ConnectionLost).
  const [lost, setLost] = useState<LostReason | null>(null);
  /** The noun for this source, or null for a document. Decides every chip and every sentence that names the source. */
  const media = mediaNoun(sourceKind);
  const timed = media !== null;

  // Which rows are worth acting on. Seeded with the version the server rendered
  // this page from, so the catch-up fetch of that same row is a duplicate and
  // costs no round trip for sections the page already carries.
  const rowGate = useRef(createRowGate(initial.updatedAt));
  // Only the newest summary fetch may write to the screen: two in flight can
  // finish out of order, and the older answer must not overwrite the newer.
  const loadSeq = useRef(0);

  // Diagnostics only: which mount of the panel this is, and what it is showing.
  const [panelId] = useState(nextInstanceId);
  useEffect(() => {
    trace("panel", "mount", { panelId, sourceId, initialStatus: initial.status });
    return () => trace("panel", "unmount", { panelId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * A source opens on the welcome panel (level 1). A chip opens that tool's home
   * (level 2), always, from anywhere; the history screen (level 3) is reached only
   * from a tool home's history row, and its chips switch which tool's history shows,
   * in place. There is no "back to History" control on the tool screens: the chips
   * are the navigation. See PANEL-UI.md and `lib/panel-view.ts`.
   */
  const [view, setView] = useState<PanelView>("welcome");
  /** Which tool's history the history screen shows. */
  const [historyTool, setHistoryTool] = useState<PanelTool>("summary");
  function openHistory(tool: PanelTool) {
    setHistoryTool(tool);
    setView("history");
  }
  // The quiz view reports its row here, so History can list the quiz and the
  // pills can mark it without a second subscription.
  const [quiz, setQuiz] = useState<QuizRowState>(quizInitial);
  // The latest finished attempt's score, for History's row. Keyed by the quiz it is
  // for, so a replacement quiz does not inherit the old one's result.
  const [quizScore, setQuizScore] = useState<{ runId: string; correct: number; total: number } | null>(() => {
    if (!quizTake?.finished || quizTake.finished.answers.length === 0) return null;
    const r = quizResult(quizTake.questions, quizTake.finished.answers);
    return { runId: quizTake.runId, correct: r.correct, total: r.total };
  });
  const score = quizScore && quizTake && quizScore.runId === quizTake.runId ? quizScore : null;
  // What the reader opened the quiz view for, applied each time it is opened.
  const [quizIntent, setQuizIntent] = useState<QuizIntent>("new");
  const [quizOpenToken, setQuizOpenToken] = useState(0);
  const quizRef = useRef(quiz);
  useEffect(() => {
    quizRef.current = quiz;
  }, [quiz]);

  // The flashcards view reports its row here too, for the same reasons.
  const [flashcards, setFlashcards] = useState<FlashcardRowState>(flashcardsInitial);
  const [flashcardsOpenToken, setFlashcardsOpenToken] = useState(0);
  function openFlashcards() {
    setFlashcardsOpenToken((n) => n + 1);
    setView("flashcards");
  }

  function openQuiz(intent: QuizIntent) {
    setQuizIntent(intent);
    setQuizOpenToken((n) => n + 1);
    setView("quiz");
  }

  /**
   * A chip opens its activity. The mobile pills announce theirs through
   * SOURCE_ACTIVITY_EVENT (the pills stand in for the History list on a phone) and
   * the desktop panel's own chips call this directly: one function, so the two
   * cannot open different things.
   *
   * Every chip opens its tool's home (Sam, 7 Oct 2026), even when the tool already has
   * a finished result: the result is reached through the history row.
   */
  const selectChip = useRef((which: string | undefined) => {
    if (which === "quiz") {
      setQuizIntent("start");
      setQuizOpenToken((n) => n + 1);
      setView("quiz");
    } else if (which === "flashcards") {
      setFlashcardsOpenToken((n) => n + 1);
      setView("flashcards");
    } else {
      setView("summary-home");
    }
  });
  useEffect(() => {
    const open = (e: Event) => {
      selectChip.current((e as CustomEvent<{ activity?: string }>).detail?.activity);
    };
    window.addEventListener(SOURCE_ACTIVITY_EVENT, open);
    return () => window.removeEventListener(SOURCE_ACTIVITY_EVENT, open);
  }, []);

  // Diagnostics only: every change to what the panel would render.
  useEffect(() => {
    trace("panel", "render-state", {
      panelId,
      status: state.status,
      sections: state.sections.length,
      phase: state.phase,
      view,
      starting,
    });
  }, [panelId, state.status, state.sections.length, state.phase, view, starting]);

  // Tell the pills what exists. The server is right on arrival and this keeps
  // it right afterwards, so a summary generated in this session marks its pill
  // without waiting for a reload.
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(SOURCE_MADE_EVENT, {
        detail: {
          made: [
            ...(state.status === "none" ? [] : ["summary"]),
            ...(showsInHistory(quiz) ? ["quiz"] : []),
            ...(showsFlashcardsInHistory(flashcards) ? ["flashcards"] : []),
          ],
        },
      }),
    );
  }, [state.status, quiz, flashcards]);

  // Same discipline as the upload screen: the channel is live before anything
  // is triggered, the current row is fetched once it joins, and a slow poll
  // sits underneath in case Realtime goes away entirely.
  const { refresh } = useWatchedRow<{
    id: string;
    kind: string;
    status: SummaryState["status"];
    error_code: string | null;
    error_message: string | null;
    updated_at: string | null;
    progress_done: number | null;
    progress_total: number | null;
    phase: SummaryState["phase"];
    phase_pages: number[] | null;
  }>({
    table: "activities",
    select:
      "id, kind, status, error_code, error_message, updated_at, progress_done, progress_total, phase, phase_pages",
    filter: `source_id=eq.${sourceId}`,
    // The realtime filter cannot express two conditions; the fetch can, and
    // must, or it will see the quiz activity too once Phase 3 exists.
    match: { kind: "summary" },
    enabled: true,
    onError: (error) => setLost(lostFromError(error)),
    onRecover: () => setLost(null),
    isTerminal: (row) =>
      row.status === "ready" ||
      row.status === "partial" ||
      row.status === "failed",
    onRow: (row) => {
      trace("panel", "onRow", { panelId, row: describeRow(row) });
      if (row.kind !== "summary") return;
      // A row can arrive several times and out of order — an event, then a poll
      // of the same version, then a late burst of older events. Acting on each
      // cost a round trip per delivery and let an older row put the screen back.
      const verdict = rowGate.current.accept(row.updated_at);
      if (verdict !== "apply") {
        trace("panel", "row-skipped", { panelId, verdict });
        return;
      }
      setState((prev) => ({
        ...prev,
        status: row.status,
        errorCode: row.error_code,
        errorMessage: row.error_message,
        updatedAt: row.updated_at ?? prev.updatedAt,
        progressDone: row.progress_done ?? prev.progressDone,
        progressTotal: row.progress_total ?? prev.progressTotal,
        phase: row.phase ?? null,
        phasePages: row.phase_pages ?? [],
      }));
      // Load on every change, not only when ready: sections are written batch
      // by batch, and that is the whole point of doing it this way.
      void loadSummary(row.id);
    },
  });

  async function loadSummary(activityId: string) {
    const seq = ++loadSeq.current;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("summaries")
      .select("overview, sections")
      .eq("activity_id", activityId)
      .maybeSingle();
    trace("panel", "loadSummary", {
      panelId,
      found: !!data,
      sections: Array.isArray(data?.sections) ? data.sections.length : null,
      error: error?.message,
    });
    // A newer fetch has started since this one did, so this answer is old.
    if (seq !== loadSeq.current) return;
    if (data) {
      setState((prev) => ({
        ...prev,
        overview: data.overview ?? "",
        sections: (data.sections ?? []) as Section[],
      }));
    }
  }

  async function generate() {
    trace("panel", "generate-click", {
      panelId,
      status: state.status,
      sections: state.sections.length,
      visibility: typeof document === "undefined" ? null : document.visibilityState,
    });
    setStarting(true);
    // Starting a summary means watching it happen, not returning to a list.
    setView("summary");
    setState((prev) => ({
      ...prev,
      status: "processing",
      errorCode: null,
      updatedAt: new Date().toISOString(),
      overview: "",
      sections: [],
      progressDone: 0,
      progressTotal: 0,
      phase: null,
      phasePages: [],
    }));
    trace("panel", "startSummary-sent", { panelId });
    // The request can fail before it reaches the server (no connection): that rejects rather than answering. Quiz and flashcards catch it
    // and show their failure; this does the same, so `starting` always clears and the failure branch below always runs.
    let res: Awaited<ReturnType<typeof startSummary>>;
    try {
      res = await startSummary(sourceId);
    } catch {
      res = { ok: false, error: "request failed" };
    }
    trace("panel", "startSummary-returned", { panelId, res });
    setStarting(false);
    // Look at the row again now, after the server has accepted the run, so the
    // row read is already `processing` and not the finished one this panel
    // was opened on. The watcher would hear the events anyway, but a dropped
    // socket must not be able to hide a run the reader has just started.
    if (res.ok) refresh();
    if (res.ok && res.alreadyRunning) {
      // Nothing was started: a generation is already running and this attached
      // to it. The optimistic blanking above hid what that run had written so
      // far, so put it back — the watched row carries on from here.
      if (res.activityId) void loadSummary(res.activityId);
      return;
    }
    if (!res.ok) {
      setState((prev) => ({
        ...prev,
        status: "failed",
        errorCode: "generation_failed",
        errorMessage: res.error ?? null,
      }));
    }
  }

  // The source itself failed, so there is nothing to generate from. The
  // message comes from the row rather than from a lookup here, because the
  // function that failed knows more about why than this component does.
  if (sourceStatus === "failed") {
    return (
      <Notice title={summaryUnreadable(media)}>
        {sourceError ?? "Extraction failed."}
      </Notice>
    );
  }

  if (sourceStatus !== "ready") {
    if (isStalled(sourceStatus, sourceUpdatedAt)) return <Stalled stage="reading" media={media} />;
    // Media is still being transcribed: Sam's own working line for it, never "pages".
    if (media) {
      const copy = workingCopy("processing", media);
      return <ProcessingState title={copy.title} status={copy.line} />;
    }
    return <ProcessingState title="Processing" status={w("Reading the pages...")} />;
  }

  const working =
    state.status === "processing" || state.status === "pending" || starting;

  /** The summary itself, in whichever state it is currently in. */
  function activity() {
    // A run we can no longer see is not "stalled" and not "writing": say we cannot reach the server. Wins over both.
    if (working && !starting && lost && state.sections.length === 0) {
      return <ConnectionLost reason={lost} thing="summary" back="library" onRetry={refresh} />;
    }

    if (working && !starting && !lost && isStalled(state.status, state.updatedAt)) {
      return (
        <div className="flex flex-col gap-4">
          <Stalled stage="writing" media={media} />
          <Button variant="secondary" onClick={generate}>
            Try again
          </Button>
        </div>
      );
    }

    // Nothing has landed yet, so there is nothing to reveal.
    if (working && state.sections.length === 0) {
      return <ProcessingState title="Processing" status="Writing the summary..." />;
    }

    if (state.status === "failed") {
      const failure = (state.errorCode && summaryFailures(media, hasPart(topics))[state.errorCode]) || summaryGenericFailure(media);
      return (
        <div className="flex flex-col gap-4">
          <Notice title={w(failure.title)}>{w(failure.body)}</Notice>
          {failure.retry ? (
            <Button variant="secondary" onClick={generate}>
              Try again
            </Button>
          ) : null}
        </div>
      );
    }

    if (state.sections.length > 0) {
      return (
        <div className="flex flex-col gap-6">
          {state.status === "partial" ? (
            <PartialNotice
              pages={coveredPages(state.sections)}
              media={media}
              total={pageCount}
              errorCode={state.errorCode}
              onRetry={generate}
            />
          ) : null}

          {state.overview ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-card-title text-text-strong-950">
                {summaryOverviewHeading(media)}
              </h3>
              <p className="text-body text-text-sub-600">{state.overview}</p>
            </div>
          ) : null}

          {state.sections.map((section, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-card-title text-text-strong-950">
                  {section.heading}
                </h3>
                <CitationChip cite={section.cite} timed={timed} />
              </div>
              <p className="text-body text-text-sub-600">{section.body}</p>
            </div>
          ))}

          {working ? (
            lost && !starting ? (
              <ConnectionLost reason={lost} thing="summary" back="library" onRetry={refresh} />
            ) : (
              <StillWriting state={state} pageCount={pageCount} media={media} />
            )
          ) : null}
        </div>
      );
    }

    // Nothing has been made and nothing is being made. History is the only
    // sensible place to be.
    return null;
  }

  // The summary's own screen: a result, or a run being watched. A chip opens the
  // home instead, unless a run is going, when the home would hide the progress.
  const summaryScreen = view === "summary" || (view === "summary-home" && working);
  const showing = summaryScreen && state.status !== "none" ? activity() : null;
  const madeTools: Activity[] = [
    ...(state.status === "none" ? [] : (["summary"] as Activity[])),
    ...(showsInHistory(quiz) ? (["quiz"] as Activity[]) : []),
    ...(showsFlashcardsInHistory(flashcards) ? (["flashcards"] as Activity[]) : []),
  ];
  const toolView = view === "quiz" || view === "flashcards";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <div className="flex shrink-0 items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-ui-label text-text-sub-600">
          {panelTitle(view, sourceKind)}
        </p>
      </div>

      {/* The chip row, in the desktop panel (the frames put it under the header; the
          welcome panel carries its own in the body). On a phone the top bar already
          carries it, so a second row here would be two. In history the chips switch
          which tool's history shows, in place; everywhere else they open a tool home. */}
      {view === "welcome" ? null : (
        <div className="-mt-2 hidden shrink-0 xl:block">
          <ActivityPills
            selected={view === "history" ? historyTool : toolOfView(view)}
            made={madeTools}
            onSelect={(a) => (view === "history" ? setHistoryTool(a) : selectChip.current(a))}
            className="px-0 py-0"
          />
        </div>
      )}

      <div className={`min-h-0 flex-1 ${toolView ? "flex flex-col" : ""}`}>
        {toolView ? null : view === "welcome" ? (
          <WelcomePanel made={madeTools} onSelect={(a) => selectChip.current(a)} />
        ) : view === "history" ? (
          <SourceHistory
            tool={historyTool}
            state={state}
            pageCount={pageCount}
            media={media}
            quiz={quiz}
            quizResult={score}
            flashcards={flashcards}
            onOpenSummary={() => setView("summary")}
            onOpenQuiz={() => openQuiz("take")}
            onOpenFlashcards={openFlashcards}
            onStartTool={(t) => selectChip.current(t)}
          />
        ) : showing ? (
          showing
        ) : (
          <GetStarted
            art={SUMMARY_ART}
            heading="Generate Summary"
            subtitle={w(summarySubtitle(media, hasPart(topics)))}
            cta="Get Started"
            onStart={generate}
            history={
              state.status !== "none" ? (
                <ToolHistoryCard
                  feature="summary"
                  title="Summary History"
                  subtitle="View the summary you made before"
                  onOpen={() => openHistory("summary")}
                />
              ) : null
            }
          />
        )}
        <QuizPanel
          sourceId={sourceId}
          sourceTitle={sourceTitle}
          topics={topics}
          media={media}
          initial={quizInitial}
          take={quizTake}
          intent={quizIntent}
          openToken={quizOpenToken}
          active={view === "quiz"}
          onState={setQuiz}
          onFinished={() => openHistory("quiz")}
          onResult={setQuizScore}
          onOpenHistory={() => openHistory("quiz")}
        />
        <FlashcardPanel
          sourceId={sourceId}
          topics={topics}
          media={media}
          liveTitle={flashcardsTitle}
          initial={flashcardsInitial}
          openToken={flashcardsOpenToken}
          active={view === "flashcards"}
          onState={setFlashcards}
        />
      </div>
    </div>
  );
}

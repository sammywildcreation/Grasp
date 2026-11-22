"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  cancelQuiz,
  discardAttempt,
  finishAttempt,
  getAttemptProgress,
  getQuizCapacity,
  recordAnswer,
  startQuiz,
} from "@/app/(app)/actions";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { QuizAttemptInProgress } from "./QuizAttemptInProgress";
import { FailedPanel } from "./FailedPanel";
import { GeneratingPanel } from "./GeneratingPanel";
import { QuizSetup } from "./QuizSetup";
import { GetStarted } from "./GetStarted";
import { ToolHistoryCard } from "./ToolHistoryCard";
import { QUIZ_ART } from "@/lib/start-art";
import { QuizTaking } from "./QuizTaking";
import { createRowGate } from "@/lib/row-version";
import { useWatchedRow } from "@/lib/use-watched-row";
import { ConnectionLost } from "./ConnectionLost";
import { lostFromError, type LostReason } from "@/lib/lost";
import { QUIZ_OPENING_COPY, QUIZ_START_COPY, quizName, quizSubtitle, setupCopy, type QuizForm } from "@/lib/quiz-setup";
import type { MediaNoun } from "@/lib/source-noun";
import { hasPart, type GenerationScope, type StartResult, type TopicOption } from "@/lib/generation-setup";
import {
  quizFailedCopy,
  quizGeneratingCopy,
  QUIZ_REPLACE_FAILED_COPY,
  type QuizRowState,
} from "@/lib/quiz-view";
import { CANCELLED, RUN_FAILED, generationScreen } from "@/lib/generation-view";
import { isOpening, quizResult, takeIsCurrent, type QuizTakeData } from "@/lib/quiz-take";
import {
  advance,
  choose,
  closeReview,
  freshTake,
  initialTake,
  isOpenAttempt,
  openReview,
  retrySave,
  reviewNext,
  saved,
  saveFailed,
  withAttemptId,
  type TakeState,
} from "@/lib/quiz-take-state";

type StartForm = QuizForm & { count: number; scope: GenerationScope };

/** What the reader came for: to take the quiz that exists, or to make a new one. */
/** "start" is the quiz's home screen, which a chip always opens; "take" opens the quiz itself. */
export type QuizIntent = "start" | "take" | "new";

/**
 * The quiz view of the source panel: setup, generating, the failure screen, the
 * open-attempt screen, and — once a quiz exists — taking it.
 *
 * Always mounted, shown only while `active`, because (1) the watcher has to keep
 * hearing the quiz activity whichever view the reader is on, and (2) **an attempt
 * in progress has to survive a trip to History and back**: it blocks a replacement
 * at the database until it is finished or discarded, so its state lives here and not
 * in the screen that draws it.
 *
 * It starts nothing on its own. Every run begins from the setup form, whose
 * Generate is live only once the capacity call has answered.
 *
 * **Cancel is real** (see `cancelQuiz`). **Answers are revealed at once and written
 * in the background**, one at a time in order so the first one can create the
 * attempt; a failed write is silent because finishing re-sends every answer. **The
 * finish write is never silent**: it shows "Couldn't save your results." with a retry
 * and shows no score it has not saved.
 */
export function QuizPanel({
  sourceId,
  sourceTitle,
  topics,
  media = null,
  initial,
  take,
  intent,
  openToken,
  active,
  onState,
  onFinished,
  onResult,
  onOpenHistory,
}: {
  sourceId: string;
  /** The source's noun when it is timed media (`source-noun.ts`): its copy says that word, and its questions cite moments. */
  media?: MediaNoun | null;
  /** The source's own title, which names a quiz of the whole source. */
  sourceTitle?: string;
  topics: TopicOption[];
  initial: QuizRowState;
  /** The live quiz's questions, or null when there is none. */
  take: QuizTakeData | null;
  /** What the reader opened this for. Applied each time `openToken` changes. */
  intent: QuizIntent;
  openToken: number;
  active: boolean;
  /** Told whenever the row changes, so History and the pills can follow. */
  onState: (row: QuizRowState) => void;
  /** A run reached ready or partial while the reader was here: back to History. */
  onFinished: () => void;
  /** An attempt was saved: History's row says "6 of 10 correct". */
  onResult: (result: { runId: string; correct: number; total: number }) => void;
  /** The history card on the home screen: the quiz's history, one tap away. */
  onOpenHistory: () => void;
}) {
  const router = useRouter();

  const [row, setRow] = useState<QuizRowState>(initial);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  /** A start was refused for replacing a quiz the page did not know about. */
  const [forceReplace, setForceReplace] = useState(false);
  /** Try again with nothing remembered: show the form rather than guess. */
  const [forceSetup, setForceSetup] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // The row this screen waits on cannot be read (connection or session gone): the generating screen says so instead of showing progress it can no longer see.
  const [lost, setLost] = useState<LostReason | null>(null);

  // Taking. Reset when a different quiz arrives, and when the reader opens the
  // panel again — adjusting state while rendering, not in an effect.
  const [takeRunId, setTakeRunId] = useState(take?.runId ?? null);
  const [takeState, setTakeState] = useState<TakeState>(() =>
    take ? initialTake(take.questions, take.attempt, take.finished) : freshTake(),
  );
  const [finishedAt, setFinishedAt] = useState<string | null>(take?.finished?.finishedAt ?? null);
  /** The newest run failed but the older quiz is still here: said once, with Try again. */
  const [failureNote, setFailureNote] = useState(false);
  const [mode, setMode] = useState<QuizIntent>(intent);
  const [seenToken, setSeenToken] = useState(openToken);
  /** The live run whose questions were still not here after the wait (see `opening`): "Still loading" with Try again. */
  const [lateFor, setLateFor] = useState<string | null>(null);
  /** An open attempt the server told us about that this panel did not know. */
  const [serverAttempt, setServerAttempt] = useState<{ id: string; answered: number } | null>(null);
  const [discarding, setDiscarding] = useState(false);

  if ((take?.runId ?? null) !== takeRunId) {
    setTakeRunId(take?.runId ?? null);
    setTakeState(take ? initialTake(take.questions, take.attempt, take.finished) : freshTake());
    setFinishedAt(take?.finished?.finishedAt ?? null);
  }
  if (openToken !== seenToken) {
    setSeenToken(openToken);
    setMode(intent);
    setServerAttempt(null);
    // Reopening a taken quiz shows its results (Sam, 5 Oct 2026), so nothing is
    // reset here but a review left open and a note that has been seen.
    if (takeState.review !== null) setTakeState(closeReview(takeState));
    setFailureNote(false);
  }

  const rowGate = useRef(createRowGate(initial.updatedAt));
  const lastForm = useRef<StartForm | null>(null);
  const previousStatus = useRef(initial.status);
  /** Answers are written one at a time, in order: the first creates the attempt. */
  const chain = useRef<Promise<void>>(Promise.resolve());
  const attemptId = useRef<string | null>(take?.attempt?.id ?? null);

  useEffect(() => {
    onState(row);
  }, [row, onState]);

  // The stall is a function of the clock, so something has to move the clock
  // while a run is going. Nothing else would re-render a screen that is waiting.
  useEffect(() => {
    if (row.status !== "processing" && row.status !== "pending") return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [row.status]);

  const { refresh } = useWatchedRow<{
    id: string;
    kind: string;
    status: QuizRowState["status"];
    error_code: string | null;
    updated_at: string | null;
    progress_done: number | null;
    progress_total: number | null;
    live_run_id: string | null;
  }>({
    table: "activities",
    select:
      "id, kind, status, error_code, updated_at, progress_done, progress_total, live_run_id",
    filter: `source_id=eq.${sourceId}`,
    // The realtime filter takes one condition; the fetch takes two and must, or
    // it would see the summary's activity too.
    match: { kind: "quiz" },
    enabled: true,
    onError: (error) => setLost(lostFromError(error)),
    onRecover: () => setLost(null),
    isTerminal: (r) => r.status === "ready" || r.status === "partial" || r.status === "failed",
    onRow: (r) => {
      if (r.kind !== "quiz") return;
      if (rowGate.current.accept(r.updated_at) !== "apply") return;
      setRow((prev) => ({
        status: r.status,
        errorCode: r.error_code,
        updatedAt: r.updated_at ?? prev.updatedAt,
        progressDone: r.progress_done ?? prev.progressDone,
        progressTotal: r.progress_total ?? prev.progressTotal,
        liveRunId: r.live_run_id,
      }));
      const wasGoing = previousStatus.current === "processing" || previousStatus.current === "pending";
      previousStatus.current = r.status;
      if (wasGoing && (r.status === "ready" || r.status === "partial") && r.error_code === RUN_FAILED) {
        // The newest run failed and the function put the reader's older quiz back.
        // Nothing is shown over a quiz they can still use: they are returned to it,
        // and told, once, that the replacement did not work.
        setMode("take");
        setFailureNote(true);
      } else if (wasGoing && (r.status === "ready" || r.status === "partial")) {
        // The new quiz's questions are on the server and not in this page: ask
        // the page to load them. The panel stays mounted, so nothing else resets.
        //
        // FINISHING A GENERATION LANDS ON THE RESULT, not on History (Sam, 10 Oct 2026). A chip tapped
        // is NAVIGATION and opens level 2; a generation completing is the end of an action the reader
        // started and sat through, and lands on what they made. Do not "fix" one into the other.
        router.refresh();
        setMode("take");
      }
    },
  });

  const replaces = row.liveRunId !== null || forceReplace;
  const screenNow = generationScreen(row, now);
  // Only a quiz that IS the live one can be taken or shown: right after a generation the previous
  // quiz's questions are still in `take`, and presence is the wrong question (see `takeIsCurrent`).
  const current = takeIsCurrent(take, row.liveRunId) ? take : null;
  const canTake = !!current && current.questions.length > 0 && (row.status === "ready" || row.status === "partial");
  /**
   * A quiz exists and is being opened, but its questions are not here yet: right after a generation
   * (the previous quiz's questions are still loaded and are not the live one), or any time the reader
   * opens a quiz the page has not loaded. **This state NEVER falls through to the setup form, however
   * long it lasts** (Sam, 10 Oct 2026): the quiz still exists, and a Generate Quiz button under the
   * reader's thumb would replace the one they just made. After a wait it says so and offers Try again.
   */
  const opening = isOpening({ mode, canTake, liveRunId: row.liveRunId, status: row.status });
  const late = opening && lateFor === row.liveRunId;

  // The wait is a timer armed while opening and nothing else: when it fires the screen says "Still loading".
  useEffect(() => {
    if (!opening || lateFor === row.liveRunId) return;
    const id = setTimeout(() => setLateFor(row.liveRunId), 8_000);
    return () => clearTimeout(id);
  }, [opening, lateFor, row.liveRunId]);

  /** The attempt that is open, from what this panel knows or what the server said. */
  const openAttempt = isOpenAttempt(takeState)
    ? { id: takeState.attemptId, answered: takeState.answers.length }
    : serverAttempt;

  type Screen =
    | "generating"
    | "stalled"
    | "failed"
    | "taking"
    | "attempt"
    | "start"
    | "opening"
    | "setup";
  let screen: Screen;
  if (screenNow === "generating" || screenNow === "stalled") screen = screenNow;
  else if (screenNow === "failed" && !forceSetup) screen = "failed";
  else if (mode === "start") screen = "start";
  else if (mode === "take" && canTake) screen = "taking";
  else if (opening) screen = "opening";
  else if (openAttempt) screen = "attempt";
  else screen = "setup";

  function markGoing(total: number) {
    previousStatus.current = "processing";
    setForceSetup(false);
    setFailureNote(false);
    setRow((prev) => ({
      ...prev,
      status: "processing",
      errorCode: null,
      updatedAt: new Date().toISOString(),
      progressDone: 0,
      progressTotal: total,
    }));
    refresh();
  }

  async function begin(form: StartForm): Promise<{ ok: true } | { ok: false; message: string }> {
    setStarting(true);
    let result: StartResult;
    try {
      result = await startQuiz(
        sourceId,
        {
          // Named, never typed (Sam, 10 Oct 2026): the SOURCE'S title and the date, "Measuring Social Impact: A
          // Practical Guide \u00b7 12 Oct", and only a quiz scoped to something narrower than the whole source
          // is named for that scope. No "(2)" suffix: only the latest quiz per source is kept, so a second
          // one replaces the first and there is never a pair to tell apart. The server still requires a
          // title, so the column stays populated and nothing migrates.
          title: quizName(form.topicId, topics, sourceTitle, new Date()),
          count: form.count,
          questionType: form.questionType,
          level: form.level,
          scope: form.scope,
        },
        replaces,
      );
    } catch {
      result = { ok: false, code: "failed", error: "request failed" };
    }
    setStarting(false);

    if (result.ok) {
      lastForm.current = form;
      markGoing(form.count);
      return { ok: true };
    }
    if (result.code === "would_replace") {
      // The page did not know a quiz exists. Say so, and the next press replaces.
      setForceReplace(true);
      return { ok: false, message: setupCopy(media, hasPart(topics)).replaces };
    }
    if (result.code === "exceeds_capacity") {
      return { ok: false, message: setupCopy(media, hasPart(topics)).supports(result.capacity) };
    }
    if (result.code === "attempt_in_progress") {
      // An attempt this panel did not know was open (another tab). The screen is
      // the warning; it needs the number.
      const id = result.attemptId ?? null;
      const progress = id ? await getAttemptProgress(id) : null;
      if (id) setServerAttempt({ id, answered: progress && progress.ok ? progress.answered : 0 });
      return { ok: true };
    }
    // Anything else did not start. The failure screen is the honest place for it.
    setRow((prev) => ({ ...prev, status: "failed", errorCode: result.code }));
    return { ok: true };
  }

  async function retry() {
    const form = lastForm.current;
    if (!form) {
      setForceSetup(true);
      return;
    }
    await begin(form);
  }

  /** Try again from the note: the same settings if we have them, else the form. */
  async function retryReplacement() {
    setFailureNote(false);
    const form = lastForm.current;
    if (!form) {
      setMode("new");
      return;
    }
    await begin(form);
  }

  async function cancel() {
    setCancelling(true);
    let result: Awaited<ReturnType<typeof cancelQuiz>>;
    try {
      result = await cancelQuiz(sourceId);
    } catch {
      result = { ok: false, error: "request failed" };
    }
    setCancelling(false);
    if (!result.ok) {
      // Nothing was stopped, and the screen still says so: the run is going and
      // the button is live again. There are no words drawn for this case.
      console.warn(`cancel failed: ${result.error}`);
      return;
    }
    if (result.status) {
      previousStatus.current = result.status;
      setRow((prev) => ({
        ...prev,
        status: result.status!,
        errorCode: result.status === "failed" ? CANCELLED : null,
        updatedAt: new Date().toISOString(),
      }));
      if (result.status === "ready" || result.status === "partial") onFinished();
    }
    refresh();
  }

  /* ----------------------------------------------------------------- taking */

  /** Writes one answer in the background. A failure is silent: finishing repairs it. */
  function record(questionId: string, chosen: string) {
    if (!take) return;
    chain.current = chain.current
      .then(async () => {
        const r = await recordAnswer({
          activityId: take.activityId,
          runId: take.runId,
          attemptId: attemptId.current,
          questionId,
          chosen,
        });
        if (r.ok) {
          attemptId.current = r.attemptId;
          setTakeState((s) => withAttemptId(s, r.attemptId));
        }
      })
      .catch(() => {});
  }

  function onChoose(optionId: string) {
    if (!take) return;
    const next = choose(takeState, take.questions, optionId);
    if (next === takeState) return;
    setTakeState(next);
    const answer = next.answers[next.answers.length - 1];
    record(answer.questionId, answer.chosen);
  }

  /** Finishes the attempt, and shows results only once the server has saved it. */
  async function finish(state: TakeState) {
    if (!take) return;
    try {
      await chain.current;
      // Every background write may have failed, including the one that creates the
      // attempt. Make sure there is one before finishing.
      if (!attemptId.current && state.answers.length > 0) {
        const first = state.answers[0];
        const r = await recordAnswer({
          activityId: take.activityId,
          runId: take.runId,
          attemptId: null,
          questionId: first.questionId,
          chosen: first.chosen,
        });
        if (r.ok) attemptId.current = r.attemptId;
      }
      const id = attemptId.current;
      if (!id) throw new Error("no attempt");
      const r = await finishAttempt({ attemptId: id, runId: take.runId, answers: state.answers });
      if (!r.ok) throw new Error(r.error);
      attemptId.current = null;
      setFinishedAt(new Date().toISOString());
      setTakeState((s) => saved(s));
      const result = quizResult(take.questions, state.answers);
      onResult({ runId: take.runId, correct: result.correct, total: result.total });
    } catch {
      setTakeState((s) => saveFailed(s));
    }
  }

  function onNext() {
    if (!take) return;
    const next = advance(takeState, take.questions);
    if (next === takeState) return;
    setTakeState(next);
    if (next.phase === "saving") void finish(next);
  }

  function onRetrySave() {
    const next = retrySave(takeState);
    if (next === takeState) return;
    setTakeState(next);
    void finish(next);
  }

  function onReview(index: number) {
    if (!take) return;
    setTakeState((s) => openReview(s, take.questions, index));
  }

  function onReviewNext() {
    if (!take) return;
    setTakeState((s) => reviewNext(s, take.questions));
  }

  /** "Take it again": a fresh attempt, and nothing of the finished one is deleted. */
  function onRetake() {
    attemptId.current = null;
    setTakeState(freshTake());
    setFinishedAt(null);
    setMode("take");
  }

  async function onDiscard() {
    setDiscarding(true);
    const id = takeState.attemptId ?? serverAttempt?.id ?? null;
    await chain.current;
    const idNow = attemptId.current ?? id;
    if (idNow) {
      const r = await discardAttempt(idNow);
      if (!r.ok) {
        setDiscarding(false);
        console.warn(`discard failed: ${r.error}`);
        return;
      }
    }
    attemptId.current = null;
    setServerAttempt(null);
    setTakeState(freshTake());
    setMode("new");
    setDiscarding(false);
  }

  if (!active) return null;

  const showNote =
    failureNote && (screen === "taking" || screen === "setup" || screen === "attempt" || screen === "start");

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3">
      {showNote ? (
        <Notice title={QUIZ_REPLACE_FAILED_COPY.note}>
          <div className="pt-2">
            <Button variant="secondary" onClick={retryReplacement} disabled={starting}>
              {QUIZ_REPLACE_FAILED_COPY.retry}
            </Button>
          </div>
        </Notice>
      ) : null}
      {(screen === "generating" || screen === "stalled") && lost ? (
        <ConnectionLost reason={lost} thing="quiz" back="library" onRetry={refresh} />
      ) : screen === "generating" || screen === "stalled" ? (
        <GeneratingPanel
          copy={quizGeneratingCopy(media)}
          done={row.progressDone}
          total={row.progressTotal}
          stalled={screen === "stalled"}
          cancelling={cancelling}
          onCancel={cancel}
        />
      ) : screen === "failed" ? (
        <FailedPanel copy={quizFailedCopy(media)} busy={starting} onRetry={retry} />
      ) : screen === "opening" ? (
        late ? (
          <Notice title={QUIZ_OPENING_COPY.late}>
            <div className="pt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setLateFor(null);
                  router.refresh();
                }}
              >
                {QUIZ_OPENING_COPY.tryAgain}
              </Button>
            </div>
          </Notice>
        ) : (
          <div className="min-h-0 flex-1" aria-busy="true" />
        )
      ) : screen === "start" ? (
        <GetStarted
          art={QUIZ_ART}
          heading={QUIZ_START_COPY.heading}
          subtitle={quizSubtitle(media, hasPart(topics))}
          cta={QUIZ_START_COPY.getStarted}
          onStart={() => setMode("new")}
          history={
            canTake ? (
              <ToolHistoryCard
                feature="quiz"
                title={QUIZ_START_COPY.historyTitle}
                subtitle={QUIZ_START_COPY.historySubtitle}
                onOpen={onOpenHistory}
              />
            ) : null
          }
        />
      ) : screen === "taking" && take ? (
        <QuizTaking
          take={take}
          state={takeState}
          finishedAt={finishedAt}
          onChoose={onChoose}
          onNext={takeState.phase === "results" ? onReviewNext : onNext}
          onRetrySave={onRetrySave}
          onReview={onReview}
          onReviewSelect={onReview}
          onRetake={onRetake}
          onNewQuiz={() => setMode("new")}
        />
      ) : screen === "attempt" && openAttempt ? (
        <QuizAttemptInProgress
          answered={openAttempt.answered}
          busy={discarding}
          onContinue={take ? () => setMode("take") : undefined}
          onDiscard={onDiscard}
        />
      ) : (
        <QuizSetup
          topics={topics}
          media={media}
          replaces={replaces}
          loadCapacity={(scope) => getQuizCapacity(sourceId, scope)}
          onGenerate={begin}
        />
      )}
    </div>
  );
}

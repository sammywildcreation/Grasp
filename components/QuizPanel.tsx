"use client";

import { useEffect, useRef, useState } from "react";
import { cancelQuiz, getQuizCapacity, startQuiz } from "@/app/(app)/actions";
import { QuizFailed } from "./QuizFailed";
import { QuizGenerating } from "./QuizGenerating";
import { QuizSetup } from "./QuizSetup";
import { createRowGate } from "@/lib/row-version";
import { useWatchedRow } from "@/lib/use-watched-row";
import {
  QUIZ_SETUP_COPY,
  type QuizForm,
  type QuizScope,
  type StartQuizResult,
  type TopicOption,
} from "@/lib/quiz-setup";
import { CANCELLED, quizScreen, type QuizRowState } from "@/lib/quiz-view";

type StartForm = QuizForm & { count: number; scope: QuizScope };

/**
 * The quiz view of the source panel: setup, then generating, with the failure
 * screen when it breaks. Always mounted, shown only while `active`, because the
 * watcher has to keep hearing the quiz activity whichever view the reader is on —
 * History lists it and the pills mark it from what this reports.
 *
 * It starts nothing on its own. Every run begins from the setup form, whose
 * Generate is live only once the capacity call has answered.
 *
 * **Cancel is real.** It asks the function to stop the run, which restores the
 * reader's older quiz if they have one and deletes only what this run wrote. The
 * row it comes back to decides what is shown: a cancelled first quiz is the setup
 * form again (never "Quiz didn't generate" — they pressed the button), and a
 * cancelled replacement goes back to History with the old quiz untouched.
 */
export function QuizPanel({
  sourceId,
  topics,
  initial,
  active,
  onState,
  onFinished,
}: {
  sourceId: string;
  topics: TopicOption[];
  initial: QuizRowState;
  active: boolean;
  /** Told whenever the row changes, so History and the pills can follow. */
  onState: (row: QuizRowState) => void;
  /** A run reached ready or partial while the reader was here: back to History. */
  onFinished: () => void;
}) {
  const [row, setRow] = useState<QuizRowState>(initial);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  /** A start was refused for replacing a quiz the page did not know about. */
  const [forceReplace, setForceReplace] = useState(false);
  /** Try again with nothing remembered: show the form rather than guess. */
  const [forceSetup, setForceSetup] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const rowGate = useRef(createRowGate(initial.updatedAt));
  const lastForm = useRef<StartForm | null>(null);
  const previousStatus = useRef(initial.status);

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
      if (wasGoing && (r.status === "ready" || r.status === "partial")) onFinished();
    },
  });

  const replaces = row.liveRunId !== null || forceReplace;
  const screenNow = quizScreen(row, now);
  // A finished quiz opens the form (to make a replacement, with the warning);
  // History is where a finished quiz is shown.
  const screen =
    screenNow === "finished" || (screenNow === "failed" && forceSetup) ? "setup" : screenNow;

  function markGoing(total: number) {
    previousStatus.current = "processing";
    setForceSetup(false);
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
    let result: StartQuizResult;
    try {
      result = await startQuiz(
        sourceId,
        {
          title: form.title,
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
      return { ok: false, message: QUIZ_SETUP_COPY.replaces };
    }
    if (result.code === "exceeds_capacity") {
      return { ok: false, message: QUIZ_SETUP_COPY.supports(result.capacity) };
    }
    // Anything else did not start. The failure screen is the honest place for it;
    // an open attempt would be a different screen ("continue or discard"), which
    // belongs to the screen that takes a quiz and cannot happen before that
    // exists.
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

  if (!active) return null;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {screen === "generating" || screen === "stalled" ? (
        <QuizGenerating
          done={row.progressDone}
          total={row.progressTotal}
          stalled={screen === "stalled"}
          cancelling={cancelling}
          onCancel={cancel}
        />
      ) : screen === "failed" ? (
        <QuizFailed busy={starting} onRetry={retry} />
      ) : (
        <QuizSetup
          topics={topics}
          replaces={replaces}
          loadCapacity={(scope) => getQuizCapacity(sourceId, scope)}
          onGenerate={begin}
        />
      )}
    </div>
  );
}

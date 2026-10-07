"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { FailedPanel } from "./FailedPanel";
import { FlashcardSetup } from "./FlashcardSetup";
import { GeneratingPanel } from "./GeneratingPanel";
import { GetStarted, type StartArt } from "./GetStarted";
import { Notice } from "./Notice";
import { ToolHistoryCard } from "./ToolHistoryCard";
import { cancelFlashcards, getFlashcardsCapacity, startFlashcards } from "@/app/(app)/actions";
import { createRowGate } from "@/lib/row-version";
import { useWatchedRow } from "@/lib/use-watched-row";
import type { StartResult, TopicOption } from "@/lib/generation-setup";
import { CANCELLED, RUN_FAILED, generationScreen } from "@/lib/generation-view";
import {
  FLASHCARD_SETUP_COPY,
  FLASHCARDS_HISTORY_COPY,
  deckName,
  type FlashcardChoice,
  type FlashcardForm,
} from "@/lib/flashcard-setup";
import {
  FLASHCARDS_FAILED_COPY,
  FLASHCARDS_GENERATING_COPY,
  FLASHCARDS_REPLACE_FAILED_COPY,
  hasDeck,
  type FlashcardRowState,
} from "@/lib/flashcard-view";

/**
 * PLACEHOLDER ART. Sam is exporting the Get Started blob (light and dark) from the
 * frames (6 Oct 2026); until it arrives this is the generating blob, so the layout
 * is real and the picture is not. Swap these two paths and nothing else.
 */
const START_ART: StartArt = {
  light: "/illustrations/quiz-generating.png", // TODO(assets): flashcards-start.png
  dark: "/illustrations/quiz-generating-dark.png", // TODO(assets): flashcards-start-dark.png
};

/**
 * The flashcards view of the source panel, piece 6: the Get Started screen, the
 * setup form, the generating and stalled screens, and the failure screen. **Nothing
 * here opens a deck**: studying one is piece 7, so a finished run hands the reader
 * back to History, where the deck's row is, as the quiz did before it could be taken.
 *
 * Always mounted, shown only while `active`, so the watcher keeps hearing the
 * flashcards activity whichever view the reader is on.
 *
 * **It starts nothing on its own.** Pressing a chip opens Get Started; Get Started
 * opens the form; only the form's Generate starts a run, and only once the capacity
 * call has answered, a title is typed and a count is chosen.
 *
 * **The check that a deck already exists is made here, from the row the page
 * loaded** and kept current by the watcher: no fetch when Get Started is pressed.
 * The form warns before Generate and sends `replace: true` only when it did; if the
 * page did not know (another tab), the server answers 409 `would_replace`, the
 * warning appears, and the next press replaces — the quiz's exact behaviour.
 *
 * **Cancel is real** (`cancelFlashcards`) and live from the first frame. The bar
 * sits at "0 of N cards written" until the first batch lands, 10-18 s in the real
 * runs: a KNOWN ROUGH EDGE, accepted and recorded in CLAUDE.md.
 */
export function FlashcardPanel({
  sourceId,
  topics,
  liveTitle,
  initial,
  openToken,
  active,
  onState,
  onFinished,
  onOpenHistory,
}: {
  sourceId: string;
  topics: TopicOption[];
  /** The name of the deck that exists now (the one a new deck replaces), or null. */
  liveTitle: string | null;
  initial: FlashcardRowState;
  /** Applied each time it changes: the reader pressed the chip, so start from Get Started. */
  openToken: number;
  active: boolean;
  /** Told whenever the row changes, so History and the chips can follow. */
  onState: (row: FlashcardRowState) => void;
  /** A run reached ready or partial while the reader was here: back to History. */
  onFinished: () => void;
  /** The history card: until a deck can be opened (piece 7) it opens the History view. */
  onOpenHistory: () => void;
}) {
  const router = useRouter();

  const [row, setRow] = useState<FlashcardRowState>(initial);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  /** A start was refused for replacing a deck the page did not know about. */
  const [forceReplace, setForceReplace] = useState(false);
  /** Try again with nothing remembered: show the form rather than guess. */
  const [forceSetup, setForceSetup] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  /** Get Started first; the form once the reader presses it. */
  const [stage, setStage] = useState<"start" | "form">("start");
  const [seenToken, setSeenToken] = useState(openToken);
  /** The newest run failed but the older deck is still here: said once, with Try again. */
  const [failureNote, setFailureNote] = useState(false);

  if (openToken !== seenToken) {
    setSeenToken(openToken);
    setStage("start");
    setFailureNote(false);
  }

  const rowGate = useRef(createRowGate(initial.updatedAt));
  const lastForm = useRef<FlashcardForm | null>(null);
  const previousStatus = useRef(initial.status);

  useEffect(() => {
    onState(row);
  }, [row, onState]);

  // The stall is a function of the clock, so something has to move the clock while
  // a run is going. Nothing else would re-render a screen that is waiting.
  useEffect(() => {
    if (row.status !== "processing" && row.status !== "pending") return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [row.status]);

  const { refresh } = useWatchedRow<{
    id: string;
    kind: string;
    status: FlashcardRowState["status"];
    error_code: string | null;
    updated_at: string | null;
    progress_done: number | null;
    progress_total: number | null;
    live_set_run_id: string | null;
  }>({
    table: "activities",
    select:
      "id, kind, status, error_code, updated_at, progress_done, progress_total, live_set_run_id",
    filter: `source_id=eq.${sourceId}`,
    // The realtime filter takes one condition; the fetch takes two and must, or it
    // would see the quiz's and the summary's activities too.
    match: { kind: "flashcards" },
    enabled: true,
    isTerminal: (r) => r.status === "ready" || r.status === "partial" || r.status === "failed",
    onRow: (r) => {
      if (r.kind !== "flashcards") return;
      if (rowGate.current.accept(r.updated_at) !== "apply") return;
      setRow((prev) => ({
        status: r.status,
        errorCode: r.error_code,
        updatedAt: r.updated_at ?? prev.updatedAt,
        progressDone: r.progress_done ?? prev.progressDone,
        progressTotal: r.progress_total ?? prev.progressTotal,
        liveRunId: r.live_set_run_id,
      }));
      const wasGoing = previousStatus.current === "processing" || previousStatus.current === "pending";
      previousStatus.current = r.status;
      if (wasGoing && (r.status === "ready" || r.status === "partial") && r.error_code === RUN_FAILED) {
        // The newest run failed and the function put the reader's older deck back.
        // Nothing is shown over a deck they still have; they are told, once.
        setStage("start");
        setFailureNote(true);
      } else if (wasGoing && (r.status === "ready" || r.status === "partial")) {
        // The page's own copy of the row is older than this: ask it to reload.
        router.refresh();
        onFinished();
      }
    },
  });

  const replaces = hasDeck(row) || forceReplace;
  const screenNow = generationScreen(row, now);

  let screen: "generating" | "stalled" | "failed" | "start" | "form";
  if (screenNow === "generating" || screenNow === "stalled") screen = screenNow;
  else if (screenNow === "failed" && !forceSetup) screen = "failed";
  else screen = stage;

  function markGoing(total: number) {
    previousStatus.current = "processing";
    setForceSetup(false);
    setFailureNote(false);
    // Shown at once, before the first card: the count names the target, Cancel is
    // live, and nothing waits on a round trip to say a run has begun.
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

  async function begin(choice: FlashcardChoice): Promise<{ ok: true } | { ok: false; message: string }> {
    // The deck is NAMED, never typed: "<scope> · <date>", with " (2)" for a same-day
    // repeat. The previous name is this session's last deck if there is one, else the
    // one the page loaded (only the latest deck is kept, so that is the only clash).
    const form: FlashcardForm = {
      title: deckName(choice.scopeLabel, new Date(), lastForm.current?.title ?? liveTitle),
      count: choice.count,
      scope: choice.scope,
    };
    return start(form);
  }

  async function start(form: FlashcardForm): Promise<{ ok: true } | { ok: false; message: string }> {
    setStarting(true);
    let result: StartResult;
    try {
      result = await startFlashcards(sourceId, form, replaces);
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
      // The page did not know a deck exists. Say so, and the next press replaces.
      setForceReplace(true);
      return { ok: false, message: FLASHCARD_SETUP_COPY.replaces };
    }
    if (result.code === "exceeds_capacity") {
      return { ok: false, message: FLASHCARD_SETUP_COPY.supports(result.capacity) };
    }
    // Anything else did not start. The failure screen is the honest place for it.
    setRow((prev) => ({ ...prev, status: "failed", errorCode: result.code }));
    return { ok: true };
  }

  async function retry() {
    const form = lastForm.current;
    if (!form) {
      setForceSetup(true);
      setStage("form");
      return;
    }
    await start(form);
  }

  /** Try again from the note: the same settings if we have them, else the form. */
  async function retryReplacement() {
    setFailureNote(false);
    const form = lastForm.current;
    if (!form) {
      setStage("form");
      return;
    }
    await start(form);
  }

  async function cancel() {
    setCancelling(true);
    let result: Awaited<ReturnType<typeof cancelFlashcards>>;
    try {
      result = await cancelFlashcards(sourceId);
    } catch {
      result = { ok: false, error: "request failed" };
    }
    setCancelling(false);
    if (!result.ok) {
      // Nothing was stopped, and the screen still says so: the run is going and the
      // button is live again. There are no words drawn for this case.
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

  const showNote = failureNote && (screen === "start" || screen === "form");

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3">
      {showNote ? (
        <Notice title={FLASHCARDS_REPLACE_FAILED_COPY.note}>
          <div className="pt-2">
            <Button variant="secondary" onClick={retryReplacement} disabled={starting}>
              {FLASHCARDS_REPLACE_FAILED_COPY.retry}
            </Button>
          </div>
        </Notice>
      ) : null}
      {screen === "generating" || screen === "stalled" ? (
        <GeneratingPanel
          copy={FLASHCARDS_GENERATING_COPY}
          done={row.progressDone}
          total={row.progressTotal}
          stalled={screen === "stalled"}
          cancelling={cancelling}
          onCancel={cancel}
        />
      ) : screen === "failed" ? (
        <FailedPanel copy={FLASHCARDS_FAILED_COPY} busy={starting} onRetry={retry} />
      ) : screen === "form" ? (
        <FlashcardSetup
          topics={topics}
          replaces={replaces}
          loadCapacity={(scope) => getFlashcardsCapacity(sourceId, scope)}
          onGenerate={begin}
        />
      ) : (
        <GetStarted
          art={START_ART}
          heading={FLASHCARD_SETUP_COPY.heading}
          subtitle={FLASHCARD_SETUP_COPY.subtitle}
          cta={FLASHCARD_SETUP_COPY.getStarted}
          onStart={() => setStage("form")}
          history={
            hasDeck(row) ? (
              <ToolHistoryCard
                feature="flashcards"
                title={FLASHCARDS_HISTORY_COPY.title}
                subtitle={FLASHCARDS_HISTORY_COPY.subtitle}
                onOpen={onOpenHistory}
              />
            ) : null
          }
        />
      )}
    </div>
  );
}

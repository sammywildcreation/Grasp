"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { FailedPanel } from "./FailedPanel";
import { FlashcardSetup } from "./FlashcardSetup";
import { GeneratingPanel } from "./GeneratingPanel";
import { FlashcardAllCards, type AllCard } from "./FlashcardAllCards";
import { FlashcardDeckHome } from "./FlashcardDeckHome";
import { FlashcardDone, type DoneCard } from "./FlashcardDone";
import { FlashcardReview } from "./FlashcardReview";
import { FlashcardWaiting } from "./FlashcardWaiting";
import { Notice } from "./Notice";
import {
  cancelFlashcards,
  finishFlashcardReview,
  getFlashcardDeck,
  getFlashcardsCapacity,
  listFlashcardDeck,
  rateFlashcard,
  startFlashcardReview,
  startFlashcards,
} from "@/app/(app)/actions";
import type { DeckSummary } from "@/lib/flashcard-deck";
import { useReaderClock } from "@/lib/use-reader-clock";
import { laterDue, REVIEW_COPY, type ReviewCard } from "@/lib/flashcard-review";
import * as session from "@/lib/flashcard-session";
import { waitingInfo } from "@/lib/flashcard-session";
import { createRowGate } from "@/lib/row-version";
import { useWatchedRow } from "@/lib/use-watched-row";
import { ConnectionLost } from "./ConnectionLost";
import { lostFromError, type LostReason } from "@/lib/lost";
import { hasPart, type StartResult, type TopicOption } from "@/lib/generation-setup";
import type { MediaNoun } from "@/lib/source-noun";
import { CANCELLED, RUN_FAILED, generationScreen } from "@/lib/generation-view";
import {
  flashcardSetupCopy,
  deckName,
  type FlashcardChoice,
  type FlashcardForm,
} from "@/lib/flashcard-setup";
import {
  flashcardsFailedCopy,
  flashcardsGeneratingCopy,
  FLASHCARDS_REPLACE_FAILED_COPY,
  hasDeck,
  type FlashcardRowState,
} from "@/lib/flashcard-view";

type Stage = "home" | "form" | "review" | "done" | "all";

/** The cards rated this session, in deck order, each with how it stands. */
function doneCards(q: session.SessionState, byId: Record<string, ReviewCard>): DoneCard[] {
  return Object.keys(q.shown)
    .map((id) => byId[id])
    .filter((c): c is ReviewCard => !!c)
    .sort((a, b) => a.position - b.position)
    .map((c) => ({ id: c.id, position: c.position, question: c.question, outcome: session.outcome(q, c.id) }));
}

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
  media = null,
  liveTitle,
  initial,
  openToken,
  active,
  onState,
}: {
  sourceId: string;
  topics: TopicOption[];
  /** The source's noun when it is timed media: its words say that, and its cards cite moments, never pages. */
  media?: MediaNoun | null;
  /** The name of the deck that exists now (the one a new deck replaces), or null. */
  liveTitle: string | null;
  initial: FlashcardRowState;
  /** Applied each time it changes: the reader pressed the chip, so start from Get Started. */
  openToken: number;
  active: boolean;
  /** Told whenever the row changes, so History and the chips can follow. */
  onState: (row: FlashcardRowState) => void;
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
  // The row this screen waits on cannot be read (connection or session gone): the generating screen says so instead of showing progress it can no longer see.
  const [lost, setLost] = useState<LostReason | null>(null);
  /** The home first (one component, four states); the form, a review, its end, or the whole deck. */
  const [stage, setStage] = useState<Stage>("home");
  const [seenToken, setSeenToken] = useState(openToken);
  /** The newest run failed but the older deck is still here: said once, with Try again. */
  const [failureNote, setFailureNote] = useState(false);

  // ---- the deck home's data, the review in progress, and the all-cards list ----------
  // The reader's zone, instant and date: recomputed when the tab becomes visible again or the
  // window regains focus (no timer), so a deck left open overnight does not keep yesterday's badges.
  const { tz, today, now: readerNow } = useReaderClock();
  const [deckNonce, setDeckNonce] = useState(0);
  /** The counts, stored with the key they answered, so "loading" is derived and cannot stick. */
  const [deck, setDeck] = useState<{
    key: string;
    result: { ok: true; summary: DeckSummary; hasSessions: boolean } | { ok: false; error: string };
  } | null>(null);
  const [queue, setQueue] = useState<session.SessionState | null>(null);
  const [cardsById, setCardsById] = useState<Record<string, ReviewCard>>({});
  const [hiddenExplanations, setHiddenExplanations] = useState<string[]>([]);
  const [reviewError, setReviewError] = useState<"start" | "save" | null>(null);
  const [starting2, setStarting2] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const finishingRef = useRef(false);
  const [doneDeck, setDoneDeck] = useState<DeckSummary | null>(null);
  const [allCards, setAllCards] = useState<AllCard[] | null>(null);
  const [allFailed, setAllFailed] = useState(false);
  /** Ratings not yet saved, in order: a rating builds on the one before it. */
  const writes = useRef<{ cardId: string; rating: "got_it" | "bring_back"; delay: number | null }[]>([]);

  if (openToken !== seenToken) {
    setSeenToken(openToken);
    // A chip always opens the tool's home, even from the middle of a review: the
    // rating already saved is saved, and the queue is the reader's to restart.
    setStage("home");
    setFailureNote(false);
    setDeckNonce((n) => n + 1);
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
    onError: (error) => setLost(lostFromError(error)),
    onRecover: () => setLost(null),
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
        setStage("home");
        setFailureNote(true);
      } else if (wasGoing && (r.status === "ready" || r.status === "partial")) {
        // The page's own copy of the row is older than this: ask it to reload. The new
        // deck's home (screen 05) is what the reader lands on.
        router.refresh();
        setStage("home");
        setDeckNonce((n) => n + 1);
      }
    },
  });

  const replaces = hasDeck(row) || forceReplace;
  const screenNow = generationScreen(row, now);

  let screen: "generating" | "stalled" | "failed" | Stage;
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
      return { ok: false, message: flashcardSetupCopy(media, hasPart(topics)).replaces };
    }
    if (result.code === "exceeds_capacity") {
      return { ok: false, message: flashcardSetupCopy(media, hasPart(topics)).supports(result.capacity) };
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
      if (result.status === "ready" || result.status === "partial") {
        setStage("home");
        setDeckNonce((n) => n + 1);
      }
    }
    refresh();
  }

  // ---- deck home data ------------------------------------------------------------------
  const deckKey = `${row.liveRunId}:${deckNonce}:${today}`;
  const wantDeck = active && stage === "home" && hasDeck(row);
  useEffect(() => {
    if (!wantDeck) return;
    let dead = false;
    getFlashcardDeck(sourceId, tz).then((result) => {
      if (!dead) setDeck({ key: deckKey, result });
    });
    return () => {
      dead = true;
    };
  }, [wantDeck, deckKey, sourceId, tz]);
  const deckLoaded = deck !== null && deck.key === deckKey ? deck.result : null;

  // ---- the review ------------------------------------------------------------------------
  // Ratings are saved one at a time, in order, and callers queue behind each other: a
  // caller that arrives while a save is in flight waits for it instead of being told no.
  const flushChain = useRef<Promise<boolean>>(Promise.resolve(true));
  const flush = useCallback((): Promise<boolean> => {
    const run = async (): Promise<boolean> => {
      while (writes.current.length > 0) {
        const w = writes.current[0];
        const sid = sessionRef.current;
        if (!sid) return false;
        let ok = false;
        try {
          ok = (await rateFlashcard({ sessionId: sid, cardId: w.cardId, rating: w.rating, delay: w.delay })).ok;
        } catch {
          ok = false;
        }
        if (!ok) {
          setReviewError("save");
          return false;
        }
        writes.current.shift();
      }
      setReviewError((e) => (e === "save" ? null : e));
      return true;
    };
    flushChain.current = flushChain.current.then(run, run);
    return flushChain.current;
  }, []);
  const sessionRef = useRef<string | null>(null);

  async function startReview(early: boolean) {
    setStarting2(true);
    setReviewError(null);
    let res: Awaited<ReturnType<typeof startFlashcardReview>>;
    try {
      res = await startFlashcardReview(sourceId, tz, early);
    } catch {
      res = { ok: false, error: "request failed" };
    }
    setStarting2(false);
    if (!res.ok) {
      setReviewError("start");
      return;
    }
    if (res.cards.length === 0) {
      // Nothing to review after all (the counts moved): show the home as it is now.
      setDeckNonce((n) => n + 1);
      return;
    }
    sessionRef.current = res.sessionId;
    writes.current = [];
    setCardsById(Object.fromEntries(res.cards.map((c) => [c.id, c])));
    setHiddenExplanations([]);
    setQueue(session.start(res.cards.map((c) => c.id), Date.now()));
    setStage("review");
  }

  function rateCurrent(rating: session.Rating) {
    if (!queue || queue.current === null) return;
    const cardId = queue.current;
    writes.current.push({
      cardId,
      rating: rating.kind,
      delay: rating.kind === "bring_back" ? rating.delay : null,
    });
    const next = session.rate(queue, rating, Date.now());
    setQueue(next);
    void flush();
    if (session.phase(next) === "done") void finishReview();
  }

  // The clock moves while the last card waits for its minute, and the card comes back by itself.
  const waiting = !!queue && session.phase(queue) === "waiting";
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => setQueue((q) => (q ? session.tick(q, Date.now()) : q)), 1000);
    return () => clearInterval(id);
  }, [waiting]);

  // Nothing left, or the reader left: save what is unsaved, close the session, and count.
  // Started from the handler that ended the queue, never from an effect.
  const reviewOver = stage === "review" && !!queue && session.phase(queue) === "done";
  const finishReview = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    const saved = await flush();
    if (saved) {
      if (sessionRef.current) await finishFlashcardReview(sessionRef.current).catch(() => ({ ok: false }));
      const d = await getFlashcardDeck(sourceId, tz).catch(() => null);
      setDoneDeck(d && d.ok ? d.summary : null);
      setStage("done");
    }
    finishingRef.current = false;
    setFinishing(false);
  }, [flush, sourceId, tz]);

  async function openAllCards() {
    setAllFailed(false);
    setAllCards(null);
    setStage("all");
    const r = await listFlashcardDeck(sourceId).catch(() => null);
    if (r && r.ok) setAllCards(r.cards);
    else setAllFailed(true);
  }

  if (!active) return null;

  function renderReview() {
    if (!queue) return null;
    const ph = session.phase(queue);
    if (reviewOver || ph === "done") {
      return reviewError === "save" ? (
        <Notice title={REVIEW_COPY.saveFailed}>
          <div className="pt-2">
            <Button variant="secondary" onClick={() => void finishReview()} disabled={finishing}>
              {REVIEW_COPY.tryAgain}
            </Button>
          </div>
        </Notice>
      ) : null;
    }
    if (ph === "waiting") {
      const info = waitingInfo(queue, Date.now());
      return (
        <FlashcardWaiting
          owed={session.owed(queue)}
          count={info?.count ?? 1}
          secondsUntilNext={info?.secondsUntilNext ?? 0}
          onLeave={() => {
            setQueue(session.finish(queue));
            void finishReview();
          }}
        />
      );
    }
    const card = queue.current ? cardsById[queue.current] : null;
    if (!card) return null;
    return (
      <>
        {reviewError === "save" ? (
          <Notice title={REVIEW_COPY.saveFailed}>
            <div className="pt-2">
              <Button variant="secondary" onClick={() => void flush()}>
                {REVIEW_COPY.tryAgain}
              </Button>
            </div>
          </Notice>
        ) : null}
        <FlashcardReview
          key={`${card.id}:${queue.shown[card.id] ?? 0}`}
          owed={session.owed(queue)}
          card={card}
          revealed={queue.revealed}
          returning={session.isReturning(queue)}
          explanationShown={!hiddenExplanations.includes(card.id)}
          onReveal={() => setQueue(session.reveal(queue))}
          onToggleExplanation={() =>
            setHiddenExplanations((h) => (h.includes(card.id) ? h.filter((x) => x !== card.id) : [...h, card.id]))
          }
          onRate={rateCurrent}
          timed={media !== null}
        />
      </>
    );
  }

  const showNote = failureNote && (screen === "home" || screen === "form");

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
      {(screen === "generating" || screen === "stalled") && lost ? (
        <ConnectionLost reason={lost} thing="flashcards" plural back="library" onRetry={refresh} />
      ) : screen === "generating" || screen === "stalled" ? (
        <GeneratingPanel
          copy={flashcardsGeneratingCopy(media)}
          done={row.progressDone}
          total={row.progressTotal}
          stalled={screen === "stalled"}
          cancelling={cancelling}
          onCancel={cancel}
        />
      ) : screen === "failed" ? (
        <FailedPanel copy={flashcardsFailedCopy(media)} busy={starting} onRetry={retry} />
      ) : screen === "form" ? (
        <FlashcardSetup
          topics={topics}
          media={media}
          replaces={replaces}
          loadCapacity={(scope) => getFlashcardsCapacity(sourceId, scope)}
          onGenerate={begin}
        />
      ) : screen === "review" && queue ? (
        renderReview()
      ) : screen === "done" && queue ? (
        <FlashcardDone
          reviewed={session.sessionCounts(queue).reviewed}
          cameBack={session.sessionCounts(queue).cameBack}
          dueTomorrow={doneDeck?.dueTomorrow ?? 0}
          later={laterDue(doneDeck, today)}
          now={readerNow}
          tz={tz}
          inDeck={doneDeck?.inDeck ?? Object.keys(cardsById).length}
          cards={doneCards(queue, cardsById)}
          onDone={() => {
            setStage("home");
            setDeckNonce((n) => n + 1);
          }}
          onAllCards={openAllCards}
        />
      ) : screen === "all" ? (
        allCards ? (
          <FlashcardAllCards
            cards={allCards}
            now={readerNow}
            tz={tz}
            media={media}
            onBack={() => {
              setStage("home");
              setDeckNonce((n) => n + 1);
            }}
          />
        ) : allFailed ? (
          <Notice title={REVIEW_COPY.startFailed}>
            <div className="pt-2">
              <Button variant="secondary" onClick={openAllCards}>
                {REVIEW_COPY.tryAgain}
              </Button>
            </div>
          </Notice>
        ) : null
      ) : (
        <>
          {reviewError === "start" ? (
            <Notice title={REVIEW_COPY.startFailed}>
              <div className="pt-2">
                <Button variant="secondary" onClick={() => startReview(false)} disabled={starting2}>
                  {REVIEW_COPY.tryAgain}
                </Button>
              </div>
            </Notice>
          ) : null}
          {hasDeck(row) && deckLoaded && !deckLoaded.ok ? (
            <Notice title={REVIEW_COPY.deckFailed}>
              <div className="pt-2">
                <Button variant="secondary" onClick={() => setDeckNonce((n) => n + 1)}>
                  {REVIEW_COPY.tryAgain}
                </Button>
              </div>
            </Notice>
          ) : (
          <FlashcardDeckHome
            loading={hasDeck(row) && deckLoaded === null}
            summary={hasDeck(row) && deckLoaded && deckLoaded.ok ? deckLoaded.summary : null}
            hasSessions={deckLoaded && deckLoaded.ok ? deckLoaded.hasSessions : false}
            today={today}
            media={media}
            onStart={() => {
              const s = deckLoaded && deckLoaded.ok ? deckLoaded.summary : null;
              if (!s) setStage("form");
              else void startReview(s.dueToday === 0);
            }}
            onViewAll={openAllCards}
            onMakeNew={() => setStage("form")}
          />
          )}
        </>
      )}
    </div>
  );
}

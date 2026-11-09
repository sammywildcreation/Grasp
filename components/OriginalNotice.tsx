"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { createOriginalTicket } from "@/app/(app)/actions";
import { isPreparingListeningCopy, prepareListeningCopy, subscribeListeningCopies } from "@/lib/listening-copy";
import { ORIGINAL_COPY, isSameFile, noticeFor, playbackState, type OriginalState } from "@/lib/original-state";
import { AUDIO_ACCEPT } from "@/lib/upload";
import { useWatchedRow } from "@/lib/use-watched-row";

/**
 * Said above an audio source's player when its PLAYBACK file is not there to play (audio slice two; the file is the browser's listening
 * copy since 9 Nov 2026, see `lib/original-state.ts` for why the names say "original"). Honest about both halves: what does not work
 * (playback) and what still does (everything that reads the transcript). A source whose copy never arrived is not broken.
 *
 * Shown for 'uploading' (still on its way, in this tab or recently), 'left_behind' (the reader closed the tab) and 'failed'. For the
 * last two it offers the file again; choosing it makes the listening copy again from the file and refreshes the page so the player
 * appears. Renders nothing when the copy is there or there was never anything to wait for.
 */
export function OriginalNotice({
  sourceId,
  state: initialState,
  stateAt: initialAt,
  originalBytes,
}: {
  sourceId: string;
  state: OriginalState;
  stateAt: string | null;
  originalBytes: number | null;
}) {
  const router = useRouter();
  const [row, setRow] = useState({ state: initialState, at: initialAt });
  const [message, setMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const input = useRef<HTMLInputElement>(null);
  const activeHere = useSyncExternalStore(
    subscribeListeningCopies,
    () => isPreparingListeningCopy(sourceId),
    () => false,
  );

  // The page can be open while the copy finishes, here or in another tab: follow the row, and fetch the player when it is ready.
  useWatchedRow<{ original_state: OriginalState; original_state_at: string | null }>({
    table: "sources",
    select: "original_state, original_state_at",
    filter: `id=eq.${sourceId}`,
    enabled: row.state === "uploading",
    isTerminal: (r) => r.original_state !== "uploading",
    onRow: (r) => {
      setRow({ state: r.original_state, at: r.original_state_at });
      if (r.original_state === "ready") router.refresh();
    },
  });

  // "Left behind" is a matter of time, so the screen re-reads the clock now and then rather than freezing on the moment it loaded.
  useEffect(() => {
    if (row.state !== "uploading") return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [row.state]);

  const playback = playbackState({ state: row.state, stateAt: row.at, now, activeHere });
  const words = noticeFor(playback);
  if (!words) return null;

  async function chosen(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    if (!isSameFile(file, originalBytes)) {
      setMessage(ORIGINAL_COPY.notTheSameFile);
      return;
    }
    const ticket = await createOriginalTicket(sourceId);
    if (!ticket.ok) {
      setMessage(ORIGINAL_COPY.retryFailed);
      return;
    }
    setRow({ state: "uploading", at: new Date().toISOString() });
    const result = await prepareListeningCopy(sourceId, file, { path: ticket.path, token: ticket.token });
    if (result === "ready") router.refresh();
    else {
      setRow({ state: "failed", at: new Date().toISOString() });
      setMessage(ORIGINAL_COPY.retryFailed);
    }
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <Notice title={words.title}>{words.body}</Notice>
      {words.canAddAgain ? (
        <>
          <input ref={input} type="file" accept={AUDIO_ACCEPT} className="sr-only" onChange={(e) => void chosen(e.target.files?.[0])} />
          <Button variant="secondary" onClick={() => input.current?.click()}>
            {ORIGINAL_COPY.chooseAgain}
          </Button>
        </>
      ) : null}
      {message ? (
        <p role="alert" className="text-small text-state-error-text">
          {message}
        </p>
      ) : null}
    </div>
  );
}

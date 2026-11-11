"use client";

import Link from "next/link";
import { Button } from "./Button";
import { Notice } from "./Notice";
import type { FinishReason } from "./Recorder";
import { RECORD_AFTER, RECORD_COPY } from "@/lib/recording-copy";

/**
 * The three screens after Stop that Sam's frames draw (Record, 11 Nov 2026): Transcribing, Transcription didn't finish, and the one the frames do not
 * draw, "we couldn't save your recording".
 *
 * WHAT IS NOT BUILT, and why. The Transcribing frame draws a chapter-by-chapter list ("Transcribing…", "Queued") under the saved line. Grasp writes chapters AFTER
 * the whole transcript exists, so no chapter is ever "in progress" and a list that showed one would be a made-up status: it is left out. The frame's
 * "About 2 minutes for a 47-minute recording ... we will tell you when it is ready" is replaced by a line that is true (`RECORD_AFTER.transcribingLine`).
 *
 * "Recording saved ... it cannot be lost from here" (frame) is shown only after the server confirmed the object (`confirmRecordingSaved`); "Your recording is safe"
 * (frame) only for a failure after that. A failure BEFORE it says the recording is still in this tab, because "safe" would be untrue.
 */
export function RecordingScreens({
  state,
  title,
  clock,
  reason,
  error,
  playHref,
  onTryTranscribing,
  onTrySaving,
  onLeave,
}: {
  state: "transcribing" | "failed" | "not_saved";
  title: string;
  clock: string;
  reason: FinishReason;
  error: string | null;
  playHref: string | null;
  onTryTranscribing: () => void;
  onTrySaving: () => void;
  onLeave: () => void;
}) {
  // Why it ended, when it was not the reader pressing Stop, with the tail that is true on THIS screen (never "saved" before the server confirmed it).
  const noteFor = (tail: keyof typeof RECORD_COPY.endTail) => (reason === "stopped" ? null : `${RECORD_COPY.endNote[reason]} ${RECORD_COPY.endTail[tail]}`);

  if (state === "not_saved") {
    return (
      <div className="mx-auto flex w-full max-w-158 flex-col items-center gap-5 px-4 py-16 text-center" data-recording-screen="not_saved">
        <h1 className="text-cal-md font-display text-text-strong-950 sm:text-cal-2xl">{RECORD_AFTER.notSavedTitle}</h1>
        <p className="text-body-large text-text-sub-600">{RECORD_AFTER.notSavedLine}</p>
        {noteFor("here") ? <Notice title={noteFor("here") as string} /> : null}
        {error ? <p className="text-small text-state-error-text">{error}</p> : null}
        <div className="mt-2">
          <Button onClick={onTrySaving}>{RECORD_AFTER.retrySave}</Button>
        </div>
      </div>
    );
  }

  if (state === "failed") {
    return (
      <div className="mx-auto flex w-full max-w-158 flex-col items-center gap-5 px-4 py-16 text-center" data-recording-screen="failed">
        <h1 className="text-cal-md font-display text-text-strong-950 sm:text-cal-2xl">{RECORD_AFTER.failedTitle}</h1>
        <p className="text-body-large text-text-sub-600">{RECORD_AFTER.failedLine}</p>
        {noteFor("saved") ? <Notice title={noteFor("saved") as string} /> : null}
        <p className="rounded-14 bg-bg-weak-50 px-5 py-3.5 text-ui-label text-text-strong-950">{RECORD_AFTER.failedMeta(title, clock)}</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <Button onClick={onTryTranscribing}>{RECORD_AFTER.tryTranscribing}</Button>
          {playHref ? (
            <Link href={playHref} className="inline-flex h-11.5 items-center rounded-12 bg-bg-weak-50 px-5.5 text-ui-label text-text-strong-950 hover:bg-hover-weak">
              {RECORD_AFTER.play}
            </Link>
          ) : null}
        </div>
        <p className="max-w-120 text-small text-text-sub-600">{RECORD_AFTER.failedHelp}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-158 flex-col items-center gap-5 px-4 py-16 text-center" data-recording-screen="transcribing">
      <h1 className="text-cal-md font-display text-text-strong-950 sm:text-cal-2xl">{RECORD_AFTER.transcribingTitle}</h1>
      <p className="max-w-130 text-body-large text-text-sub-600">{RECORD_AFTER.transcribingLine}</p>
      {noteFor("transcribing") ? <Notice title={noteFor("transcribing") as string} /> : null}
      <p className="rounded-14 bg-bg-weak-50 px-5 py-3.5 text-ui-label text-text-strong-950">{RECORD_AFTER.savedLine(clock)}</p>
      <div className="mt-2">
        <Button variant="secondary" onClick={onLeave}>
          {RECORD_AFTER.leaveRunning}
        </Button>
      </div>
    </div>
  );
}

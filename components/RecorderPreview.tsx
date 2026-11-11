"use client";

import { useState } from "react";
import { Recorder, type FinishedRecording } from "./Recorder";
import { RecordingScreens } from "./RecordingScreens";
import { formatClock } from "@/lib/recording";

/**
 * The real recorder for the style guide only (Record, 11 Nov 2026): the real microphone check and the real `MediaRecorder`, with what Stop produces SHOWN
 * instead of uploaded, so the screen and the file it makes can be tried and measured with no server. `npm run check:recording-ui` drives it in Chrome with a fake
 * microphone playing real speech.
 */
export function RecorderPreview() {
  const [done, setDone] = useState<FinishedRecording | null>(null);
  if (done) {
    return (
      <div data-record-result="" className="flex flex-col items-center gap-3 py-10 text-center">
        <p className="text-ui-label text-text-strong-950">
          Stopped ({done.reason}): <span data-result-clock="">{formatClock(done.durationMs)}</span>, <span data-result-ms="">{done.durationMs}</span> ms,{" "}
          <span data-result-type="">{done.mimeType}</span>, <span data-result-bytes="">{done.blob.size}</span> bytes
        </p>
        <p className="text-small text-text-sub-600">
          Title <span data-result-title="">{done.title}</span>, subject <span data-result-subject="">{done.subject || "(none)"}</span>
        </p>
        <button type="button" className="rounded-12 bg-bg-weak-50 px-4 py-2 text-ui-label" onClick={() => setDone(null)}>
          Record again
        </button>
      </div>
    );
  }
  return (
    <div data-record-preview="">
      <Recorder onFinish={setDone} />
    </div>
  );
}

/** The three screens after Stop, static, with handlers that do nothing (a gallery that could save or transcribe anything is a gallery that can do harm). */
export function RecordingScreensPreview({ state }: { state: "transcribing" | "failed" | "not_saved" }) {
  return (
    <RecordingScreens
      state={state}
      title="Impact measurement — Week 3"
      clock="47:12"
      reason="stopped"
      error={state === "not_saved" ? "Could not sign upload." : null}
      playHref="/library"
      onTryTranscribing={() => {}}
      onTrySaving={() => {}}
      onLeave={() => {}}
    />
  );
}

"use client";

import { useEffect, useState } from "react";
import { Recorder, type FinishedRecording } from "./Recorder";
import { RecordingScreens } from "./RecordingScreens";
import { formatClock } from "@/lib/recording";
import { RECORD_COPY } from "@/lib/recording-copy";
import { useLeaveGuard } from "@/lib/use-leave-guard";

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

/**
 * THE HAND-OFF AT STOP, as the upload screen does it (Record, 11 Nov 2026). The recorder is a child that is REPLACED by a saving screen the moment it finishes, and the
 * parent holds its own leave guard from Stop until the save is confirmed (here, 2.5 s of pretend saving). That structure is what once made Grasp's own history move at
 * Stop fire the guard and ask "Your recording is not saved yet" of a reader who only pressed Stop. `npm run check:recording-ui` drives it: Stop must ask NOTHING, and
 * the reader's own Back during the save must still be asked. No upload happens.
 */
export function RecordingHandoffPreview() {
  const [done, setDone] = useState<FinishedRecording | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [phase, setPhase] = useState<"idle" | "saving" | "saved">("idle");
  useLeaveGuard(unsaved, RECORD_COPY.leaveSaving);
  useEffect(() => {
    if (phase !== "saving") return;
    const t = setTimeout(() => {
      setUnsaved(false);
      setPhase("saved");
    }, 2500);
    return () => clearTimeout(t);
  }, [phase]);
  if (done) {
    return (
      <div data-handoff-phase={phase} className="flex flex-col items-center gap-2 py-10 text-center">
        <p className="text-ui-label text-text-strong-950">{phase === "saving" ? "Saving your recording…" : "Saved."}</p>
        <p className="text-small text-text-sub-600">{formatClock(done.durationMs)}</p>
      </div>
    );
  }
  return (
    <div data-handoff-preview="">
      <Recorder
        onFinish={(rec) => {
          setDone(rec);
          setUnsaved(true);
          setPhase("saving");
        }}
      />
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

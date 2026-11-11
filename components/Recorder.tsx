"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "./Button";
import { createLevelTracker, levelToUnit, rmsDb, type LevelTracker } from "@/lib/recording-level";
import {
  defaultRecordingTitle,
  formatClock,
  pickRecorderMime,
  RECORDER_AUDIO_CONSTRAINTS,
  RECORDING_BITRATE,
  RECORDING_MAX_MS,
  RECORDING_WARN_BEFORE_MS,
} from "@/lib/recording";
import { RECORD_COPY } from "@/lib/recording-copy";
import { useLeaveGuard } from "@/lib/use-leave-guard";

/**
 * Making a recording (Record, part one, 11 Nov 2026). From Sam's frames `Record - before you start / in progress / barely hearing you`.
 *
 * WHAT HAPPENS WHERE. Nothing here talks to a server: this component asks for the microphone, shows what it hears, and records into MEMORY with the
 * browser's own `MediaRecorder`. NOTHING IS SENT UNTIL STOP, which is what the screen's reassurance line says and what makes it true (a test fails if this
 * file ever imports the server or calls `fetch`). On Stop it hands `onFinish` the finished blob; the screen that owns the upload does the rest.
 *
 * - The mic check starts as soon as the screen is shown (the frame draws live bars before the button is pressed): it asks for the microphone, and says
 *   so honestly if it is refused, missing or in use. The same stream is the one recorded, so nothing is asked twice.
 * - The level rule (`lib/recording-level.ts`) decides "we can hear you" and "barely picking anything up". Recording CONTINUES either way: it warns, it never stops.
 * - A paused recording is not in the file (the recorder pauses without a gap), so the length shown is the length recorded.
 * - Two hours is the cap: a line says so at the end, and at two hours it stops by itself and KEEPS what it has.
 * - Leaving mid-recording is asked about first (`useLeaveGuard`), and the screen is kept awake where the browser allows (a locked phone ends a recording).
 */

export type FinishReason = "stopped" | "limit" | "mic_lost" | "mic_blocked";
export type FinishedRecording = { blob: Blob; durationMs: number; mimeType: string; subject: string; title: string; startedAt: Date; reason: FinishReason };

type Phase = "asking" | "ready" | "denied" | "no_mic" | "busy" | "unsupported" | "recording" | "paused" | "finishing";

const BARS = 48;
const BAR_MIN = 6;
const BAR_MAX = 30;

function micFailure(e: unknown): Phase {
  const name = (e as { name?: string } | null)?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  return "no_mic";
}

/** Why a recorder stopped by itself: the microphone's permission was taken away (blocked), or the device went away (unplugged, switched off). Best effort: a browser that cannot say is "disconnected". */
async function micEndedReason(): Promise<FinishReason> {
  try {
    const status = await navigator.permissions.query({ name: "microphone" as PermissionName });
    return status.state === "denied" ? "mic_blocked" : "mic_lost";
  } catch {
    return "mic_lost";
  }
}

export function Recorder({
  onFinish,
  browserCanRecord = true,
  autoStartCheck = true,
}: {
  onFinish: (rec: FinishedRecording) => void;
  /** False when the browser cannot make the listening copy a recording needs (no WebCodecs): said before anything is asked of the microphone. */
  browserCanRecord?: boolean;
  /** Ask for the microphone on arrival (the frame draws live bars before Start). Off only for the style guide's static states. */
  autoStartCheck?: boolean;
}) {
  const [phaseState, setPhaseState] = useState<Phase>("asking");
  // A browser that cannot make the listening copy a recording needs is "unsupported" whatever else is true, and is never asked for the microphone.
  const phase: Phase = browserCanRecord ? phaseState : "unsupported";
  const [subject, setSubject] = useState("");
  const subjectId = useId();
  const [heard, setHeard] = useState(false);
  const [low, setLow] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const stream = useRef<MediaStream | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const tracker = useRef<LevelTracker>(createLevelTracker());
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const history = useRef<number[]>(new Array(BARS).fill(0));
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef<Date | null>(null);
  const segStart = useRef<number | null>(null);
  const accumulated = useRef(0);
  const finishReason = useRef<FinishReason>("stopped");
  // True once WE asked the recorder to stop (Stop, the two-hour cap). A stop nobody asked for is the microphone going away under it.
  const stopRequested = useRef(false);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);
  const phaseRef = useRef<Phase>("asking");
  // Every change of phase goes through here: the ref (read by the timers and the recorder's callbacks, which outlive a render) and the state (what is drawn).
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const recordedMs = useCallback(() => accumulated.current + (segStart.current !== null ? performance.now() - segStart.current : 0), []);

  /* ---- the microphone and the level, shared by the mic check and the recording ---- */
  const release = useCallback(() => {
    stream.current?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    stream.current = null;
    void audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    analyser.current = null;
  }, []);

  const acquire = useCallback(async () => {
    release();
    tracker.current.reset();
    setHeard(false);
    setLow(false);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setPhase("unsupported");
      return;
    }
    setPhase("asking");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: RECORDER_AUDIO_CONSTRAINTS });
      stream.current = s;
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const node = ctx.createAnalyser();
      node.fftSize = 2048;
      ctx.createMediaStreamSource(s).connect(node);
      audioCtx.current = ctx;
      analyser.current = node;
      setPhase("ready");
    } catch (e) {
      setPhase(micFailure(e));
    }
  }, [release, setPhase]);

  useEffect(() => {
    if (!browserCanRecord) return;
    // Started from a timer, not in the effect body: it changes state, and a change made while the screen is still appearing re-renders it for nothing.
    const t = autoStartCheck ? setTimeout(() => void acquire(), 0) : null;
    return () => {
      if (t) clearTimeout(t);
      release();
    };
  }, [acquire, release, browserCanRecord, autoStartCheck]);

  // The level loop. An interval and not requestAnimationFrame: a hidden tab stops animation frames, and a recording must keep listening in one.
  useEffect(() => {
    if (phase !== "ready" && phase !== "recording" && phase !== "paused") return;
    const samples = new Float32Array(2048);
    const t0 = performance.now();
    const id = setInterval(() => {
      const node = analyser.current;
      if (!node) return;
      node.getFloatTimeDomainData(samples);
      const db = rmsDb(samples);
      // The tracker's clock counts only RECORDED time (a pause does not advance it); before recording it is the mic check's own time.
      const clock = phaseRef.current === "ready" ? performance.now() - t0 : recordedMs();
      if (phaseRef.current !== "paused") tracker.current.push(clock, db);
      const unit = phaseRef.current === "paused" ? 0 : levelToUnit(db);
      history.current.push(unit);
      history.current.shift();
      for (let i = 0; i < BARS; i++) {
        const el = bars.current[i];
        if (el) el.style.height = `${BAR_MIN + history.current[i] * (BAR_MAX - BAR_MIN)}px`;
      }
      setHeard((h) => (h === tracker.current.heard(clock) ? h : !h));
      setLow((l) => {
        const now = phaseRef.current === "recording" ? tracker.current.low(clock) : false;
        return l === now ? l : now;
      });
      if (phaseRef.current === "recording" || phaseRef.current === "paused") {
        setElapsed(Math.floor(recordedMs()));
      }
    }, 80);
    return () => clearInterval(id);
  }, [phase, recordedMs]);

  /* ---- recording ---- */
  const keepAwake = useCallback(async () => {
    try {
      const wl = (navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      wakeLock.current = (await wl?.request("screen")) ?? null;
    } catch {
      wakeLock.current = null; // not every browser, and not on every battery state: a nicety, never a requirement
    }
  }, []);

  const finish = useCallback(
    (reason: FinishReason) => {
      const mr = recorder.current;
      if (!mr) return;
      finishReason.current = reason;
      stopRequested.current = true;
      accumulated.current = recordedMs();
      segStart.current = null;
      setPhase("finishing");
      if (mr.state !== "inactive") mr.stop();
    },
    [recordedMs, setPhase],
  );

  const begin = useCallback(async () => {
    const s = stream.current;
    if (!s || phaseRef.current !== "ready") return;
    chunks.current = [];
    stopRequested.current = false;
    accumulated.current = 0;
    segStart.current = performance.now();
    startedAt.current = new Date();
    tracker.current.reset();
    history.current = new Array(BARS).fill(0);
    setNotice(null);
    setElapsed(0);
    void audioCtx.current?.resume();
    const mime = pickRecorderMime((t) => MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: RECORDING_BITRATE });
    recorder.current = mr;
    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.current.push(e.data);
    };
    mr.onerror = () => finish("mic_lost");
    mr.onstop = () => {
      // A STOP NOBODY ASKED FOR is the microphone going away under the recorder (unplugged, or its permission taken away: the browser ends the track and
      // the recorder stops itself within a moment, found by ending a track in Chrome). It used to be reported as an ordinary Stop, so the recording "just
      // stopped" and the reader was told nothing. Now it keeps everything recorded and is named.
      const unrequested = !stopRequested.current;
      if (unrequested) {
        accumulated.current = recordedMs();
        segStart.current = null;
        setPhase("finishing");
      }
      const type = mr.mimeType || mime || "audio/webm";
      const blob = new Blob(chunks.current, { type });
      const durationMs = Math.round(accumulated.current);
      void wakeLock.current?.release().catch(() => {});
      wakeLock.current = null;
      release();
      recorder.current = null;
      if (blob.size === 0 || durationMs < 1000) {
        // Nothing worth keeping: say so and go back to the mic check rather than hand the upload an empty file.
        setNotice(RECORD_COPY.tooShort);
        void acquire();
        return;
      }
      const handOn = (reason: FinishReason) =>
        onFinish({ blob, durationMs, mimeType: type, subject, title: defaultRecordingTitle(subject, startedAt.current ?? new Date()), startedAt: startedAt.current ?? new Date(), reason });
      if (!unrequested) return handOn(finishReason.current);
      void micEndedReason().then(handOn);
    };
    // The microphone going away (unplugged, revoked) ends the recording but KEEPS what was recorded: the recorder's own stop gives us the blob.
    s.getAudioTracks().forEach((t) => {
      t.onended = () => {
        if (phaseRef.current === "recording" || phaseRef.current === "paused") finish("mic_lost");
      };
    });
    mr.start(1000);
    setPhase("recording");
    void keepAwake();
  }, [acquire, finish, keepAwake, onFinish, recordedMs, release, setPhase, subject]);

  const togglePause = useCallback(() => {
    const mr = recorder.current;
    if (!mr) return;
    if (phaseRef.current === "recording" && mr.state === "recording") {
      accumulated.current = recordedMs();
      segStart.current = null;
      mr.pause();
      setPhase("paused");
    } else if (phaseRef.current === "paused" && mr.state === "paused") {
      segStart.current = performance.now();
      mr.resume();
      setPhase("recording");
    }
  }, [recordedMs, setPhase]);

  // The two-hour cap: it stops by itself and keeps what it has.
  useEffect(() => {
    if ((phase === "recording" || phase === "paused") && elapsed >= RECORDING_MAX_MS) finish("limit");
  }, [elapsed, phase, finish]);

  // A screen the reader locked or left comes back with its wake lock gone: ask again while recording.
  useEffect(() => {
    if (phase !== "recording") return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void keepAwake();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [phase, keepAwake]);

  const live = phase === "recording" || phase === "paused";
  useLeaveGuard(live || phase === "finishing", RECORD_COPY.leave);

  /* ---- the screens ---- */
  const meter = (
    <div className="flex h-8 w-full min-w-0 items-center gap-0.5 overflow-hidden" aria-hidden>
      {Array.from({ length: BARS }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          className="max-w-1 min-w-0.5 flex-1 rounded-2 bg-fill-primary"
          style={{ height: BAR_MIN }}
        />
      ))}
    </div>
  );

  if (live || phase === "finishing") {
    const nearLimit = elapsed >= RECORDING_MAX_MS - RECORDING_WARN_BEFORE_MS;
    return (
      <div className="mx-auto flex w-full max-w-158 flex-col items-center gap-5 px-4 py-6 sm:py-14" data-recorder-phase={phase}>
        <span className="flex items-center gap-2 rounded-full bg-bg-weak-50 py-1.5 pr-3.5 pl-3">
          <span aria-hidden className="size-2 rounded-full bg-state-error-base" />
          <span className="text-micro-label uppercase text-text-strong-950">{RECORD_COPY.tag}</span>
        </span>
        <p className="text-onest-semibold-5xl tabular-nums text-text-strong-950" role="timer" aria-label="Recorded so far">
          {formatClock(elapsed)}
        </p>
        {subject.trim() ? <p className="-mt-2 max-w-full truncate text-body-large text-text-sub-600">{subject.trim()}</p> : null}

        <div className="mt-2 flex w-full max-w-140 flex-col gap-3">
          <div className="rounded-14 bg-bg-weak-50 px-5 py-4">{meter}</div>
          <p className="flex items-center justify-center gap-2 text-ui-label text-text-sub-600" role="status">
            <span aria-hidden className={`size-2 rounded-full ${phase === "paused" ? "bg-text-soft-400" : low ? "bg-fill-primary" : "bg-state-success-base"}`} />
            {phase === "paused" ? RECORD_COPY.paused : low ? <span className="text-orange-600">{RECORD_COPY.lowStatus}</span> : RECORD_COPY.clear}
          </p>
        </div>

        {low && phase === "recording" ? (
          <div className="w-full max-w-140 rounded-12 border border-fill-primary bg-bg-weak-50 px-4.5 py-4" role="alert">
            <p className="text-ui-label text-text-strong-950">{RECORD_COPY.lowTitle}</p>
            <p className="mt-1 text-small text-text-sub-600">{RECORD_COPY.lowBody}</p>
          </div>
        ) : null}

        <div className="mt-1 flex items-center gap-3">
          <Button variant="secondary" className="h-11.5 px-5.5" onClick={togglePause} disabled={phase === "finishing"}>
            {phase === "paused" ? RECORD_COPY.resume : RECORD_COPY.pause}
          </Button>
          <button
            type="button"
            onClick={() => finish("stopped")}
            disabled={phase === "finishing"}
            className="h-11.5 rounded-12 bg-fill-primary px-5.5 text-ui-label text-text-on-primary hover:bg-hover-primary disabled:cursor-not-allowed disabled:bg-bg-weak-50 disabled:text-text-soft-400"
          >
            {RECORD_COPY.stop}
          </button>
        </div>
        {nearLimit ? <p className="text-small text-text-sub-600">{RECORD_COPY.limitSoon}</p> : null}
        <p className="text-small text-text-sub-600">{RECORD_COPY.reassurance}</p>
      </div>
    );
  }

  const blocked = phase === "denied" || phase === "no_mic" || phase === "busy" || phase === "unsupported";
  const why =
    phase === "denied"
      ? [RECORD_COPY.deniedTitle, RECORD_COPY.deniedBody]
      : phase === "no_mic"
        ? [RECORD_COPY.noMicTitle, RECORD_COPY.noMicBody]
        : phase === "busy"
          ? [RECORD_COPY.busyTitle, RECORD_COPY.busyBody]
          : [RECORD_COPY.unsupportedTitle, RECORD_COPY.unsupportedBody];

  return (
    <div className="mx-auto flex w-full max-w-158 flex-col items-center gap-6 px-4 py-6 sm:py-14" data-recorder-phase={phase}>
      <h1 className="text-cal-md font-display text-text-strong-950 sm:text-cal-2xl">{RECORD_COPY.title}</h1>
      <p className="-mt-2 text-center text-body-large text-text-sub-600">{RECORD_COPY.intro}</p>

      <div className="mt-2 flex w-full max-w-128 flex-col gap-7">
        <div className="flex flex-col gap-2">
          <label htmlFor={subjectId} className="flex items-baseline justify-between text-micro-label uppercase text-text-sub-600">
            {RECORD_COPY.subjectLabel}
            <span className="normal-case text-text-soft-400">{RECORD_COPY.subjectOptional}</span>
          </label>
          <input
            id={subjectId}
            type="text"
            value={subject}
            maxLength={200}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={RECORD_COPY.subjectPlaceholder}
            autoComplete="off"
            className="h-12 w-full rounded-12 border-2 border-transparent bg-bg-weak-50 px-3.5 text-small text-text-strong-950 outline-none placeholder:text-text-soft-400 hover:bg-bg-soft-200 focus:border-orange-500"
          />
          <p className="text-small text-text-sub-600">{RECORD_COPY.subjectHelp}</p>
        </div>

        <div className="flex flex-col gap-2.5">
          <p className="text-micro-label uppercase text-text-sub-600">{RECORD_COPY.micLabel}</p>
          {blocked ? (
            <div className="flex flex-col items-start gap-3 rounded-12 border border-fill-primary bg-bg-weak-50 px-4.5 py-4" role="alert">
              <p className="text-ui-label text-text-strong-950">{why[0]}</p>
              <p className="-mt-2 text-small text-text-sub-600">{why[1]}</p>
              {phase !== "unsupported" ? (
                <Button variant="ghost" onClick={() => void acquire()}>
                  {RECORD_COPY.tryAgain}
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="flex h-14.5 items-center gap-3.5 rounded-12 bg-bg-weak-50 px-4">{meter}</div>
              <p className="flex items-center gap-2 text-ui-label text-text-strong-950" role="status">
                <span aria-hidden className={`size-2 rounded-full ${phase === "asking" ? "bg-text-soft-400" : heard ? "bg-state-success-base" : "bg-text-soft-400"}`} />
                {phase === "asking" ? RECORD_COPY.micAsking : heard ? RECORD_COPY.micHeard : RECORD_COPY.micNotHeard}
              </p>
              <p className="text-small text-text-sub-600">{RECORD_COPY.micHelp}</p>
            </>
          )}
        </div>
      </div>

      {notice ? (
        <p role="status" className="text-small text-text-sub-600">
          {notice}
        </p>
      ) : null}
      <Button className="mt-1 h-12 min-w-58.5 px-6 text-body" disabled={phase !== "ready"} onClick={() => void begin()}>
        {RECORD_COPY.start}
      </Button>
    </div>
  );
}

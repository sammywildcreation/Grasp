"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Notice } from "./Notice";
import { InlineError } from "./InlineError";
import { UploadFailed } from "./UploadFailed";
import { ConnectionLost } from "./ConnectionLost";
import { lostFromError, mostSpecific, type LostReason } from "@/lib/lost";
import { signInAgainHref } from "@/lib/auth/session-ended";
import { createOrphanQueue } from "@/lib/orphan-rows";
import { abandon, browserDeps, transfer, type Transfer, type TransferOutcome } from "@/lib/upload-transfer";
import { percentRead } from "@/lib/extract-progress";
import { countPdfPages } from "@/lib/pdf-page-count";
import { overPageLimit, tooManyPagesMessage } from "@/lib/pdf-page-limit";
import { jobFailure, ticketVerdict, tooLargeMessage, type Failure } from "@/lib/upload-failure";
import { ProcessingState } from "./ProcessingState";
import { uploadWithProgress } from "@/lib/upload-progress-client";
import { SAMPLE_COPY, fetchSampleFile } from "@/lib/sample";
import { useWatchedRow } from "@/lib/use-watched-row";
import { confirmRecordingSaved, createAudioUpload, createRecordingUpload, createTextUpload, createUpload, deleteSource, finishThumbnailUpload, refreshRecent, startExtraction, startTextIngest, startTranscription } from "@/app/(app)/actions";
import { refreshThenGo } from "@/lib/refresh-then-go";
import { canOpenAudioHere, squeezeAudio, squeezeErrorMessage, SQUEEZE, SQUEEZE_COPY } from "@/lib/squeeze";
import { prepareListeningCopy } from "@/lib/listening-copy";
import { rememberLocalFile } from "@/lib/local-media";
import { Recorder, type FinishedRecording } from "./Recorder";
import { RecordingScreens } from "./RecordingScreens";
import { planTranscription, formatClock } from "@/lib/recording";
import { RECORD_COPY } from "@/lib/recording-copy";
import { useLeaveGuard } from "@/lib/use-leave-guard";
import { fallbackTitle, PASTE_COPY, pasteState } from "@/lib/text-paste";
import { PasteText } from "./PasteText";
import { UploadPaneHeader, UploadTabs, type SourceTab } from "./UploadTabs";
import { LinkBox } from "./LinkBox";
import { LINK_COPY } from "@/lib/link-box";
import { extractThumbnail } from "@/lib/video-thumbnail";
import { nextUploadStatus, readyDestination, workingCopy, type UploadStatus } from "@/lib/upload-status";
import { AUDIO_ACCEPT, DOCUMENT_ACCEPT, DOCUMENT_FORMATS, DOCUMENT_UNSUPPORTED, VIDEO_ACCEPT, classifyForPill, classifyUpload, documentHasParts, isTimedUpload, maxBytesForUpload, PILL_COPY, type MediaPill, type UploadClass } from "@/lib/upload";
import {
  formatResumeTime,
  TRANSCRIPTION_PAUSED_TITLE,
  transcriptionPausedBody,
} from "@/lib/transcription-copy";

type Status = UploadStatus;

/**
 * Rows whose file never arrived are deleted (22 Nov 2026, Sam), and a delete that cannot be made (the connection is what failed) is kept and tried
 * again, for the life of the tab: see `lib/orphan-rows.ts`. One queue for the whole tab, so leaving this screen does not drop it.
 */
let orphans: ReturnType<typeof createOrphanQueue> | null = null;
function orphanQueue() {
  return (orphans ??= createOrphanQueue({
    remove: async (id) => {
      try {
        const r = await deleteSource(id);
        if (r.ok) return "done";
        // Already gone, or the session is dead: asking again cannot change either.
        return r.error === "That source is not yours to delete." || r.error === "Not signed in." ? "done" : "retry";
      } catch {
        return "retry";
      }
    },
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (h) => window.clearTimeout(h as number),
    onOnline: (fn) => {
      window.addEventListener("online", fn);
      return () => window.removeEventListener("online", fn);
    },
  }));
}

type AudioTicket = Extract<Awaited<ReturnType<typeof createAudioUpload>>, { ok: true }>;
type DocTicket = { sourceId: string; path: string; token: string };
type SqueezedCopy = { blob: Blob; durationMs: number };
type Picture = Awaited<ReturnType<typeof extractThumbnail>>;

/**
 * What the screen holds so that Try again retries the UPLOAD ITSELF and not the picker (Sam, 22 Nov 2026). A `File` is a reference to the file on disk, not
 * a copy, so holding it costs nothing; the squeezed copy of an audio or video file is held as a Blob (about 20MB for two hours, which the squeeze had already
 * built in memory), so a retry never squeezes again. The ticket is held too: its token is good for two hours, so a retry reuses the same row and the same
 * token. Nothing is held across a reload; the picker comes back then. The rules for each way a transfer can fail live in `lib/upload-transfer.ts`.
 */
type Held =
  | ({
      type: "doc";
      blob: Blob;
      name: string;
      limit: number;
      makeTicket: () => Promise<{ ok: true; sourceId: string; path: string; token: string } | { ok: false; error: string }>;
      options?: { upsert: boolean; contentType: string };
    } & Transfer<DocTicket>)
  | ({
      type: "audio";
      file: File;
      classified: "audio" | "video";
      squeezed: SqueezedCopy | null;
      picture: Picture | null | undefined; // undefined: not looked for yet; null: none could be taken
    } & Transfer<AudioTicket>);

const transferDeps = () => browserDeps((id) => void orphanQueue().add(id));
function dropRow(h: Held) {
  abandon(h as Transfer<{ sourceId: string }>, transferDeps());
}

/**
 * Document upload, from "Document upload — file" (5590:13604).
 *
 * The file goes straight to Storage with a signed token. It never passes
 * through a route handler: serverless bodies cap around 4.5MB and the screen
 * offers 50MB.
 *
 * Once uploaded, extraction is a background job and this stops driving the
 * flow — status comes back over Realtime, which is also what makes the
 * chapter-by-chapter reveal possible later instead of a spinner.
 *
 * Below 640px it is "Source — Mobile · 5 · New source" (5742:3912): a dashed
 * picker on a weak ground with the cloud icon above it, and the heading reads
 * **"Choose a document"** rather than "Drag and drop your document". There is
 * no drag and drop on a phone, so promising it would be a lie — and the drop
 * handlers stay because they cost nothing and never fire on touch.
 */
export function DocumentUpload({ initialTab = "document", onTabChange, sample = false }: { initialTab?: SourceTab; onTabChange?: (tab: SourceTab) => void; sample?: boolean } = {}) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  // Why the upload did not finish, sorted into one cause (`lib/upload-failure.ts`); the raw error never reaches the screen. And the red line under the picker.
  const [failure, setFailure] = useState<Failure | null>(null);
  const [extractPercent, setExtractPercent] = useState<number | null>(null);
  const [tooLarge, setTooLarge] = useState<string | null>(null);
  const held = useRef<Held | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // How far the bytes have got to storage, 0 to 100 (capped at 99 until the request has really finished: `lib/upload-progress.ts`). Real progress, never a guess.
  const [uploadPercent, setUploadPercent] = useState(0);
  // How far the browser has got squeezing an audio file, 0 to 100, from real progress (never a guess).
  const [squeezePercent, setSqueezePercent] = useState(0);
  // Which picker is showing, and what the file in flight turned out to be. The server decides the kind from the file;
  // the tab only decides what the picker offers.
  const [tab, setTab] = useState<SourceTab>(initialTab);
  // Whether this browser can open audio at all, asked the moment the audio tab is chosen and BEFORE any file is: nobody should choose
  // a file and only then be refused. "unknown" until the answer (a few milliseconds) and the picker is live meanwhile; the squeezer
  // refuses again at the point of use, so a click in that moment is still told the truth.
  const [audioHere, setAudioHere] = useState<"unknown" | "yes" | "no">("unknown");
  const [kind, setKind] = useState<UploadClass["kind"] | "recording" | "text">("document");
  // The Document tab's two pills (Upload file / Paste text) and what has been pasted so far. Pasted text is a document to the reader; only its places are called parts.
  const [docMode, setDocMode] = useState<"file" | "paste">("file");
  const [pasted, setPasted] = useState("");
  // A recording made in the Record tab (11 Nov 2026), from Stop until it is on the server. `unsaved` is true while the only copy is in THIS tab, which is
  // when leaving would lose it (`useLeaveGuard` below); `saved` is true only once the server confirms the object is there at the size sent.
  const [recorded, setRecorded] = useState<{ title: string; durationMs: number; reason: FinishedRecording["reason"] } | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [saved, setSaved] = useState(false);
  const pendingRecording = useRef<FinishedRecording | null>(null);
  // Which pill is pressed inside the audio-and-video tab (10 Nov 2026): Upload Video, as the frame draws it active, or Upload Audio. Each takes only its own kind.
  const [pill, setPill] = useState<MediaPill>("video");
  // Set while the transcript row says paused: the real time the provider said to come back after.
  const [pausedUntil, setPausedUntil] = useState<string | null>(null);
  // Whether the row being waited on can no longer be read (connection or session gone). The working screen says so instead of waiting for ever.
  const [lostSource, setLostSource] = useState<LostReason | null>(null);
  const [lostTranscript, setLostTranscript] = useState<LostReason | null>(null);
  // Two watchers can disagree about why; the more specific reason is the one said (a dead session outranks a missing row outranks a failed read).
  const lost = mostSpecific(lostSource, lostTranscript);
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  /** Show a failure. The raw error (if any) goes to the console and never to the screen. */
  const failWith = useCallback((f: Failure, raw?: unknown) => {
    if (raw !== undefined) console.error("[upload]", raw);
    if (held.current) held.current.failed = true;
    setFailure(f);
    setError(f.cause === "known" ? (f.sentence ?? null) : null);
    setStatus("failed");
  }, []);

  // Leaving the screen while a failed upload still holds a row whose file never arrived: the row is deleted (and retried until it is). Only a FAILED upload:
  // one still in flight might yet arrive.
  useEffect(
    () => () => {
      // The value at the moment the screen goes, not at the moment this effect ran: deliberately read here.
      const h = held.current;
      if (h && h.failed && !h.fileUp) dropRow(h);
    },
    [],
  );

  useEffect(() => {
    if (tab === "document") return;
    let current = true;
    void canOpenAudioHere().then((yes) => {
      if (current) setAudioHere(yes ? "yes" : "no");
    });
    return () => {
      current = false;
    };
  }, [tab]);

  // Subscribe before the job starts, catch up after joining, and poll
  // underneath. See lib/use-watched-row — the previous version triggered
  // extraction before the channel existed, so a fast job finished before
  // anyone was listening and the screen waited forever for an event that had
  // already been emitted.
  const leaving = useRef<string | null>(null);
  const { refresh: refreshSource } = useWatchedRow<{ status: Status; error_message: string | null; error_code: string | null; extract_cursor: number | null; page_count: number | null }>({
    table: "sources",
    select: "status, error_message, error_code, extract_cursor, page_count",
    filter: `id=eq.${sourceId ?? ""}`,
    enabled: Boolean(sourceId),
    isTerminal: (row) => row.status === "ready" || row.status === "failed",
    onRow: (row) => {
      setStatus((current) => nextUploadStatus(current, row.status));
      // A long PDF is read in batches and the row says how far (pages read over total): the bar becomes a real number. Null until the first batch has the total.
      setExtractPercent(row.status === "processing" ? percentRead(row.extract_cursor, row.page_count) : null);
      if (row.status === "failed") {
        // Our own sentences are shown as they are; anything else (a parser's or a database's text) is "something went wrong on our side".
        const f = jobFailure(row.error_code, row.error_message);
        if (f.cause === "other") console.error("[upload] job failed:", row.error_code, row.error_message);
        setFailure(f);
        setError(f.cause === "known" ? (f.sentence ?? null) : null);
        if (held.current) held.current.failed = true;
      }
      if (row.status === "ready" && sourceId && leaving.current !== sourceId) {
        // An event and a poll can both deliver the same ready row: the refresh and the navigation happen once PER SOURCE (a second upload on this screen has its own).
        leaving.current = sourceId;
        // The sidebar's Recent list first (the job may have named the source), then the source: see `lib/refresh-then-go.ts`.
        void refreshThenGo({
          refresh: refreshRecent,
          go: () => router.push(readyDestination(sourceId)),
          wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        });
      }
    },
    start: async () => {
      if (!sourceId) return;
      const started =
        kind === "text" ? await startTextIngest(sourceId) : kind !== "document" ? await startTranscription(sourceId) : await startExtraction(sourceId);
      if (!started.ok) failWith({ cause: "not_started" }, started.error);
    },
    // `start` itself rejecting means the request never reached the server, so the job is NOT running. It used to be an unhandled
    // rejection: the source stayed pending and the screen showed the working message for ever. It fails the way every other upload
    // failure here does, with the error's own text.
    onStartError: (e) => failWith({ cause: "not_started" }, e),
    onError: (error) => setLostSource(lostFromError(error)),
    onRecover: () => setLostSource(null),
  });

  // A transcription that is paused is the transcript row's state, not the source's (Sam, 28 Oct 2026): the source stays
  // `processing`, so this second watcher is the only way the screen learns of it.
  const { refresh: refreshTranscript } = useWatchedRow<{ status: string; paused_until: string | null }>({
    table: "transcripts",
    select: "status, paused_until",
    filter: `source_id=eq.${sourceId ?? ""}`,
    enabled: Boolean(sourceId) && kind !== "document" && kind !== "text",
    isTerminal: (row) => row.status === "ready" || row.status === "failed" || row.status === "paused",
    onRow: (row) => {
      setPausedUntil(row.status === "paused" ? row.paused_until : null);
    },
    onError: (error) => setLostTranscript(lostFromError(error)),
    onRecover: () => setLostTranscript(null),
  });

  // Restarting a paused transcription is the same call that started it; the function decides whether there is anything to do.
  const resume = useCallback(async () => {
    if (!sourceId) return;
    setError(null);
    setPausedUntil(null);
    setStatus("processing");
    const started = await startTranscription(sourceId);
    if (!started.ok) {
      failWith({ cause: "not_started" }, started.error);
      return;
    }
    refreshTranscript();
    refreshSource();
  }, [sourceId, failWith, refreshTranscript, refreshSource]);

  /**
   * Try again once the file is up (the job did not start, or it ran and failed): start the job again on the same row. Nothing is uploaded again.
   * The watcher starts a job only once per row, so this calls the start itself, then asks both watchers to look again.
   */
  const restartJob = useCallback(async () => {
    if (!sourceId) return;
    setFailure(null);
    setError(null);
    setPausedUntil(null);
    setStatus("processing");
    if (held.current) held.current.failed = false;
    try {
      const started =
        kind === "text" ? await startTextIngest(sourceId) : kind !== "document" ? await startTranscription(sourceId) : await startExtraction(sourceId);
      if (!started.ok) {
        failWith({ cause: "not_started" }, started.error);
        return;
      }
    } catch (e) {
      failWith({ cause: "not_started" }, e);
      return;
    }
    refreshTranscript();
    refreshSource();
  }, [sourceId, kind, failWith, refreshTranscript, refreshSource]);

  /** What a transfer came to, onto the screen. Returns true when the file is up. The raw error (if any) goes to the console and never to the screen. */
  const applyOutcome = useCallback(
    (outcome: TransferOutcome, name: string, size: number, limit: number): boolean => {
      if (outcome.kind === "uploaded") return true;
      if (outcome.kind === "too_large") {
        held.current = null;
        setStatus("idle");
        setTooLarge(tooLargeMessage(name, size, limit));
      } else if (outcome.kind === "inline") {
        held.current = null;
        setStatus("idle");
        setError(outcome.message);
      } else {
        failWith(outcome.failure, outcome.raw);
      }
      return false;
    },
    [failWith],
  );

  /**
   * Audio: squeeze in the browser (a real percentage under "Getting your file ready"), upload the squeezed copy, and let transcription
   * start on it. A LISTENING copy follows in the background, made by the browser, for the player (it was the reader's original until
   * 9 Nov 2026); if it never arrives the source still works without playback.
   *
   * Runs again for Try again with what is already held: the squeezed copy is NOT made twice (a failing connection means several retries, and nobody
   * should wait a minute for each), and the same row and token are reused.
   */
  const runAudio = useCallback(
    async (h: Extract<Held, { type: "audio" }>) => {
      const { file, classified } = h;
      h.failed = false;
      if (!h.squeezed) {
        setStatus("squeezing");
        setSqueezePercent(0);
        try {
          let last = -1;
          h.squeezed = await squeezeAudio(file, {
            // Whole percents only: the encoder reports many times a second and a state update per report would cost more than the work.
            onProgress: (f) => {
              const pct = Math.floor(f * 100);
              if (pct !== last) {
                last = pct;
                setSqueezePercent(pct);
              }
            },
          });
        } catch (e) {
          held.current = null;
          setStatus("idle");
          setError(squeezeErrorMessage(e, classified) ?? SQUEEZE_COPY.unreadable);
          return;
        }
      }
      const squeezed = h.squeezed;

      // A video's one picture, taken from the file here: quick (a frame, not a decode of the film), and never a reason to stop. It is looked for
      // before the source exists so the server can say what the file turned out to be: a "video" with no picture at all is stored as audio.
      if (h.picture === undefined) h.picture = classified === "video" ? await extractThumbnail(file) : null;
      const picture = h.picture;

      setStatus("uploading");
      try {
        const outcome = await transfer(
          h,
          {
            makeTicket: async () => {
              const made = await createAudioUpload(
                file.name,
                file.size,
                file.type,
                squeezed.durationMs,
                classified === "video" ? { hasPicture: picture?.hasPicture ?? true, withThumbnail: Boolean(picture?.blob) } : undefined,
              );
              return made.ok ? { ok: true, ticket: made } : { ok: false, error: made.error };
            },
            send: (t) => {
              setUploadPercent(0);
              return uploadWithProgress(t.squeezed.path, t.squeezed.token, squeezed.blob, { upsert: true, contentType: SQUEEZE.mimeType, onProgress: setUploadPercent });
            },
            blob: file,
            limit: Number.POSITIVE_INFINITY,
          },
          transferDeps(),
        );
        if (!applyOutcome(outcome, file.name, file.size, Number.POSITIVE_INFINITY)) return;
        const ticket = h.ticket as AudioTicket;
        // THE VIDEO ITSELF IS NEVER UPLOADED. It stays in this tab as the file the reader chose and plays from there; what goes up is the
        // sound (the two copies, as for audio) and, here, the thumbnail: a few kilobytes, best-effort, and a failure only costs the picture.
        if (ticket.kind === "video") {
          rememberLocalFile(ticket.sourceId, file);
          if (ticket.thumbnail && picture?.blob) {
            const sent = await uploadWithProgress(ticket.thumbnail.path, ticket.thumbnail.token, picture.blob, { upsert: true, contentType: "image/jpeg" }).catch(
              () => ({ error: new Error("thumbnail") }),
            );
            if (!sent.error) await finishThumbnailUpload(ticket.sourceId, picture.blob.size).catch(() => ({ ok: false }));
          }
        }
        setKind(ticket.kind);
        // The squeezed copy is up: transcription starts (the watcher starts it once its channel is live), and the listening copy is made
        // and uploaded behind it. Not awaited, and not tied to this component, which is gone as soon as the reader is taken to the source.
        void prepareListeningCopy(ticket.sourceId, file, ticket.original);
        setStatus("processing");
        setSourceId(ticket.sourceId);
      } catch (e) {
        failWith({ cause: "other" }, e);
      }
    },
    [failWith, applyOutcome],
  );

  /**
   * A document or pasted text: a ticket, then the bytes to storage. Runs again for Try again with the same ticket (the same row and token), so a
   * retry sends the file and nothing else.
   */
  const sendDoc = useCallback(
    async (h: Extract<Held, { type: "doc" }>) => {
      h.failed = false;
      setStatus("uploading");
      // Every step can throw, not just return an error (a server action whose module fails to load rejects rather than resolving): `transfer` catches it,
      // so a failure that took five seconds cannot look like a hang.
      const outcome = await transfer(
        h,
        {
          makeTicket: async () => {
            const made = await h.makeTicket();
            return made.ok ? { ok: true, ticket: { sourceId: made.sourceId, path: made.path, token: made.token } } : { ok: false, error: made.error };
          },
          send: (t) => {
            setUploadPercent(0);
            return uploadWithProgress(t.path, t.token, h.blob, { ...h.options, onProgress: setUploadPercent });
          },
          blob: h.blob,
          limit: h.limit,
        },
        transferDeps(),
      );
      if (!applyOutcome(outcome, h.name, h.blob.size, h.limit)) return;
      // Extraction is started by the watcher once its channel is live, not here. Starting it now would race the subscription.
      setStatus("processing");
      setSourceId((h.ticket as DocTicket).sourceId);
    },
    [applyOutcome],
  );

  /** Try again: the job again on the same row if the file is up, otherwise the upload itself with what is held. Never the empty picker. */
  const retry = useCallback(() => {
    const h = held.current;
    setFailure(null);
    setError(null);
    setLostSource(null);
    setLostTranscript(null);
    if (sourceId) {
      void restartJob();
      return;
    }
    if (!h) {
      setStatus("idle");
      return;
    }
    if (h.type === "doc") void sendDoc(h);
    else void runAudio(h);
  }, [sourceId, restartJob, sendDoc, runAudio]);

  /** Choose another file: back to the picker. A row whose file never arrived is deleted; a row whose file is up is kept (it is a real source). */
  const chooseAnother = useCallback(() => {
    const h = held.current;
    if (h && !h.fileUp) dropRow(h);
    held.current = null;
    setStatus("idle");
    setError(null);
    setFailure(null);
    setTooLarge(null);
    setSourceId(null);
    setPausedUntil(null);
    // A new upload is a new watch: nothing from the last one's connection state carries over.
    setLostSource(null);
    setLostTranscript(null);
  }, []);

  /**
   * A finished recording becomes a source of kind "recording" and then takes the path an uploaded audio file takes (Record, 11 Nov 2026). The order is the
   * point, because a recording cannot be made again:
   *   1. the recording is UPLOADED FIRST, exactly as it was made (the locked rule: raw audio is saved before transcription starts), and the server is asked
   *      to CONFIRM the object is there at the size sent. Only then does anything say "saved". Until then the only copy is in this tab and leaving is warned about.
   *   2. the transcription copy is made (the squeeze: the path uploaded audio takes, which the function accepts and Groq is known to read; the recording as made
   *      is a bare .webm and the function refuses those, see `RECORDING_TRANSCRIBES_RAW`) and uploaded.
   *   3. transcription starts (the watcher starts it once its channel is live), exactly as for audio, and the listening copy for the player is made and uploaded
   *      behind it, exactly as for audio (module-level, so it outlives this screen).
   * A failure before 1 completes leaves the recording HERE and says so, and removes the empty source it made; it never says "safe". A failure after it says
   * "safe", because it is.
   */
  const handleRecording = useCallback(async (rec: FinishedRecording) => {
    pendingRecording.current = rec;
    setError(null);
    setSaved(false);
    setUnsaved(true);
    setKind("recording");
    setRecorded({ title: rec.title, durationMs: rec.durationMs, reason: rec.reason });
    const plan = planTranscription({ size: rec.blob.size, type: rec.blob.type });
    let orphan: string | null = null;
    let confirmed = false;
    const abandon = () => {
      // The source row exists but its recording never arrived: take it out again so a retry does not leave a ghost in the Library. Only before it is saved.
      if (orphan && !confirmed) void deleteSource(orphan).catch(() => {});
    };
    const send = (target: { path: string; token: string }, blob: Blob, contentType: string) => {
      setUploadPercent(0);
      return uploadWithProgress(target.path, target.token, blob, { upsert: true, contentType, onProgress: setUploadPercent });
    };
    try {
      setStatus("uploading");
      const ticket = await createRecordingUpload({
        title: rec.title,
        subject: rec.subject,
        durationMs: rec.durationMs,
        bytes: rec.blob.size,
        mimeType: rec.blob.type,
        from: plan.from,
      });
      if (!ticket.ok) {
        console.error("[upload] recording ticket refused:", ticket.error);
        setStatus("failed");
        setError(ticketVerdict(ticket.error).kind === "inline" ? ticket.error : null);
        return;
      }
      orphan = ticket.sourceId;

      // 1. THE RECORDING, AS MADE, FIRST.
      if (ticket.raw) {
        const { error: rawError } = await send(ticket.raw, rec.blob, rec.blob.type);
        if (rawError) {
          console.error("[upload] recording storage:", rawError);
          abandon();
          setStatus("failed");
          setError(null);
          return;
        }
        if (!(await confirmRecordingSaved(ticket.sourceId, rec.blob.size)).ok) {
          abandon();
          setStatus("failed");
          setError(null);
          return;
        }
        confirmed = true;
        setSaved(true);
        setUnsaved(false);
      }

      // 2. THE TRANSCRIPTION COPY (unless the recording as made is it).
      if (plan.from === "squeezed" && ticket.transcribe) {
        setStatus("squeezing");
        setSqueezePercent(0);
        let last = -1;
        const copy = await squeezeAudio(rec.blob, {
          onProgress: (f) => {
            const pct = Math.floor(f * 100);
            if (pct !== last) {
              last = pct;
              setSqueezePercent(pct);
            }
          },
        });
        setStatus("uploading");
        const { error: copyError } = await send(ticket.transcribe, copy.blob, SQUEEZE.mimeType);
        if (copyError) {
          console.error("[upload] recording copy storage:", copyError);
          abandon();
          setStatus("failed");
          setError(null);
          return;
        }
        if (!confirmed) {
          // A type with no raw object (the browser named none): the squeezed copy IS the saved recording, and is confirmed as such.
          if (!(await confirmRecordingSaved(ticket.sourceId, copy.blob.size)).ok) {
            abandon();
            setStatus("failed");
            setError(null);
            return;
          }
          confirmed = true;
          setSaved(true);
          setUnsaved(false);
        }
      }

      // 3. TRANSCRIBE, and the listening copy behind it.
      void prepareListeningCopy(ticket.sourceId, rec.blob, ticket.original);
      setStatus("processing");
      setSourceId(ticket.sourceId);
    } catch (e) {
      console.error("[upload] recording:", e);
      abandon();
      setStatus("failed");
      setError(null);
    }
  }, []);

  // Leaving while the only copy of a recording is in this tab loses it: asked about first, from Stop until the server has confirmed it.
  useLeaveGuard(unsaved, RECORD_COPY.leaveSaving);

  /** Pasted text becomes a source of kind document with `pasted` set: the text goes to Storage as original.txt and `ingest-text` cuts it into parts. */
  const handlePaste = useCallback(
    async (raw: string) => {
      const state = pasteState(raw);
      if (!state.canAdd || state.text === null) return;
      const text = state.text;
      setError(null);
      setFailure(null);
      setTooLarge(null);
      setKind("text");
      const h: Held = {
        type: "doc",
        blob: new Blob([text], { type: "text/plain" }),
        name: "",
        limit: Number.POSITIVE_INFINITY,
        makeTicket: () => createTextUpload(fallbackTitle(new Date()), text.length),
        options: { upsert: true, contentType: "text/plain" },
        ticket: null,
        fileUp: false,
        failed: false,
      };
      held.current = h;
      await sendDoc(h);
    },
    [sendDoc],
  );

  const handleFile = useCallback(async (file: File) => {
    setError(null);
    setFailure(null);
    setTooLarge(null);

    // In the audio-and-video tab the pressed pill decides what is accepted; the document tab keeps asking the file what it is.
    let upload: UploadClass | null;
    if (tab === "audio") {
      const verdict = classifyForPill(file.name, file.type, pill);
      if (!verdict.ok && verdict.reason === "wrong_kind") {
        setError(verdict.actual === "audio" ? PILL_COPY.video.gotAudio : PILL_COPY.audio.gotVideo);
        return;
      }
      upload = verdict.ok ? verdict.upload : null;
    } else {
      upload = classifyUpload(file.name, file.type);
    }
    if (!upload) {
      // Copy ruled 29 Oct 2026.
      // Ruled 29 Oct 2026; names the video formats since video (10 Nov 2026).
      // The Documents box names what IT takes (13 Nov 2026): it advertises PDF, DOCX and TXT, so a file it cannot read is told those, not audio formats.
      setError(tab === "document" ? DOCUMENT_UNSUPPORTED : SQUEEZE_COPY.unreadable);
      return;
    }
    // Audio has no size limit: it is squeezed here first, and the limit is how long it is. A document has one, by its kind, and over it is a red line
    // under the picker, not a screen (22 Nov 2026, the frame "Inline error — file too large").
    if (upload.kind === "document" && file.size > maxBytesForUpload(upload)) {
      setTooLarge(tooLargeMessage(file.name, file.size, maxBytesForUpload(upload)));
      return;
    }
    // TEMPORARY page limit, PDFs only (`lib/pdf-page-limit.ts`, comes out with the extraction handover): counted here, before anything uploads. Word, text and timed media go another way.
    // Shown in the same red line as "too large"; no retry, nothing to retry. A count that cannot be made lets the upload go on.
    if (upload.kind === "document" && !documentHasParts(upload)) {
      const pages = await countPdfPages(file);
      if (pages !== null && overPageLimit(pages)) {
        setTooLarge(tooManyPagesMessage(pages));
        return;
      }
    }
    // A Word or text file has PARTS, not pages: it is ingested as text (`ingest-text`), the path pasted text takes, and never goes near the PDF extractor.
    setKind(documentHasParts(upload) ? "text" : upload.kind);

    if (isTimedUpload(upload.kind)) {
      const h: Held = { type: "audio", file, classified: upload.kind, squeezed: null, picture: undefined, ticket: null, fileUp: false, failed: false };
      held.current = h;
      await runAudio(h);
      return;
    }

    const h: Held = {
      type: "doc",
      blob: file,
      name: file.name,
      limit: maxBytesForUpload(upload),
      makeTicket: () => createUpload(file.name, file.size, file.type),
      ticket: null,
      fileUp: false,
      failed: false,
    };
    held.current = h;
    await sendDoc(h);
  }, [runAudio, sendDoc, tab, pill]);

  // THE SAMPLE DOCUMENT (`lib/sample.ts`). `?sample=1` (only ever for someone with no sources: the page decides) fetches the shipped PDF and gives it to `handleFile`, the function every dropped file
  // goes to. From there it is the ordinary upload: the same row, ticket, progress, retry, orphan deletion and job start. Nothing is special-cased after this hand-off. Started once, however many times
  // the effect runs. If the file cannot be fetched the picker comes back with one line and nothing was created.
  const sampleStarted = useRef(false);
  useEffect(() => {
    if (!sample || sampleStarted.current) return;
    sampleStarted.current = true;
    void (async () => {
      setStatus("uploading");
      setUploadPercent(0);
      try {
        await handleFile(await fetchSampleFile());
      } catch {
        setStatus("idle");
        setError(SAMPLE_COPY.loadFailed);
      }
    })();
  }, [sample, handleFile]);

  if (status === "squeezing") {
    const copy = workingCopy("squeezing", kind === "video" ? "video" : "audio");
    return <ProcessingState title={copy.title} status={copy.line} value={squeezePercent} />;
  }

  // Waiting on a job whose row cannot be read: not "Reading your document", not "Transcribing". The same notice every waiting screen uses.
  if (lost && sourceId && status === "processing") {
    return (
      <div className="mx-auto flex max-w-120 flex-col items-start gap-4 py-24">
        <ConnectionLost
          reason={lost}
          thing={kind}
          back="home"
          onRetry={() => {
            refreshSource();
            refreshTranscript();
          }}
        />
      </div>
    );
  }

  if (kind === "recording" && recorded && (status === "processing" || status === "failed") && !(pausedUntil && status === "processing")) {
    return (
      <RecordingScreens
        state={status === "failed" ? (saved ? "failed" : "not_saved") : "transcribing"}
        title={recorded.title}
        clock={formatClock(recorded.durationMs)}
        reason={recorded.reason}
        error={error}
        onTryTranscribing={() => void resume()}
        onTrySaving={() => pendingRecording.current && void handleRecording(pendingRecording.current)}
        playHref={sourceId ? `/sources/${sourceId}` : null}
        onLeave={() => router.push("/library")}
      />
    );
  }

  if (pausedUntil && status === "processing") {
    const time = formatResumeTime(pausedUntil);
    return (
      <div className="mx-auto flex max-w-120 flex-col items-start gap-4 py-24">
        <Notice title={TRANSCRIPTION_PAUSED_TITLE}>
          {time ? transcriptionPausedBody(time) : null}
        </Notice>
        <Button variant="secondary" onClick={() => void resume()}>
          Try again
        </Button>
      </div>
    );
  }

  // Uploading: a real percentage under the title and nothing else (no sentence: "this part is quick" was untrue on a bad connection). Reading, listening and
  // transcribing have no honest number, so they keep their words and show an indeterminate bar, which reads as "working" and not as nought per cent.
  if (status === "uploading") {
    return <ProcessingState title={workingCopy("uploading", kind).title} value={uploadPercent} showPercent />;
  }
  if (status === "processing") {
    const copy = workingCopy(status, kind);
    // A document read in batches shows the number and nothing else (no new sentence), like the upload does; everything else keeps its words and an indeterminate bar.
    if (kind === "document" && extractPercent !== null) return <ProcessingState title={copy.title} value={extractPercent} showPercent />;
    return <ProcessingState title={copy.title} status={copy.line} />;
  }

  if (status === "failed") {
    return (
      <UploadFailed
        failure={failure ?? { cause: "other" }}
        onRetry={retry}
        onChoose={chooseAnother}
        signInHref={signInAgainHref(typeof window === "undefined" ? "/home" : window.location.pathname)}
      />
    );
  }

  const browserCannotOpenAudio = tab === "audio" && audioHere === "no";

  // The frame's pane header and underline tab bar (14 Nov 2026). Switching tab also tells the shell, whose disabled panel names the source type.
  const chrome = (
    <>
      <UploadPaneHeader />
      <UploadTabs
        value={tab}
        onChange={(next) => {
          setTab(next);
          onTabChange?.(next);
        }}
      />
    </>
  );

  const paste = pasteState(pasted);

  if (tab === "document" && docMode === "paste") {
    return (
      <div className="flex min-h-full flex-col">
        {chrome}
        <div className="flex flex-1 flex-col items-center gap-3.5 px-4 py-5 sm:gap-6 sm:px-0 sm:py-24">
          <DocPills mode={docMode} onChange={setDocMode} />
          <PasteText value={pasted} onChange={setPasted} onAdd={() => void handlePaste(pasted)} />
        </div>
      </div>
    );
  }

  if (tab === "link") {
    return (
      <div className="flex min-h-full flex-col">
        {chrome}
        <div className="flex flex-1 flex-col items-center gap-3.5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-24">
          <h1 className="text-cal-md font-display text-text-strong-950 sm:text-cal-2xl">{LINK_COPY.tabHeading}</h1>
          <p className="-mt-2 text-center text-ui-label text-text-sub-600 sm:text-body">{LINK_COPY.tabLine}</p>
          <LinkBox />
        </div>
      </div>
    );
  }

  if (tab === "record") {
    return (
      <div className="flex min-h-full flex-col">
        {chrome}
        <div className="flex flex-1 flex-col items-center gap-3.5 px-4 py-5 sm:gap-6 sm:px-0 sm:pt-24">
          <Recorder onFinish={(rec) => void handleRecording(rec)} browserCanRecord={audioHere !== "no"} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      {/* The frame's three tabs. Record is live since 11 Nov 2026. */}
      {chrome}
      <div className="flex flex-1 flex-col items-center gap-3.5 px-4 py-5 sm:gap-6 sm:px-0 sm:py-24">

      {tab === "audio" ? (
        // The frame's "Source Mode Tabs" with their words replaced: Upload Video (active) and Upload Audio. The same control, so the same look.
        <div role="tablist" aria-label="What are you uploading" className="flex items-center gap-1 rounded-12 bg-bg-weak-50 p-1">
          {(
            [
              ["video", "Upload Video"],
              ["audio", "Upload Audio"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={pill === value}
              onClick={() => {
                setPill(value);
                setError(null);
              }}
              className={`rounded-10 px-4 py-2 text-ui-label ${
                pill === value ? "bg-bg-white-0 text-text-strong-950" : "text-text-sub-600 hover:text-text-strong-950"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <DocPills mode={docMode} onChange={setDocMode} />
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        className={`flex w-full flex-col items-center gap-1.5 rounded-14 border border-dashed border-stroke-soft-200 bg-bg-weak-50 px-4 py-6 sm:w-auto sm:gap-3 sm:rounded-18 sm:border-0 sm:bg-transparent sm:px-16 sm:py-10 ${
          dragging ? "sm:bg-bg-weak-50" : ""
        }`}
      >
        {/* The frame's icon tile. Mobile only — the desktop screen does not
            draw one, and this pass does not touch it. */}
        <span className="flex size-9 items-center justify-center rounded-10 bg-bg-white-0 text-orange-500 sm:hidden">
          <Icon name="cloud-upload" className="size-6" />
        </span>

        <h1 className="text-cal-md font-display text-text-strong-950 sm:text-cal-2xl">
          {tab === "audio" ? (
            <>
              <span className="sm:hidden">Choose {PILL_COPY[pill].heading}</span>
              <span className="hidden sm:inline">Drag and drop your {pill === "video" ? "video" : "audio"} file</span>
            </>
          ) : (
            <>
              <span className="sm:hidden">Choose a document</span>
              <span className="hidden sm:inline">Drag and drop your document</span>
            </>
          )}
        </h1>
        {/* The frame reads "PDF, DOCX or TXT, up to 50MB." It is true again since 13 Nov 2026, with the real limits named: a PDF's 50MB, and
            the limit a reader meets first in ordinary use (20MB; a PDF is allowed up to 50MB). The character cap (a million) and the Word memory guard are named when met. */}
        <p className="text-center text-ui-label text-text-sub-600 sm:text-body">
          {tab === "audio" ? PILL_COPY[pill].formats : DOCUMENT_FORMATS}
        </p>

        {/* Over the limit: a red line between the format line and the button, as the frame draws it. Not a screen. */}
        {tooLarge ? (
          <div className="mt-2 flex w-full max-w-150 justify-center sm:mt-1">
            <InlineError>{tooLarge}</InlineError>
          </div>
        ) : null}

        <input
          ref={fileInput}
          type="file"
          accept={tab === "audio" ? (pill === "video" ? VIDEO_ACCEPT : AUDIO_ACCEPT) : DOCUMENT_ACCEPT}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Reset so choosing the same file again (after a red line, say) still fires.
            e.target.value = "";
            if (file) void handleFile(file);
          }}
        />
        <Button
          variant="primary"
          className="mt-2 h-12 px-6 sm:mt-4 sm:h-10.5 sm:px-4"
          disabled={browserCannotOpenAudio}
          onClick={() => fileInput.current?.click()}
        >
          Browse files
        </Button>

        {/* This browser cannot open audio, and the file has nothing to do with it: said before any file is chosen, blaming the browser. */}
        {browserCannotOpenAudio ? (
          <p role="alert" className="mt-4 max-w-100 text-center text-small text-state-error-text">
            {SQUEEZE_COPY.unsupportedBrowser}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 max-w-100 text-center text-small text-state-error-text">
            {error}
          </p>
        ) : null}
      </div>
      </div>
    </div>
  );
}

/** The Document tab's second pill, the frame's `Source Mode Tabs`: Upload file and Paste text, the same control the audio tab's two pills use. */
function DocPills({ mode, onChange }: { mode: "file" | "paste"; onChange: (m: "file" | "paste") => void }) {
  return (
    <div role="tablist" aria-label="How to add a document" className="flex items-center gap-1 rounded-12 bg-bg-weak-50 p-1">
      {(
        [
          ["file", PASTE_COPY.pillFile],
          ["paste", PASTE_COPY.pillPaste],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={mode === value}
          onClick={() => onChange(value)}
          className={`rounded-10 px-4 py-2 text-ui-label ${
            mode === value ? "bg-bg-white-0 text-text-strong-950" : "text-text-sub-600 hover:text-text-strong-950"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

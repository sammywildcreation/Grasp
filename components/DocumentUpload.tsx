"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Notice } from "./Notice";
import { ConnectionLost } from "./ConnectionLost";
import { lostFromError, mostSpecific, type LostReason } from "@/lib/lost";
import { ProcessingState } from "./ProcessingState";
import { createClient } from "@/lib/supabase/client";
import { useWatchedRow } from "@/lib/use-watched-row";
import { confirmRecordingSaved, createAudioUpload, createRecordingUpload, createTextUpload, createUpload, deleteSource, finishThumbnailUpload, startExtraction, startTextIngest, startTranscription } from "@/app/(app)/actions";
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
import { DOCUMENT_FAILED_FALLBACK, nextUploadStatus, readyDestination, workingCopy, type UploadStatus } from "@/lib/upload-status";
import { AUDIO_ACCEPT, DOCUMENT_ACCEPT, DOCUMENT_FORMATS, DOCUMENT_UNSUPPORTED, VIDEO_ACCEPT, classifyForPill, classifyUpload, documentHasParts, documentOverSizeMessage, isTimedUpload, maxBytesForUpload, PILL_COPY, type MediaPill, type UploadClass } from "@/lib/upload";
import {
  formatResumeTime,
  TRANSCRIPTION_PAUSED_TITLE,
  transcriptionPausedBody,
} from "@/lib/transcription-copy";

type Status = UploadStatus;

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
export function DocumentUpload({ initialTab = "document", onTabChange }: { initialTab?: SourceTab; onTabChange?: (tab: SourceTab) => void } = {}) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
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
  const { refresh: refreshSource } = useWatchedRow<{ status: Status; error_message: string | null }>({
    table: "sources",
    select: "status, error_message",
    filter: `id=eq.${sourceId ?? ""}`,
    enabled: Boolean(sourceId),
    isTerminal: (row) => row.status === "ready" || row.status === "failed",
    onRow: (row) => {
      setStatus((current) => nextUploadStatus(current, row.status));
      if (row.status === "failed") {
        setError(row.error_message ?? DOCUMENT_FAILED_FALLBACK);
      }
      if (row.status === "ready" && sourceId) {
        router.push(readyDestination(sourceId));
      }
    },
    start: async () => {
      if (!sourceId) return;
      const started =
        kind === "text" ? await startTextIngest(sourceId) : kind !== "document" ? await startTranscription(sourceId) : await startExtraction(sourceId);
      if (!started.ok) {
        setStatus("failed");
        setError(started.error ?? "Could not start processing.");
      }
    },
    // `start` itself rejecting means the request never reached the server, so the job is NOT running. It used to be an unhandled
    // rejection: the source stayed pending and the screen showed the working message for ever. It fails the way every other upload
    // failure here does, with the error's own text.
    onStartError: (e) => {
      setStatus("failed");
      setError(e instanceof Error ? e.message : String(e));
    },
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
      setStatus("failed");
      setError(started.error ?? "Could not start processing.");
      return;
    }
    refreshTranscript();
    refreshSource();
  }, [sourceId, refreshTranscript, refreshSource]);

  /**
   * Audio: squeeze in the browser (a real percentage under "Getting your file ready"), upload the squeezed copy, and let transcription
   * start on it. A LISTENING copy follows in the background, made by the browser, for the player (it was the reader's original until
   * 9 Nov 2026); if it never arrives the source still works without playback.
   */
  const handleAudio = useCallback(async (file: File, classified: "audio" | "video") => {
    setStatus("squeezing");
    setSqueezePercent(0);
    let squeezed;
    try {
      let last = -1;
      squeezed = await squeezeAudio(file, {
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
      setStatus("idle");
      setError(squeezeErrorMessage(e, classified) ?? SQUEEZE_COPY.unreadable);
      return;
    }

    // A video's one picture, taken from the file here: quick (a frame, not a decode of the film), and never a reason to stop. It is looked for
    // before the source exists so the server can say what the file turned out to be: a "video" with no picture at all is stored as audio.
    const picture = classified === "video" ? await extractThumbnail(file) : null;

    setStatus("uploading");
    try {
      const ticket = await createAudioUpload(
        file.name,
        file.size,
        file.type,
        squeezed.durationMs,
        classified === "video" ? { hasPicture: picture?.hasPicture ?? true, withThumbnail: Boolean(picture?.blob) } : undefined,
      );
      if (!ticket.ok) {
        setStatus("idle");
        setError(ticket.error);
        return;
      }
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("sources")
        .uploadToSignedUrl(ticket.squeezed.path, ticket.squeezed.token, squeezed.blob, { upsert: true, contentType: SQUEEZE.mimeType });
      if (uploadError) {
        setStatus("failed");
        setError(uploadError.message);
        return;
      }
      // THE VIDEO ITSELF IS NEVER UPLOADED. It stays in this tab as the file the reader chose and plays from there; what goes up is the
      // sound (the two copies, as for audio) and, here, the thumbnail: a few kilobytes, best-effort, and a failure only costs the picture.
      if (ticket.kind === "video") {
        rememberLocalFile(ticket.sourceId, file);
        if (ticket.thumbnail && picture?.blob) {
          const sent = await supabase.storage
            .from("sources")
            .uploadToSignedUrl(ticket.thumbnail.path, ticket.thumbnail.token, picture.blob, { upsert: true, contentType: "image/jpeg" })
            .catch(() => ({ error: new Error("thumbnail") }));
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
      setStatus("failed");
      setError(e instanceof Error ? e.message : String(e));
    }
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
    const send = (target: { path: string; token: string }, blob: Blob, contentType: string) =>
      createClient().storage.from("sources").uploadToSignedUrl(target.path, target.token, blob, { upsert: true, contentType });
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
        setStatus("failed");
        setError(ticket.error);
        return;
      }
      orphan = ticket.sourceId;

      // 1. THE RECORDING, AS MADE, FIRST.
      if (ticket.raw) {
        const { error: rawError } = await send(ticket.raw, rec.blob, rec.blob.type);
        if (rawError) {
          abandon();
          setStatus("failed");
          setError(rawError.message);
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
          abandon();
          setStatus("failed");
          setError(copyError.message);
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
      abandon();
      setStatus("failed");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  // Leaving while the only copy of a recording is in this tab loses it: asked about first, from Stop until the server has confirmed it.
  useLeaveGuard(unsaved, RECORD_COPY.leaveSaving);

  /** Pasted text becomes a source of kind document with `pasted` set: the text goes to Storage as original.txt and `ingest-text` cuts it into parts. */
  const handlePaste = useCallback(async (raw: string) => {
    const state = pasteState(raw);
    if (!state.canAdd || state.text === null) return;
    setError(null);
    setKind("text");
    setStatus("uploading");
    try {
      const ticket = await createTextUpload(fallbackTitle(new Date()), state.text.length);
      if (!ticket.ok) {
        setStatus("failed");
        setError(ticket.error);
        return;
      }
      const blob = new Blob([state.text], { type: "text/plain" });
      const { error: uploadError } = await createClient()
        .storage.from("sources")
        .uploadToSignedUrl(ticket.path, ticket.token, blob, { upsert: true, contentType: "text/plain" });
      if (uploadError) {
        setStatus("failed");
        setError(uploadError.message);
        return;
      }
      // The watcher starts ingestion once its channel is live, as it does for a document.
      setStatus("processing");
      setSourceId(ticket.sourceId);
    } catch (e) {
      setStatus("failed");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const handleFile = useCallback(async (file: File) => {
    setError(null);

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
    // Audio has no size limit: it is squeezed here first, and the limit is how long it is. A document has one, by its kind.
    if (upload.kind === "document" && file.size > maxBytesForUpload(upload)) {
      setError(documentOverSizeMessage(upload));
      return;
    }
    // A Word or text file has PARTS, not pages: it is ingested as text (`ingest-text`), the path pasted text takes, and never goes near the PDF extractor.
    setKind(documentHasParts(upload) ? "text" : upload.kind);

    if (isTimedUpload(upload.kind)) {
      await handleAudio(file, upload.kind);
      return;
    }

    setStatus("uploading");

    // Every step here can throw, not just return an error. A server action
    // whose module fails to load rejects rather than resolving, and without
    // this catch the spinner ran forever on a failure that took five seconds
    // — which is how a broken import looked like a hang.
    try {
      const ticket = await createUpload(file.name, file.size, file.type);
      if (!ticket.ok) {
        setStatus("failed");
        setError(ticket.error);
        return;
      }

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("sources")
        .uploadToSignedUrl(ticket.path, ticket.token, file);

      if (uploadError) {
        setStatus("failed");
        setError(uploadError.message);
        return;
      }

      // Extraction is started by the watcher once its channel is live, not
      // here. Starting it now would race the subscription.
      setStatus("processing");
      setSourceId(ticket.sourceId);
    } catch (e) {
      setStatus("failed");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [handleAudio, tab, pill]);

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

  if (status === "uploading" || status === "processing") {
    const copy = workingCopy(status, kind);
    return (
      <ProcessingState title={copy.title} status={copy.line} />
    );
  }

  if (status === "failed") {
    return (
      <div className="mx-auto flex max-w-120 flex-col items-start gap-4 py-24">
        {/* The message comes from whatever failed — the action, the upload or
            the extraction job — rather than being flattened into one line. */}
        <Notice title="That upload did not work">
          {error ?? "Something went wrong."}
        </Notice>
        <Button
          variant="secondary"
          onClick={() => {
            setStatus("idle");
            setError(null);
            setSourceId(null);
            setPausedUntil(null);
            // A new upload is a new watch: nothing from the last one's connection state carries over.
            setLostSource(null);
            setLostTranscript(null);
          }}
        >
          Try again
        </Button>
      </div>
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

        <input
          ref={fileInput}
          type="file"
          accept={tab === "audio" ? (pill === "video" ? VIDEO_ACCEPT : AUDIO_ACCEPT) : DOCUMENT_ACCEPT}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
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

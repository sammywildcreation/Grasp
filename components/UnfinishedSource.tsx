"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ProcessingState } from "./ProcessingState";
import { UploadFailed } from "./UploadFailed";
import { startPendingSource } from "@/app/(app)/actions";
import { useWatchedRow } from "@/lib/use-watched-row";
import { percentRead } from "@/lib/extract-progress";
import { jobFailure, type Failure } from "@/lib/upload-failure";
import { workingCopy } from "@/lib/upload-status";
import { mediaNoun } from "@/lib/source-noun";
import type { FileState } from "@/lib/source-file";

/**
 * A STUCK source (`pending` past two minutes), opened (22 Nov 2026, reworked 23 Nov 2026, Sam). The server asked Storage whether its file is there
 * (`lib/source-file.ts`, only for this page) and which screen is TRUE follows from the answer:
 *
 * - `up` (and `none`, a link, which has no file): "Grasp couldn't start reading it / Your file is uploaded and safe." with Try again, which starts the job on
 *   this row and uploads nothing.
 * - `missing`: the file never arrived, so that sentence would be false. "Upload didn't finish / The connection dropped. Your file is untouched." with ONE
 *   button, Choose another file: there is nothing to retry. Removing the source is the Library menu's job, so there is no second way to delete it here.
 * - `unknown`: the check itself failed, which proves nothing either way, so neither claim is made: "Something went wrong on our side", and Try again asks again.
 *
 * **The row is watched from the first frame, not only after Try again** (the job can start by itself: a slow upload whose start call lands after two minutes).
 * Once the row leaves `pending` the screen clears: `ready` fetches the page again, `failed` shows the job's own failure, anything else in between is the
 * working screen. While the page is open on the offer, the lists are not live: they show the label until they are next rendered.
 */
export function UnfinishedSource({ sourceId, kind, hasParts, file = "up", stopped = false }: { sourceId: string; kind: string; hasParts: boolean; file?: FileState; stopped?: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"offer" | "starting" | "waiting" | "failed">("offer");
  // A link has no file, so "Your file is uploaded and safe" is not said for it: a heading and Try again, and no claim about what was saved (23 Nov 2026, Sam).
  // `stopped` is a document whose extraction went silent (it is `processing`, not `pending`): the file is not in question, only that the job stopped, and Try again resumes it.
  const notStarted: Failure = { cause: stopped ? "stopped" : kind === "link" ? "link_not_started" : "not_started" };
  const [percent, setPercent] = useState<number | null>(null);
  const [failure, setFailure] = useState<Failure>(notStarted);

  useWatchedRow<{ status: string; error_message: string | null; error_code: string | null; extract_cursor: number | null; page_count: number | null }>({
    table: "sources",
    select: "status, error_message, error_code, extract_cursor, page_count",
    filter: `id=eq.${sourceId}`,
    // Not while a press of Try again is in flight (it sets "waiting" itself) and not once it has failed.
    enabled: phase === "offer" || phase === "waiting",
    isTerminal: (row) => row.status === "ready" || row.status === "failed",
    onRow: (row) => {
      setPercent(row.status === "processing" ? percentRead(row.extract_cursor, row.page_count) : null);
      if (row.status === "ready") router.refresh();
      else if (row.status === "failed") {
        setFailure(jobFailure(row.error_code, row.error_message));
        setPhase("failed");
      } else if (row.status !== "pending" && !stopped) setPhase("waiting"); // a stopped source IS "processing": only Try again moves it on
    },
  });

  async function start() {
    setPhase("starting");
    try {
      const started = await startPendingSource(sourceId);
      if (!started.ok) {
        console.error("[source] could not start:", started.error);
        setFailure(notStarted);
        setPhase("failed");
        return;
      }
    } catch (e) {
      console.error("[source] could not start:", e);
      setFailure(notStarted);
      setPhase("failed");
      return;
    }
    setPhase("waiting");
  }

  if (phase === "starting" || phase === "waiting") {
    const noun = mediaNoun(kind);
    const copy = workingCopy("processing", noun ?? (hasParts ? "text" : "document"));
    if (percent !== null && kind === "document" && !hasParts) return <ProcessingState title={copy.title} value={percent} showPercent />;
    return <ProcessingState title={copy.title} status={copy.line} />;
  }

  if (phase === "offer" && file === "missing") {
    return <UploadFailed failure={{ cause: "never_arrived" }} onChoose={() => router.push("/upload")} />;
  }
  if (phase === "offer" && file === "unknown") {
    return <UploadFailed failure={{ cause: "other" }} onRetry={() => router.refresh()} onChoose={() => router.push("/upload")} />;
  }

  return <UploadFailed failure={failure} onRetry={() => void start()} onChoose={() => router.push("/upload")} />;
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ProcessingState } from "./ProcessingState";
import { UploadFailed } from "./UploadFailed";
import { startPendingSource } from "@/app/(app)/actions";
import { useWatchedRow } from "@/lib/use-watched-row";
import { jobFailure, type Failure } from "@/lib/upload-failure";
import { workingCopy } from "@/lib/upload-status";
import { mediaNoun } from "@/lib/source-noun";

/**
 * A source whose file is up and whose job never started (22 Nov 2026, Sam): the source page itself offers the retry. The failure screen is the one
 * the upload screen shows for this case ("Grasp couldn't start reading it" / "Your file is uploaded and safe."), not a new one: no Library marker, no
 * new word. Try again starts the job on this row and nothing is uploaded; while it runs the working screen is the upload screen's, and when the row
 * says ready the page is fetched again and is the source.
 */
export function UnfinishedSource({ sourceId, kind, hasParts }: { sourceId: string; kind: string; hasParts: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"offer" | "starting" | "waiting" | "failed">("offer");
  const [failure, setFailure] = useState<Failure>({ cause: "not_started" });

  useWatchedRow<{ status: string; error_message: string | null; error_code: string | null }>({
    table: "sources",
    select: "status, error_message, error_code",
    filter: `id=eq.${sourceId}`,
    enabled: phase === "waiting",
    isTerminal: (row) => row.status === "ready" || row.status === "failed",
    onRow: (row) => {
      if (row.status === "ready") router.refresh();
      if (row.status === "failed") {
        setFailure(jobFailure(row.error_code, row.error_message));
        setPhase("failed");
      }
    },
  });

  async function start() {
    setPhase("starting");
    try {
      const started = await startPendingSource(sourceId);
      if (!started.ok) {
        console.error("[source] could not start:", started.error);
        setFailure({ cause: "not_started" });
        setPhase("failed");
        return;
      }
    } catch (e) {
      console.error("[source] could not start:", e);
      setFailure({ cause: "not_started" });
      setPhase("failed");
      return;
    }
    setPhase("waiting");
  }

  if (phase === "starting" || phase === "waiting") {
    const noun = mediaNoun(kind);
    const copy = workingCopy("processing", noun ?? (hasParts ? "text" : "document"));
    return <ProcessingState title={copy.title} status={copy.line} />;
  }

  return <UploadFailed failure={failure} onRetry={() => void start()} onChoose={() => router.push("/upload")} />;
}

"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { MediaReader } from "./MediaReader";
import { createRefreshOnce, isTranscriptSettled } from "@/lib/transcript-live";
import { useWatchedRow } from "@/lib/use-watched-row";
import type { ComponentProps } from "react";

/**
 * The player, kept honest about a transcript that is still being made (9 Nov 2026).
 *
 * While the transcript or its chapters are on their way this watches the transcript row, the way the summary panel watches its own,
 * and when the row settles it asks the server for the page again, in ONE request: the page already knows how to put the words and
 * chapters together, and the browser has no business re-deriving them. A refresh keeps this component's state, so the tab the reader
 * is on and the audio that is playing carry on undisturbed. Nothing is watched once the page was rendered on a settled row.
 *
 * It is the page's own pending flag that decides whether to watch, and `MediaReader` that decides what to say; this is only the wire.
 */
export function MediaReaderLive({ sourceId, ...reader }: { sourceId: string } & ComponentProps<typeof MediaReader>) {
  const router = useRouter();
  const pending = Boolean(reader.pending);
  const refreshOnce = useMemo(() => createRefreshOnce(() => router.refresh()), [router]);

  // A new wait is a new chance to refresh once.
  useEffect(() => {
    refreshOnce.reset();
  }, [pending, refreshOnce]);

  useWatchedRow<{ status: string }>({
    table: "transcripts",
    select: "status",
    filter: `source_id=eq.${sourceId}`,
    enabled: pending,
    isTerminal: (row) => isTranscriptSettled(row.status),
    onRow: refreshOnce.onRow,
  });

  return <MediaReader {...reader} />;
}

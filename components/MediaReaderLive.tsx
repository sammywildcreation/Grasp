"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ConnectionLost } from "./ConnectionLost";
import { lostFromError, type LostReason } from "@/lib/lost";
import { DeleteSourceDialog } from "./DeleteSourceDialog";
import { MediaReader } from "./MediaReader";
import { VideoChooser } from "./VideoChooser";
import { deleteSource, setSourceRange } from "@/app/(app)/actions";
import type { LibrarySource } from "@/lib/library";
import type { MediaRange } from "@/lib/media-range";
import { forgetLocalFile, localMediaUnplayable, localMediaUrl, markLocalUnplayable, subscribeLocalMedia } from "@/lib/local-media";
import { createRefreshOnce, isTranscriptSettled } from "@/lib/transcript-live";
import type { OriginalState } from "@/lib/original-state";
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
 *
 * It is also where the player's two server-facing menu items are wired (10 Nov 2026), so `MediaReader` itself imports nothing that talks
 * to the server: Select Part is saved and forgotten with `setSourceRange`, and Delete asks for the Library's own confirm
 * (`DeleteSourceDialog`, unchanged) and runs the Library's own cascade (`deleteSource`). It is not a second, lighter delete. Afterwards
 * the reader lands in the Library, because the page they were on no longer has a subject.
 */
export function MediaReaderLive({
  sourceId,
  appliedRange = null,
  deleteSubject,
  video,
  ...reader
}: {
  /**
   * A video source's facts (10 Nov 2026): the thumbnail Grasp kept (signed), the size and length of the file the reader brought, and whether the
   * sound's listening copy is there. The video itself is never here: it is in `lib/local-media.ts`, in this tab, or nowhere.
   */
  video?: { poster: string | null; sizeBytes: number | null; copyState: OriginalState };
  sourceId: string;
  /** The range the source already has (`sources.range_start_ms`/`range_end_ms`), or null for the whole file. */
  appliedRange?: MediaRange | null;
  /** What the confirm names and lists, built the way the Library builds it. Without it the menu offers no Delete. */
  deleteSubject?: LibrarySource;
} & Omit<ComponentProps<typeof MediaReader>, "range" | "onDelete" | "video">) {
  const router = useRouter();
  // The reader's own file, if THIS tab has it. Server render and hydration both see none, so the thumbnail and its sentence are what
  // the first paint holds, and the picture arrives the moment the store says so.
  const localSrc = useSyncExternalStore(
    subscribeLocalMedia,
    () => (video ? localMediaUrl(sourceId) : null),
    () => null,
  );
  const cannotPlay = useSyncExternalStore(
    subscribeLocalMedia,
    () => (video ? localMediaUnplayable(sourceId) : false),
    () => false,
  );
  const [confirming, setConfirming] = useState(false);
  const range = useMemo(
    () => ({
      applied: appliedRange,
      // After a range is saved or forgotten the page is fetched again, so the panels beside the player (the scope picker above all) are
      // told in one request what is now being generated from. The range is the database's, and the page is where it is read.
      onApply: async (r: MediaRange) => {
        const saved = await setSourceRange(sourceId, r);
        if (saved.ok) router.refresh();
        return { ok: saved.ok };
      },
      onClear: async () => {
        const saved = await setSourceRange(sourceId, null);
        if (saved.ok) router.refresh();
        return { ok: saved.ok };
      },
    }),
    [sourceId, appliedRange, router],
  );
  const pending = Boolean(reader.pending);
  const refreshOnce = useMemo(() => createRefreshOnce(() => router.refresh()), [router]);

  // A new wait is a new chance to refresh once.
  useEffect(() => {
    refreshOnce.reset();
  }, [pending, refreshOnce]);

  // While the wait is on and the row cannot be read, the empty tabs say so instead of "Grasp is still writing this down".
  const [lost, setLost] = useState<LostReason | null>(null);
  const { refresh: refreshTranscript } = useWatchedRow<{ status: string }>({
    table: "transcripts",
    select: "status",
    filter: `source_id=eq.${sourceId}`,
    enabled: pending,
    isTerminal: (row) => isTranscriptSettled(row.status),
    onRow: refreshOnce.onRow,
    onError: (error) => setLost(lostFromError(error)),
    onRecover: () => setLost(null),
  });

  return (
    <>
      <MediaReader
        {...reader}
        video={
          video
            ? {
                poster: video.poster,
                localSrc,
                onLocalError: () => markLocalUnplayable(sourceId),
                missing: localSrc ? undefined : (
                  <VideoChooser
                    sourceId={sourceId}
                    sizeBytes={video.sizeBytes}
                    durationMs={reader.durationMs}
                    copyState={video.copyState}
                    cannotPlay={cannotPlay}
                  />
                ),
              }
            : undefined
        }
        range={range}
        onDelete={deleteSubject ? () => setConfirming(true) : undefined}
        waitLost={pending && lost ? <ConnectionLost reason={lost} thing={reader.noun} back="library" onRetry={refreshTranscript} /> : undefined}
      />
      {deleteSubject ? (
        <DeleteSourceDialog
          source={confirming ? deleteSubject : null}
          onCancel={() => setConfirming(false)}
          onConfirm={async (source) => {
            const result = await deleteSource(source.id);
            if (!result.ok) return result;
            forgetLocalFile(sourceId);
            setConfirming(false);
            router.push("/library");
            router.refresh();
            return result;
          }}
        />
      ) : null}
    </>
  );
}

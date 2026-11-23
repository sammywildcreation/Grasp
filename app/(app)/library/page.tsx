import { isFailed, isStuck } from "@/lib/stuck-source";
import { Icon } from "@/components/Icon";
import { LibraryList } from "@/components/LibraryList";
import { createClient } from "@/lib/supabase/server";
import { signThumbnails } from "@/lib/thumbnails";
import type { LibrarySource } from "@/lib/library";

export const dynamic = "force-dynamic";
export const metadata = { title: "Library — Grasp" };

/**
 * Library, from "Library — history list" (5631:7118).
 *
 * History, not folders: everything you have worked on, newest first. This is
 * the page that makes a source findable once it has fallen out of the
 * sidebar's five most recent — before it existed, a sixth upload put the first
 * one beyond the reach of the whole app.
 *
 * The whole list is fetched here and filtered in the browser. One round trip
 * beats one per keystroke for a reader on mobile data, and a library is tens
 * of rows. The cap below is where that stops being true.
 */
const MAX_ROWS = 500;

export default async function LibraryPage() {
  const supabase = await createClient();

  // One round trip: the activity chips come back embedded through the foreign
  // key. RLS scopes all three tables to the owner, so there is no user filter
  // here. `transcripts` is a presence check, not data — it is keyed to the
  // source rather than to an activity, so without it the delete confirm could
  // not name a transcript it was about to destroy.
  const { data } = await supabase
    .from("sources")
    .select(
      "id, kind, title, status, size_bytes, created_at, thumbnail_path, activities(kind), transcripts(source_id)",
    )
    .order("created_at", { ascending: false })
    .limit(MAX_ROWS);

  // PostgREST returns an object for a to-one embed and an array for to-many,
  // and which one a 1:1 gives back has moved between versions. Both are
  // handled rather than guessed at.
  const thumbnails = await signThumbnails(supabase, data ?? []);
  const sources: LibrarySource[] = (data ?? []).map(({ transcripts, thumbnail_path, status, ...row }) => ({
    ...row,
    // `pending` past two minutes: the row says so (lib/stuck-source.ts). Every source shows; nothing is hidden.
    stuck: isStuck(status, row.created_at),
    failed: isFailed(status),
    thumbnail_url: thumbnail_path ? (thumbnails.get(row.id) ?? null) : null,
    has_transcript: Array.isArray(transcripts)
      ? transcripts.length > 0
      : Boolean(transcripts),
  }));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-18 bg-bg-white-0">
      <header className="flex shrink-0 items-center gap-3.5 border-b border-stroke-soft-200 px-4 py-4 sm:px-6">
        <span className="flex size-9.5 shrink-0 items-center justify-center rounded-10 border border-stroke-soft-200 text-text-sub-600">
          <Icon name="archive" className="size-5" />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-onest-medium-lg text-text-strong-950">
            Library
          </h1>
          <p className="truncate text-ui-label text-text-sub-600">
            Everything you have worked on, newest first
          </p>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
        <LibraryList sources={sources} />
      </div>
    </div>
  );
}

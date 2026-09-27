import { Icon } from "@/components/Icon";
import { LibraryList } from "@/components/LibraryList";
import { createClient } from "@/lib/supabase/server";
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
  // key. RLS scopes both tables to the owner, so there is no user filter here.
  const { data } = await supabase
    .from("sources")
    .select("id, kind, title, size_bytes, created_at, activities(kind)")
    .order("created_at", { ascending: false })
    .limit(MAX_ROWS);

  const sources = (data ?? []) as LibrarySource[];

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

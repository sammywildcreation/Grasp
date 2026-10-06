"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { DeleteSourceDialog } from "./DeleteSourceDialog";
import { LibraryRow } from "./LibraryRow";
import { SegmentedControl } from "./SegmentedControl";
import { deleteSource } from "@/app/(app)/actions";
import {
  LIBRARY_TABS,
  filterSources,
  groupSourcesByDate,
  type LibrarySource,
  type LibraryTab,
} from "@/lib/library";

/**
 * The Library, from "Library — history list" (5631:7118), with its empty state
 * (5629:7007) and its no-results state (5629:7413).
 *
 * **Filtering and search run in the browser, on data the server already sent.**
 * A round trip per keystroke is the wrong shape for readers in Lagos on mobile
 * data, and a library is tens of rows, not thousands — the whole list is a few
 * KB. The server caps what it sends; when that cap is ever reached this has to
 * become a server query, and the cap is where that will show.
 *
 * Three things the frame draws are deliberately absent, each recorded as a
 * decision in CLAUDE.md: the storage meter, the Filter button, and the
 * grid/list toggle.
 */
export function LibraryList({
  sources,
  fixture = false,
}: {
  sources: LibrarySource[];
  /**
   * The style guide renders this list with made-up rows. Without this, its
   * Delete would call the real server action with an id that does not exist —
   * harmless today only because RLS refuses it. A gallery must not be able to
   * reach a destructive action at all.
   */
  fixture?: boolean;
}) {
  const [tab, setTab] = useState<LibraryTab>("all");
  const [query, setQuery] = useState("");
  // One dialog for the whole list rather than one per row: forty <dialog>
  // elements to show at most one of them is forty too many.
  const [pending, setPending] = useState<LibrarySource | null>(null);
  const router = useRouter();

  const groups = useMemo(
    () => groupSourcesByDate(filterSources(sources, tab, query)),
    [sources, tab, query],
  );

  const libraryIsEmpty = sources.length === 0;
  const nothingMatched = !libraryIsEmpty && groups.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {/* The filter row. Hidden entirely when the library is empty: tabs and a
          search over nothing are controls that cannot do anything. */}
      {!libraryIsEmpty ? (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <SegmentedControl
              label="Filter by kind"
              options={LIBRARY_TABS.map((t) => ({ ...t }))}
              value={tab}
              onChange={setTab}
            />
          </div>

          <label className="flex h-9 w-full items-center gap-2.5 rounded-10 border border-stroke-soft-200 bg-bg-white-0 px-2.5 lg:w-75">
            <Icon name="search-01" className="size-5 shrink-0 text-text-soft-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              aria-label="Search your library"
              className="min-w-0 flex-1 bg-transparent text-ui-label text-text-strong-950 outline-none placeholder:text-text-soft-400"
            />
          </label>
        </div>
      ) : null}

      {libraryIsEmpty ? (
        <EmptyState
          title="Nothing in your library yet"
          body="Every document, recording, video and link you bring into Grasp shows up here, newest first."
          action={
            <Link
              href="/upload"
              className="flex h-10.5 items-center justify-center rounded-12 bg-fill-primary px-4 text-ui-label text-text-on-primary transition-colors hover:bg-hover-primary"
            >
              Add your first source
            </Link>
          }
        />
      ) : nothingMatched ? (
        <EmptyState
          title={`No sources match “${query.trim()}”`}
          body="Nothing in your library uses that word. Try a shorter search, or clear the filters above."
          action={
            <Button
              variant="primary"
              onClick={() => {
                setQuery("");
                setTab("all");
              }}
            >
              Clear search
            </Button>
          }
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto">
          {groups.map((group) => (
            <section key={group.label} className="flex flex-col gap-2.5">
              <h2 className="text-caption text-text-soft-400">{group.label}</h2>
              <div className="flex flex-col gap-1">
                {group.sources.map((source) => (
                  <LibraryRow
                    key={source.id}
                    source={source}
                    onDelete={setPending}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <DeleteSourceDialog
        source={pending}
        onCancel={() => setPending(null)}
        onConfirm={async (source) => {
          if (fixture) {
            return { ok: false, error: "Nothing is wired up here — this is the style guide." };
          }
          const result = await deleteSource(source.id);
          if (!result.ok) return result;
          // The list is filtered in the browser over what the server sent, so
          // the row only goes once the server has been asked again.
          setPending(null);
          router.refresh();
          return result;
        }}
      />
    </div>
  );
}

/** Both states are the same shape: a tile, two lines, one action. */
function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-20 text-center">
      <span className="flex size-12 items-center justify-center rounded-12 bg-bg-weak-50 text-text-soft-400">
        <Icon name="archive" className="size-6" />
      </span>
      <div className="flex max-w-100 flex-col gap-2">
        <h2 className="text-onest-medium-lg text-text-strong-950">{title}</h2>
        <p className="text-body text-text-sub-600">{body}</p>
      </div>
      {action}
    </div>
  );
}

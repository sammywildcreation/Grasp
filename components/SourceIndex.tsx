"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import {
  INDEX_LABEL,
  INDEX_NOTE,
  activeEntry,
  buildIndex,
} from "@/lib/outline";
import type { PageText } from "@/lib/search";
import { scrollToSourceHeading, type SourceView } from "@/lib/source-view";

/**
 * The document's contents, and an honest label for where they came from.
 *
 * **A real outline and an inferred one must not look the same.** The PDF's own
 * bookmarks are the author's structure; headings recovered from the text are
 * our best guess, and the rule that finds them is deliberately tight — it
 * misses single-word headings like "Introduction" rather than risk promoting a
 * sentence. So the panel is headed "Contents" or "Headings" or "Pages", and
 * the inferred cases carry the caveat underneath. A reader who cannot find a
 * section needs to know whether the document lacks it or whether Grasp did.
 *
 * **Entries land on the section, not on the page it starts on.** An index that
 * scrolls to the top of page 14 when the heading is halfway down it is a list
 * of page numbers wearing a section's name. See `scrollToSourceHeading`, which
 * reuses the search highlighter's matcher to find the heading itself.
 */
export function SourceIndex({
  outline,
  pages,
  currentPage,
  view,
  onNavigate,
}: {
  /** `sources.outline`, straight from jsonb and therefore unknown. */
  outline: unknown;
  pages: PageText[];
  currentPage: number | null;
  /** Which view is on screen — the two have different page elements. */
  view: SourceView;
  /** Lets a container close itself when an entry is chosen. */
  onNavigate?: () => void;
}) {
  const index = useMemo(() => buildIndex(outline, pages), [outline, pages]);
  const active = activeEntry(index.entries, currentPage);
  const openable = useMemo(() => new Set(pages.map((p) => p.page)), [pages]);
  const list = useRef<HTMLUListElement>(null);

  // Bring the entry the reader is inside into view, inside the list only —
  // `block: "nearest"` cannot scroll the page, which is the point. Opening the
  // index must never move the document behind it.
  useEffect(() => {
    if (active < 0) return;
    list.current
      ?.querySelector(`[data-entry="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const note = INDEX_NOTE[index.kind];

  return (
    <div className="flex max-h-[min(70vh,28rem)] w-[min(20rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-14 border border-stroke-soft-200 bg-bg-white-0 shadow-[0_12px_24px_-8px_rgba(0,0,0,0.18)]">
      <div className="shrink-0 border-b border-stroke-soft-200 px-3.5 py-2.5">
        <p className="text-ui-label text-text-strong-950">
          {INDEX_LABEL[index.kind]}
        </p>
        {note ? (
          <p className="mt-0.5 text-caption text-text-sub-600">{note}</p>
        ) : null}
      </div>

      {index.entries.length === 0 ? null : (
      <ul ref={list} className="min-h-0 flex-1 overflow-y-auto p-1">
        {index.entries.map((entry, i) => {
          const indent = { paddingInlineStart: `${0.625 + entry.level * 0.875}rem` };
          // An entry whose page has no row has nothing to open (an empty page). It is shown, because it is the author's structure, but NOT as a control: a tappable
          // line that does nothing is the silence this product keeps removing.
          if (!openable.has(entry.page)) {
            return (
              <li key={`${entry.page}-${entry.title}-${i}`} data-entry={i}>
                <p style={indent} className="flex w-full items-baseline gap-3 py-1.5 pe-2.5 text-ui-label text-text-sub-600">
                  <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                </p>
              </li>
            );
          }
          return (
          <li key={`${entry.page}-${entry.title}-${i}`} data-entry={i}>
            <button
              type="button"
              aria-current={i === active ? "true" : undefined}
              onClick={() => {
                scrollToSourceHeading(view, entry.page, entry.title);
                onNavigate?.();
              }}
              // Nested entries are indented, never given a different weight:
              // depth in a contents list is position, not emphasis.
              style={indent}
              className={`flex w-full items-baseline gap-3 rounded-6 py-1.5 pe-2.5 text-left transition-colors hover:bg-hover-weak ${
                i === active
                  ? "bg-bg-weak-50 text-text-strong-950"
                  : "text-text-sub-600"
              }`}
            >
              <span className="min-w-0 flex-1 truncate text-ui-label">
                {entry.title}
              </span>
            </button>
          </li>
          );
        })}
      </ul>
      )}
    </div>
  );
}

/**
 * The index behind its trigger, from 380:15215: `menu-02` + "Index" +
 * `arrow-down-double`, in the reader's left pill.
 *
 * **It opens upward.** The trigger hangs off a bar floating near the bottom of
 * the reading pane, so a panel dropping downward would open off the bottom of
 * the screen. The `arrow-down-double` is the affordance for that, which is
 * also why the trigger's icon is `menu-02` and not the library glyph the first
 * build used — that was the specific thing this rework exists to fix.
 *
 * **Desktop only.** The mobile bar (5727:3802) has no index; it carries the
 * view toggle, Read Aloud, search and a page readout, and nothing else.
 *
 * Escape and a click outside close it, for the same reason the Library row's
 * menu does: a menu that only closes by choosing something gets chosen from by
 * accident.
 */
export function SourceIndexMenu(props: {
  outline: unknown;
  pages: PageText[];
  currentPage: number | null;
  view: SourceView;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex shrink-0 items-center gap-2 rounded-8 text-ui-label text-text-strong-950 transition-colors hover:text-text-sub-600"
      >
        <Icon name="menu-02" className="size-5 text-text-sub-600" />
        Index
        <Icon name="arrow-down-double" className="size-3.5 text-text-sub-600" />
      </button>

      {open ? (
        // Upward, always: the bar it hangs off floats near the bottom of the
        // reading pane, so downward opens off the screen.
        <div className="absolute start-0 bottom-full z-40 mb-2">
          <SourceIndex {...props} onNavigate={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

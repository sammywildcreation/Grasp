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
import { scrollToSourcePage } from "@/lib/source-view";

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
 * Navigation is `scrollToSourcePage` and nothing else — the same call a page
 * chip and a search hit make, so the index works in whichever view is being
 * read without knowing which one that is.
 */
export function SourceIndex({
  outline,
  pages,
  currentPage,
  onNavigate,
}: {
  /** `sources.outline`, straight from jsonb and therefore unknown. */
  outline: unknown;
  pages: PageText[];
  currentPage: number | null;
  /** Lets a container close itself when an entry is chosen. */
  onNavigate?: () => void;
}) {
  const index = useMemo(() => buildIndex(outline, pages), [outline, pages]);
  const active = activeEntry(index.entries, currentPage);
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
          <p className="mt-0.5 text-caption text-text-soft-400">{note}</p>
        ) : null}
      </div>

      <ul ref={list} className="min-h-0 flex-1 overflow-y-auto p-1">
        {index.entries.map((entry, i) => (
          <li key={`${entry.page}-${entry.title}-${i}`} data-entry={i}>
            <button
              type="button"
              aria-current={i === active ? "true" : undefined}
              onClick={() => {
                scrollToSourcePage(entry.page);
                onNavigate?.();
              }}
              // Nested entries are indented, never given a different weight:
              // depth in a contents list is position, not emphasis.
              style={{ paddingInlineStart: `${0.625 + entry.level * 0.875}rem` }}
              className={`flex w-full items-baseline gap-3 rounded-6 py-1.5 pe-2.5 text-left transition-colors hover:bg-hover-weak ${
                i === active
                  ? "bg-bg-weak-50 text-text-strong-950"
                  : "text-text-sub-600"
              }`}
            >
              <span className="min-w-0 flex-1 truncate text-ui-label">
                {entry.title}
              </span>
              <span className="shrink-0 text-caption tabular-nums text-text-soft-400">
                {entry.page}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The index behind a trigger: a labelled button at `lg` and up, and an entry
 * in the reader's `⋮` menu below that, which is where CLAUDE.md puts it.
 *
 * Both open the same panel. Escape and a click outside close it, for the same
 * reason the Library row's menu does: a menu that only closes by choosing
 * something gets chosen from by accident.
 */
export function SourceIndexMenu(props: {
  outline: unknown;
  pages: PageText[];
  currentPage: number | null;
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
        aria-label="Index"
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-10 text-text-sub-600 transition-colors hover:bg-hover-weak lg:size-8"
      >
        <Icon name="more-vertical" className="size-5 lg:hidden" />
        <Icon name="archive" className="hidden size-5 lg:block" />
      </button>

      {open ? (
        // Above on mobile, where the toolbar is at the bottom of the screen;
        // below on desktop, where it is at the top.
        <div className="absolute end-0 bottom-full z-40 mb-2 lg:top-full lg:bottom-auto lg:mt-2 lg:mb-0">
          <SourceIndex {...props} onNavigate={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

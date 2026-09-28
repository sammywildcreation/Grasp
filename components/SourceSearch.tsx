"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import {
  FIND_CURRENT_HIGHLIGHT,
  FIND_HIGHLIGHT,
  canHighlight,
  clearHighlights,
  paint,
  rangesFor,
} from "@/lib/highlight";
import { findMatches, type Match, type PageText } from "@/lib/search";
import { scrollToSourcePage, sourcePageId, type SourceView } from "@/lib/source-view";

/**
 * Find a phrase in the source you are reading.
 *
 * The frames name a search in the reader toolbar and do not draw one, so the
 * treatment is a build-time decision like the Document/Text toggle beside it.
 *
 * **Matching happens against the raw page text, highlighting against the
 * rendered text, and the two are not the same string.** The Text view went
 * through `parsePageText`; the Document view is pdf.js's own extraction split
 * into spans. So a hit is found in the data, and then *re-found* on screen by
 * its string — see lib/highlight.ts, which read-aloud reuses.
 *
 * **A hit on a page that is not rendered cannot be painted yet.** The PDF
 * virtualises: scrolling to page 30 mounts it, and its text layer arrives a
 * moment later. So painting retries while the page settles rather than
 * assuming the DOM is ready, and gives up quietly rather than spinning.
 */

/** How long to keep trying to paint after a jump, in animation frames. */
const PAINT_ATTEMPTS = 40;

export function SourceSearch({
  pages,
  view,
  onOpenChange,
}: {
  pages: PageText[];
  /** Which view is on screen — the two have different page elements. */
  view: SourceView;
  /**
   * Searching is a mode: while it is on, the toolbar gives it the room. The
   * alternative was a field competing with the title, the page jump and the
   * view toggle for a pane that narrows the moment the summary panel opens —
   * at which point it either overflowed or collapsed to something you could
   * not type in.
   */
  onOpenChange?: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const frame = useRef(0);

  const matches = useMemo(
    () => (query.trim() ? findMatches(pages, query) : []),
    [pages, query],
  );

  const needle = useMemo(() => {
    const m = matches[index];
    if (!m) return "";
    const page = pages.find((p) => p.page === m.page);
    return page ? page.text.slice(m.start, m.end) : "";
  }, [matches, index, pages]);

  const current: Match | undefined = matches[index];

  /**
   * Which occurrence on its own page the current hit is.
   *
   * `rangesFor` finds every occurrence on the page, in order; the hit being
   * stepped to is not necessarily the first. Without this, searching a word
   * that appears three times on page 4 marked the first one as current
   * however many times you pressed Next — the count went up and the highlight
   * never moved.
   */
  const occurrence = useMemo(() => {
    if (!current) return 0;
    return matches
      .filter((m) => m.page === current.page)
      .findIndex((m) => m.start === current.start);
  }, [matches, current]);

  // Paint the hits on whichever page is on screen. Retried because the PDF's
  // text layer for a freshly scrolled-to page does not exist yet.
  const repaint = useCallback(
    (match: Match | undefined, text: string, nth: number) => {
      cancelAnimationFrame(frame.current);
      if (!match || !text) {
        clearHighlights();
        return;
      }

      let attempts = 0;
      const attempt = () => {
        const host = document.getElementById(sourcePageId(view, match.page));
        // offsetParent is null inside the hidden view, and null while the PDF
        // page is still being laid out.
        if (host && host.offsetParent !== null) {
          const ranges = rangesFor(host, text);
          if (ranges.length > 0) {
            // Whitespace tolerance means the rendered count can differ from
            // the raw one, so the index is clamped rather than trusted.
            const pick = Math.min(Math.max(nth, 0), ranges.length - 1);
            // Every other hit on the page dimmed, the one you are on marked.
            paint(
              FIND_HIGHLIGHT,
              ranges.filter((_, i) => i !== pick),
            );
            paint(FIND_CURRENT_HIGHLIGHT, [ranges[pick]]);
            return;
          }
        }
        if (++attempts < PAINT_ATTEMPTS) frame.current = requestAnimationFrame(attempt);
        else clearHighlights();
      };
      attempt();
    },
    [view],
  );

  // Go to the current hit whenever it changes.
  useEffect(() => {
    if (!current) {
      clearHighlights();
      return;
    }
    scrollToSourcePage(current.page);
    repaint(current, needle, occurrence);
  }, [current, needle, occurrence, repaint]);

  useEffect(() => () => clearHighlights(), []);

  const step = (by: number) => {
    if (matches.length === 0) return;
    setIndex((i) => (i + by + matches.length) % matches.length);
  };

  function close() {
    setOpen(false);
    onOpenChange?.(false);
    setQuery("");
    setIndex(0);
    clearHighlights();
  }

  if (!open) {
    return (
      <button
        type="button"
        aria-label="Search this source"
        onClick={() => {
          setOpen(true);
          onOpenChange?.(true);
          requestAnimationFrame(() => input.current?.focus());
        }}
        className="flex size-11 shrink-0 items-center justify-center rounded-10 text-text-sub-600 transition-colors hover:bg-hover-weak hover:text-text-strong-950 lg:size-6"
      >
        <Icon name="search-01" className="size-5 lg:size-6" />
      </button>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <label className="flex h-8 min-w-28 flex-1 items-center gap-2 rounded-10 border border-stroke-soft-200 bg-bg-white-0 px-2.5 sm:min-w-36 lg:max-w-56">
        <Icon name="search-01" className="size-4 shrink-0 text-text-soft-400" />
        <input
          ref={input}
          type="search"
          value={query}
          placeholder="Find in this source"
          aria-label="Find in this source"
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              step(e.shiftKey ? -1 : 1);
            }
            if (e.key === "Escape") {
              e.preventDefault();
              close();
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-ui-label text-text-strong-950 outline-none placeholder:text-text-soft-400 [&::-webkit-search-cancel-button]:hidden"
        />
      </label>

      {/* The count is the honest part: it says how many there are, and says
          plainly when there are none rather than leaving an empty field. */}
      <span
        aria-live="polite"
        className="shrink-0 whitespace-nowrap text-caption tabular-nums text-text-sub-600"
      >
        {query.trim() === ""
          ? ""
          : matches.length === 0
            ? "No matches"
            : `${index + 1} of ${matches.length}`}
      </span>

      {/* arrow-left turned, not arrow-down-double: that glyph is a chevron
          up above a chevron down, so rotating it 180 degrees produces an
          identical image and Previous and Next were indistinguishable. */}
      <button
        type="button"
        aria-label="Previous match"
        disabled={matches.length === 0}
        onClick={() => step(-1)}
        className="flex size-8 shrink-0 items-center justify-center rounded-10 text-text-sub-600 transition-colors enabled:hover:bg-hover-weak disabled:text-text-soft-400"
      >
        <Icon name="arrow-left" className="size-4 rotate-90" />
      </button>
      <button
        type="button"
        aria-label="Next match"
        disabled={matches.length === 0}
        onClick={() => step(1)}
        className="flex size-8 shrink-0 items-center justify-center rounded-10 text-text-sub-600 transition-colors enabled:hover:bg-hover-weak disabled:text-text-soft-400"
      >
        <Icon name="arrow-left" className="size-4 -rotate-90" />
      </button>
      <button
        type="button"
        aria-label="Close search"
        onClick={close}
        className="flex size-8 shrink-0 items-center justify-center rounded-10 text-text-sub-600 transition-colors hover:bg-hover-weak"
      >
        <Icon name="arrow-left" className="size-4" />
      </button>
    </div>
  );
}

/** True when this browser will actually mark the hits it scrolls to. */
export { canHighlight };

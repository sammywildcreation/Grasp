"use client";

import { useEffect, useMemo, type RefObject } from "react";
import {
  READ_HIGHLIGHT,
  READ_WORD_HIGHLIGHT,
  clearReading,
  collectText,
  matchOffsets,
  paint,
  rangeFor,
} from "@/lib/highlight";
import {
  READ_FOLLOW_EVENT,
  STATUS_PILL_ROOM,
  alignedWordSpans,
  occurrenceOf,
  readingUnits,
  unitAtOffset,
  wordIndexAt,
  type ReadingUnit,
} from "@/lib/reading";
import type { PageText } from "@/lib/search";
import { sourcePageId, type SourceView } from "@/lib/source-view";
import { webSpeaker } from "@/lib/speech-web";

/**
 * The text highlighting as it is read.
 *
 * **It renders nothing.** Everything happens in one effect, subscribed to the
 * speaker directly, because a word boundary fires about three times a second
 * and a component that re-rendered on each one would re-render the whole
 * source page with it. The speaker notifies without replacing its state
 * object, so the control bar and the toolbar button bail out on Object.is and
 * only this does any work — see the `getOffset` note in lib/speech.ts.
 *
 * Three things it has to get right:
 *
 * **The sentence is located once, the word is arithmetic.** Finding a sentence
 * on screen means re-finding it by its string, which means walking the page's
 * text nodes — far too much to do per word. So the sentence's rendered window
 * is cached, and each word is found inside that window by aligning the two
 * word lists. If they disagree about how many words there are, the word mark
 * is dropped and the band stands alone: a highlight that drifts out of sync is
 * worse than one that is coarse and right.
 *
 * **A page that is not rendered has nothing to paint on.** The PDF virtualises,
 * so the page being spoken may exist as an empty box. That clears the mark
 * rather than stranding it on whatever page was last painted — a highlight
 * sitting on page 3 while page 14 is read is a lie about where the voice is.
 * While following, the page is scrolled into view, which mounts it, and the
 * locate is retried for a few frames while its text layer arrives.
 *
 * **Following stops on intent, not on scroll.** Watching scroll position
 * cannot tell our own smooth scroll from the reader's and would switch itself
 * off every sentence. A wheel, a touch drag, a paging key or a grab of the
 * scrollbar is unambiguous — it is the reader reading ahead, and nothing
 * should fight that. It comes back only when they ask to be taken somewhere:
 * pressing Read Aloud, or dragging the scrubber.
 */

/** How long to keep trying to locate a sentence after landing on its page. */
const LOCATE_ATTEMPTS = 40;

/** Keys that scroll. Pressing one is the reader taking over. */
const PAGING_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

/** A sentence found on screen, and the window it occupies in that page's text. */
type LocatedUnit = {
  unit: number;
  host: HTMLElement;
  text: string;
  nodes: Text[];
  lengths: number[];
  /** Line-end offsets into `text`; see `collectText`. */
  breaks: number[];
  start: number;
  end: number;
};

/** The nearest thing that reads as a paragraph, for the ink promotion. */
function blockOf(node: Node, within: Element): HTMLElement | null {
  let el: HTMLElement | null =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement;

  while (el && el !== within) {
    if (/^(P|LI|H1|H2|H3|H4|H5|H6|BLOCKQUOTE)$/.test(el.tagName)) return el;
    el = el.parentElement;
  }
  return null;
}

export function ReadingHighlight({
  pages,
  view,
  scroller,
}: {
  pages: PageText[];
  /** Which view is on screen — the two have different page elements. */
  view: SourceView;
  /** The pane the document scrolls inside, so follow mode can move it. */
  scroller: RefObject<HTMLElement | null>;
}) {
  const units = useMemo(() => readingUnits(pages), [pages]);
  const byPage = useMemo(
    () => new Map(pages.map((p) => [p.page, p.text])),
    [pages],
  );

  useEffect(() => {
    const pane = scroller.current;

    let frame = 0;
    let following = true;
    let previous = webSpeaker.getState().status;
    let located: LocatedUnit | null = null;
    let block: HTMLElement | null = null;

    const stopRetry = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    // The promotion is an attribute rather than a class so the rule that reads
    // it can live unlayered in globals.css and beat the utility on the element.
    const promote = (next: HTMLElement | null) => {
      if (block === next) return;
      block?.removeAttribute("data-reading-block");
      block = next;
      block?.setAttribute("data-reading-block", "");
    };

    const clear = () => {
      stopRetry();
      located = null;
      promote(null);
      // Belt and braces. `promote` takes the attribute off the element it is
      // holding, and that element can be replaced out from under it — a PDF
      // page re-rendering, a view switching. One left behind would leave a
      // paragraph promoted for the rest of the session with nothing tracking
      // it. Scoped to this pane, because the style guide renders two of these
      // and neither should reach into the other's document.
      for (const el of pane?.querySelectorAll("[data-reading-block]") ?? []) {
        el.removeAttribute("data-reading-block");
      }
      clearReading();
    };

    const reduced = () =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /** The line a page lands on — the same one a page chip scrolls to. */
    const readingLine = (el: Element) =>
      parseFloat(
        getComputedStyle(el).getPropertyValue("--source-header-h"),
      ) || 0;

    const follow = (range: Range) => {
      if (!pane) return;
      const rect = range.getBoundingClientRect();
      // A range inside a hidden or unrendered subtree has no box. Scrolling to
      // 0 would throw the reader to the top of the document.
      if (rect.width === 0 && rect.height === 0) return;

      const box = pane.getBoundingClientRect();
      const margin = readingLine(pane);
      // Room under the chrome for the status pill pinned there, so the
      // sentence being followed is never the one it sits over.
      const room = margin + STATUS_PILL_ROOM;
      const line = box.top + room;
      if (rect.top >= line && rect.bottom <= box.bottom - 24) return;

      pane.scrollTo({
        top: pane.scrollTop + (rect.top - box.top) - room,
        behavior: reduced() ? "auto" : "smooth",
      });
    };

    /** Put the page on screen so the virtualiser mounts its text layer. */
    const reveal = (unit: ReadingUnit) => {
      const host = document.getElementById(sourcePageId(view, unit.page));
      // Instant: a smooth scroll would still be travelling when the retry
      // budget ran out, and this only happens after a jump.
      if (host && host.offsetParent !== null) {
        host.scrollIntoView({ behavior: "auto", block: "start" });
      }
    };

    /** Find a sentence on screen. False while its page is not ready. */
    const locate = (index: number): boolean => {
      const unit = units[index];
      if (!unit) return false;

      const host = document.getElementById(sourcePageId(view, unit.page));
      // offsetParent is null inside the hidden view, and while a PDF page is
      // still being laid out.
      if (!host || host.offsetParent === null) return false;

      const { text, nodes, lengths, breaks } = collectText(host);
      const spans = matchOffsets(text, unit.text);
      if (spans.length === 0) return false;

      // Which copy of it: a sentence is not guaranteed unique on its page.
      // Whitespace tolerance means the rendered count can differ from the raw
      // one, so the index is clamped rather than trusted — the same clamp
      // search makes.
      const raw = byPage.get(unit.page) ?? "";
      const nth = Math.min(
        occurrenceOf(raw, unit.text, unit.pageStart),
        spans.length - 1,
      );
      const [start, end] = spans[nth];

      located = { unit: index, host, text, nodes, lengths, breaks, start, end };
      return true;
    };

    /** The word being spoken, inside the sentence already located. */
    const wordRange = (unit: ReadingUnit, offset: number): Range | null => {
      if (!located) return null;
      const spans = alignedWordSpans(
        unit.text,
        located.text.slice(located.start, located.end),
        located.breaks.map((b) => b - located!.start),
      );
      // The word lists disagree — pdf.js welded two words together. Fall back
      // to the band rather than mark a word one along from the right one.
      if (!spans) return null;

      const span = spans[wordIndexAt(unit.text, offset - unit.start)];
      if (!span) return null;

      return rangeFor(
        located.nodes,
        located.lengths,
        located.start + span[0],
        located.start + span[1],
      );
    };

    const render = () => {
      if (!located) return;
      const unit = units[located.unit];
      if (!unit) return;

      const sentence = rangeFor(
        located.nodes,
        located.lengths,
        located.start,
        located.end,
      );
      if (!sentence) {
        clear();
        return;
      }

      paint(READ_HIGHLIGHT, [sentence]);
      // Text view only: the Document view's text layer is transparent glyphs
      // over a canvas, so there is no ink of ours there to promote.
      promote(
        view === "text" ? blockOf(sentence.startContainer, located.host) : null,
      );

      const word = webSpeaker.hasWordOffset()
        ? wordRange(unit, webSpeaker.getOffset())
        : null;
      paint(READ_WORD_HIGHLIGHT, word ? [word] : []);

      if (following) follow(word ?? sentence);
    };

    const update = () => {
      const status = webSpeaker.getState().status;

      if (status === "idle") {
        if (previous !== "idle") clear();
        previous = status;
        // The next start follows again, whether it was a stop or the end.
        following = true;
        return;
      }
      // Starting from idle is the reader asking to be taken along. Resuming
      // from a pause is not: they may have paused to read ahead.
      if (previous === "idle") following = true;
      previous = status;

      const index = unitAtOffset(units, webSpeaker.getOffset());
      if (index < 0) return;

      const live = located?.nodes[0]?.isConnected ?? false;
      if (located && located.unit === index && live) {
        render();
        return;
      }

      stopRetry();
      let attempts = 0;
      const attempt = () => {
        frame = 0;
        // Re-read the position each attempt: the voice does not wait for a
        // page to mount, and painting the sentence it has already left would
        // be a highlight that is merely behind rather than absent.
        const now = unitAtOffset(units, webSpeaker.getOffset());
        if (now < 0) return;

        if (locate(now)) {
          render();
          return;
        }
        if (attempts === 0 && following) reveal(units[now]);
        if (++attempts < LOCATE_ATTEMPTS) {
          frame = requestAnimationFrame(attempt);
        } else {
          clear();
        }
      };
      attempt();
    };

    const stopFollowing = () => {
      following = false;
    };
    const resumeFollowing = () => {
      following = true;
    };

    const onKey = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null;
      // Typing in the search field is not reading ahead.
      if (
        el &&
        (el.isContentEditable ||
          el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT")
      ) {
        return;
      }
      if (PAGING_KEYS.has(event.key)) stopFollowing();
    };

    const unsubscribe = webSpeaker.subscribe(update);
    update();

    pane?.addEventListener("wheel", stopFollowing, { passive: true });
    pane?.addEventListener("touchmove", stopFollowing, { passive: true });
    // A grab of the scrollbar, which fires no wheel and no touch.
    pane?.addEventListener("mousedown", stopFollowing);
    document.addEventListener("keydown", onKey);
    window.addEventListener(READ_FOLLOW_EVENT, resumeFollowing);

    return () => {
      unsubscribe();
      pane?.removeEventListener("wheel", stopFollowing);
      pane?.removeEventListener("touchmove", stopFollowing);
      pane?.removeEventListener("mousedown", stopFollowing);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(READ_FOLLOW_EVENT, resumeFollowing);
      clear();
    };
  }, [units, byPage, view, scroller]);

  return null;
}

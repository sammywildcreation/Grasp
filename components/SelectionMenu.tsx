"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type RefObject,
} from "react";
import { Toast } from "./Toast";
import { collectText } from "@/lib/highlight";
import { READ_FOLLOW_EVENT } from "@/lib/reading";
import { spokenRange, type SelectionSide } from "@/lib/selection";
import { selectionCapture } from "@/lib/selection-capture";
import type { PageText } from "@/lib/search";
import { serverSpeechState, webSpeaker } from "@/lib/speech-web";

/**
 * The menu that appears over a selection, from "Selection menu" (5636:7362 /
 * 5644:16734): Read from here, Read selection, Copy.
 *
 * **Three items, not the frame's four.** "Ask about this" was dropped for good
 * (Sam, 19 Nov 2026: asking is not being built). If asking ever returns it is narrower,
 * select a passage and ask about THAT, which is what this menu would carry; nothing here
 * is built towards it.
 *
 * **It appears on any selection, whether or not a read is running.** The bar
 * stays because reading has not stopped, and choosing either read item restarts
 * from the new point. Both are real states, not a drawing shortcut.
 *
 * **Copy says "Copied"** in the existing Toast, bottom-centre, for two seconds,
 * and only when the copy happened. Where the toast goes and how long it stays
 * are not drawn; they are the build's.
 *
 * **The read items are hidden, not disabled, when the selection cannot be
 * placed.** See lib/selection.ts: if the ends cannot be found in the stored
 * text, starting to read from "somewhere near" is a wrong place presented as a
 * right one. Copy needs no placement and always works.
 *
 * Ground is `bg/strong-950` with `text/white-0` ink and `fill/primary` on the
 * lead item — all semantic, so the pair inverts together. In light the menu is
 * dark; **in dark it is light**, which is the same behaviour as the toast and
 * is what those tokens do. Both frames use the same tokens, so they agree.
 *
 * Type is `onest-medium-xs` (14/20). The frame draws 13/18, which is not a step
 * in the ramp; the four sizes under 18 are 14, 12, 12 and 10.
 *
 * Rendered inside the reading pane, after the pages, rather than portalled to
 * the body: Tab begins from the selection, and a menu at the end of the body is
 * a long way from there. `position: fixed` is not clipped by the pane.
 */

// Text colour is per item, not here: a variant owns its ground AND its ink, and
// two text-* utilities on one element resolve by stylesheet order.
const ITEM =
  "rounded-8 px-[11px] py-[7px] text-onest-medium-xs whitespace-nowrap transition-colors";

/** The drawn gap between the first line of the selection and the menu. */
const GAP = 8;

/** How long "Copied" stays. Not drawn; long enough to read two words. */
const TOAST_MS = 2000;

/** Below `lg` the phone's own selection menu is drawn over ours; the toolbar takes over. */
function isPhone(): boolean {
  return !window.matchMedia("(min-width: 1024px)").matches;
}

/** How long selectionchange must be quiet before a selection is placed. Untuned. */
const CAPTURE_DEBOUNCE_MS = 150;

/** Where the first line of the selection is, in viewport pixels. */
type Anchor = { left: number; top: number; bottom: number };

/** The menu itself. Separate so the style guide can show it without a selection. */
export function SelectionMenuView({
  canRead,
  speechSupported,
  onReadFromHere,
  onReadSelection,
  onCopy,
  style,
  menuRef,
  className = "",
}: {
  /** False when the selection could not be placed in the text. */
  canRead: boolean;
  speechSupported: boolean;
  onReadFromHere: () => void;
  onReadSelection: () => void;
  onCopy: () => void;
  style?: CSSProperties;
  menuRef?: RefObject<HTMLDivElement | null>;
  className?: string;
}) {
  const noSpeech = "This browser has no speech engine";

  return (
    <div
      ref={menuRef}
      style={style}
      // Keeps the selection: a button takes focus on mousedown, and focus
      // moving off the document collapses it before the click lands.
      onMouseDown={(e) => e.preventDefault()}
      className={`z-50 flex select-none items-center gap-0.5 rounded-12 bg-bg-strong-950 p-1.5 shadow-[0_10px_28px_-8px_rgba(0,0,0,0.22)] ${className}`}
    >
      {canRead ? (
        <>
          <button
            type="button"
            disabled={!speechSupported}
            title={speechSupported ? undefined : noSpeech}
            onClick={onReadFromHere}
            className={`${ITEM} bg-fill-primary text-text-on-primary hover:bg-hover-primary disabled:cursor-not-allowed disabled:opacity-60`}
          >
            Read from here
          </button>
          <button
            type="button"
            disabled={!speechSupported}
            title={speechSupported ? undefined : noSpeech}
            onClick={onReadSelection}
            className={`${ITEM} text-text-white-0 hover:bg-hover-strong disabled:cursor-not-allowed disabled:opacity-60`}
          >
            Read selection
          </button>
        </>
      ) : null}
      <button
        type="button"
        onClick={onCopy}
        className={`${ITEM} text-text-white-0 hover:bg-hover-strong`}
      >
        Copy
      </button>
    </div>
  );
}

/** Pages on screen, in document order. The hidden view reports no offsetParent. */
function visibleHosts(pane: Element): HTMLElement[] {
  return [...pane.querySelectorAll<HTMLElement>("[data-page]")].filter(
    (el) => el.offsetParent !== null && Number(el.dataset.page) > 0,
  );
}

/**
 * A selection as the page showed it: for one page, the text it rendered and
 * where in that text the selection starts and ends.
 *
 * `Range.toString()` over the host's own contents is the length of exactly the
 * text `collectText` concatenates, which is what the highlighter's offsets are
 * measured in — so these two agree with `locate` in ReadingHighlight.
 */
function sidesOf(
  pane: Element,
  range: Range,
): { start: SelectionSide; end: SelectionSide } | null {
  const hosts = visibleHosts(pane).filter((h) => range.intersectsNode(h));
  if (hosts.length === 0) return null;

  /** The part of a page the selection covers, or null if it is only a label. */
  const cover = (host: HTMLElement) => {
    const { text } = collectText(host);
    const label = host.querySelector("[data-page-label]");

    const length = (end: (r: Range) => void) => {
      const r = document.createRange();
      r.selectNodeContents(host);
      end(r);
      return r.toString().length;
    };

    // A page's label is welded to the first word of its text with no separator
    // ("Page 3Impact"), so a selection that touches it has to be clamped out of
    // it rather than searched for. Skipping words would skip a real one.
    const contentStart = label ? length((r) => r.setEndAfter(label)) : 0;
    const labelStart = label ? length((r) => r.setEndBefore(label)) : 0;

    let from = 0;
    if (host.contains(range.startContainer)) {
      from = length((r) => r.setEnd(range.startContainer, range.startOffset));
      if (label?.contains(range.startContainer)) from = contentStart;
    }
    from = Math.max(from, contentStart);

    let to = text.length;
    if (host.contains(range.endContainer)) {
      to = length((r) => r.setEnd(range.endContainer, range.endOffset));
      if (label?.contains(range.endContainer)) to = labelStart;
    }

    if (text.slice(from, to).trim() === "") return null;
    return {
      side: { page: Number(host.dataset.page), rendered: text },
      from,
      to,
    };
  };

  let first: ReturnType<typeof cover> = null;
  for (let i = 0; i < hosts.length && !first; i++) first = cover(hosts[i]);
  let last: ReturnType<typeof cover> = null;
  for (let i = hosts.length - 1; i >= 0 && !last; i--) last = cover(hosts[i]);
  if (!first || !last) return null;

  return {
    start: { ...first.side, offset: first.from },
    end: { ...last.side, offset: last.to },
  };
}

/** The offsets this selection means in the spoken document, or null. */
function targetOf(
  pane: Element,
  pages: PageText[],
): { from: number; to: number } | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (!pane.contains(range.commonAncestorContainer)) return null;

  const sides = sidesOf(pane, range);
  return sides ? spokenRange(pages, sides.start, sides.end) : null;
}

/**
 * Where the first line of a visible selection is, or null.
 *
 * Cheap enough to run on every scroll frame: it asks the browser for rects and
 * does no searching. The search is `targetOf`, and runs once per selection.
 */
function anchorOf(pane: Element): Anchor | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  const range = selection.getRangeAt(0);
  if (!pane.contains(range.commonAncestorContainer)) return null;
  // Only a selection that touches a page: the sticky title is inside the pane
  // too, and selecting it is not selecting the document.
  if (!visibleHosts(pane).some((h) => range.intersectsNode(h))) return null;

  const rect = [...range.getClientRects()].find(
    (r) => r.width > 0 && r.height > 0,
  );
  if (!rect) return null;

  // Scrolled out of the pane: a menu left floating over the toolbar or the
  // header, attached to nothing on screen, is worse than none.
  const box = pane.getBoundingClientRect();
  if (rect.bottom < box.top || rect.top > box.bottom) return null;

  return { left: rect.left, top: rect.top, bottom: rect.bottom };
}

export function SelectionMenu({
  pages,
  spoken,
  scroller,
}: {
  pages: PageText[];
  /** `spokenText(pages)` — what `speak` is handed, so offsets mean the same. */
  spoken: string;
  scroller: RefObject<HTMLElement | null>;
}) {
  const speech = useSyncExternalStore(
    webSpeaker.subscribe,
    webSpeaker.getState,
    serverSpeechState,
  );

  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [canRead, setCanRead] = useState(false);
  const [copied, setCopied] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  // The toast outlives the menu: copying closes the menu, and the confirmation
  // has to be on screen after it has gone.
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    const pane = scroller.current;
    if (!pane) return;

    let timer = 0;
    let frame = 0;

    // A selection has been made: place it in the document, once. Scrolling only
    // moves the menu; it does not search the text again.
    const settle = () => {
      const next = anchorOf(pane);
      setAnchor(next);
      setCanRead(next ? targetOf(pane, pages) !== null : false);
      capture();
    };

    // Phone only: place the selection while it still exists and hold it for the toolbar's
    // "Read from selection" (lib/selection-capture.ts). Desktop never reads the held value,
    // so it does not do the work: the desktop menu is exactly as it was.
    const capture = () => {
      if (!isPhone()) return;
      selectionCapture.publish(anchorOf(pane) ? targetOf(pane, pages) : null, pane);
    };

    // A selection is extended by dragging its handles, which on a phone ends in no touchend
    // the document sees, only selectionchange. Place it once the changes stop.
    let captureTimer = 0;

    // After the event, not during it: a click inside a selection collapses it
    // a tick later, and reading it too early reports the old one.
    const afterGesture = (event: Event) => {
      if (menu.current?.contains(event.target as Node)) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 0);
    };

    const onSelectionChange = () => {
      // Only the collapse is acted on. A selection being dragged out would
      // otherwise put a menu under the pointer before the reader has finished.
      if (window.getSelection()?.isCollapsed) {
        setAnchor(null);
        // Clears the held selection unless the toolbar button is being pressed.
        selectionCapture.collapsed();
        return;
      }
      window.clearTimeout(captureTimer);
      captureTimer = window.setTimeout(capture, CAPTURE_DEBOUNCE_MS);
    };

    const reposition = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setAnchor((current) => (current ? anchorOf(pane) : current));
      });
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAnchor(null);
        return;
      }
      // Shift+arrows and Ctrl/Cmd+A extend a selection from the keyboard.
      if (event.shiftKey || event.key === "a" || event.key === "A") {
        afterGesture(event);
      }
    };

    document.addEventListener("mouseup", afterGesture);
    document.addEventListener("touchend", afterGesture);
    document.addEventListener("keyup", onKey);
    document.addEventListener("selectionchange", onSelectionChange);
    pane.addEventListener("scroll", reposition, { passive: true });
    window.addEventListener("resize", reposition);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(captureTimer);
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener("mouseup", afterGesture);
      document.removeEventListener("touchend", afterGesture);
      document.removeEventListener("keyup", onKey);
      document.removeEventListener("selectionchange", onSelectionChange);
      pane.removeEventListener("scroll", reposition);
      window.removeEventListener("resize", reposition);
    };
  }, [pages, scroller]);

  // Above the first line, as drawn; below it when there is no room above. Needs
  // the menu's own size, so it is measured after render rather than guessed —
  // it is wider or narrower as items come and go.
  //
  // Written to the element rather than held in state: it is a measurement of
  // the DOM applied to the DOM, and state would cost a second render for it.
  useLayoutEffect(() => {
    const el = menu.current;
    if (!anchor || !el) return;

    const { width, height } = el.getBoundingClientRect();
    const pane = scroller.current?.getBoundingClientRect();
    const roomAbove = anchor.top - (pane?.top ?? 0) >= height + GAP;

    const left = Math.max(
      GAP,
      Math.min(anchor.left, window.innerWidth - width - GAP),
    );
    const top = roomAbove ? anchor.top - height - GAP : anchor.bottom + GAP;

    el.style.left = `${left}px`;
    el.style.top = `${top}px`;

    // `position: fixed` is relative to the viewport only until an ancestor has a
    // transform, filter or containment — then that ancestor is the containing
    // block and every coordinate is offset by its corner. The style guide's
    // frames do exactly that, and a future animation on the page could. Ask
    // where it actually landed and correct by the difference, rather than
    // assuming nothing above it ever changes.
    const landed = el.getBoundingClientRect();
    el.style.left = `${left + (left - landed.left)}px`;
    el.style.top = `${top + (top - landed.top)}px`;
    el.style.visibility = "visible";
  }, [anchor, canRead, scroller]);

  const done = () => {
    window.getSelection()?.removeAllRanges();
    setAnchor(null);
  };

  /** Read from the selection's start, to the end or to where it ends. */
  const read = (bounded: boolean) => {
    const pane = scroller.current;
    // Re-read at the moment of the click: the selection may have changed since
    // the menu was drawn, and the menu must act on what is selected now.
    const target = pane ? targetOf(pane, pages) : null;
    if (!target) return;

    done();
    // Choosing a read item is asking to be taken somewhere, so following comes
    // back on even if the last reading was scrolled away from.
    window.dispatchEvent(new CustomEvent(READ_FOLLOW_EVENT));
    webSpeaker.speak(spoken, target.from, bounded ? target.to : undefined);
  };

  const copy = async () => {
    const text = window.getSelection()?.toString() ?? "";
    let ok = false;
    if (text) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        // No clipboard permission, or an insecure origin. The selection is
        // still live, so the older route works.
        ok = document.execCommand("copy");
      }
    }
    done();
    // Only said when it happened. A "Copied" over a copy that failed is a claim
    // about the reader's clipboard with nothing behind it.
    if (ok) setCopied(true);
  };

  return (
    <>
      {anchor ? (
        <SelectionMenuView
          menuRef={menu}
          canRead={canRead}
          speechSupported={speech.supported}
          onReadFromHere={() => read(false)}
          onReadSelection={() => read(true)}
          onCopy={copy}
          // On a phone the OS menu sits where this one would; "Read from selection" is in the
          // bottom bar instead. Below lg this is not shown.
          className="max-lg:hidden"
          // Hidden until the layout effect has measured and placed it, so it
          // does not appear at the origin and jump. The effect owns left, top
          // and visibility from there.
          style={{ position: "fixed", left: 0, top: 0, visibility: "hidden" }}
        />
      ) : null}

      {/* Always in the tree, so the region exists before it has anything to
          say — a live region inserted already full is not reliably announced. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center"
      >
        {copied ? <Toast message="Copied" /> : null}
      </div>
    </>
  );
}

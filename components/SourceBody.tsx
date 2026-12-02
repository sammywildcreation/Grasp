"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import Link from "next/link";
import { ActivityPills, type Activity } from "./ActivityPills";
import { DocumentText } from "./DocumentText";
import { PageReadout, PageSelect } from "./PageSelect";
import { ReadAloudBar } from "./ReadAloudBar";
import { ReadingHighlight } from "./ReadingHighlight";
import { ReadingStatus } from "./ReadingStatus";
import { ReaderToolbar, ToolbarDivider, ViewPair, ZoomControl } from "./ReaderToolbar";
import { SelectionMenu } from "./SelectionMenu";
import { SourceIndexMenu } from "./SourceIndex";
import { SourceUnitProvider } from "./SourceUnit";
import { SourceSearch } from "./SourceSearch";
import { Icon } from "./Icon";
import { PdfDocument } from "./PdfDocument";
import { pickCurrentPage } from "@/lib/reader";
import { panelTitle, type PanelView } from "@/lib/panel-view";
import {
  citationTapped,
  closeFromBar,
  contentVisible,
  dragClose,
  dragOutcome,
  escapePressed,
  expand,
  holdsATool,
  minimise,
  pressChip,
  showsBar,
  showsOverlay,
  wasDrag,
  type SheetState,
} from "@/lib/sheet-state";
import { READ_FOLLOW_EVENT, spokenText } from "@/lib/reading";
import type { PageText } from "@/lib/search";
import { serverSpeechState, webSpeaker } from "@/lib/speech-web";
import { EMPTY_CAPTURE, selectionCapture } from "@/lib/selection-capture";
import { BANNER_OFFSET_VAR } from "@/lib/connection-state";
import {
  sourcePageId,
  SOURCE_ACTIVITY_EVENT,
  SOURCE_MADE_EVENT,
  SOURCE_PAGE_EVENT,
  SOURCE_SEEK_EVENT,
  rememberSourceView,
  type SourceView,
} from "@/lib/source-view";

/**
 * A source, read either way: Document is the rendered PDF, Text is what was
 * extracted from it — and on a phone, with the summary as a sheet over it.
 *
 * Text is not a fallback. It is how someone on mobile data reads their own
 * document without paying for it twice, so the saving has to be real: when the
 * remembered view is Text, PdfDocument is never mounted, which means pdfjs is
 * never imported and not one byte of the PDF is requested. That is why the
 * choice arrives from a cookie the server already read rather than from
 * localStorage after hydration — see lib/source-view.ts.
 *
 * Once the PDF has been loaded in this visit it is kept mounted and hidden
 * rather than unmounted, so toggling back and forth does not re-download it.
 * Hiding it reads to the page virtualiser as "scrolled far away": the canvases
 * are freed and redrawn on return, which is the path it already takes.
 *
 * BELOW 1280px THE SUMMARY WAS UNREACHABLE. It lived in the right panel, which
 * is `xl:block`, so on a phone there was no summary on the screen at all and no
 * way to get to one — the same shape of bug as the sidebar vanishing below lg.
 * It is now one component in one place, presented two ways: the right panel at
 * xl and up, a sheet over the document below that. Rendered once, because two
 * instances would mean two Realtime subscriptions to the same row.
 *
 * The chrome's height is measured and published as --source-header-h, which the
 * pages in both views use as their scroll margin — otherwise a page chip scrolls
 * its page under the header. Measured rather than guessed, and measured from
 * whichever chrome is actually on screen: the desktop header has a second line
 * only when the page count is known, and the mobile chrome is a different height
 * again.
 */

/**
 * The phone sheet is closed, expanded over a dim overlay, or minimised to a bar docked at the bottom.
 * The rules between the three live in lib/sheet-state.ts and are tested there.
 */

/* The minimised bar's row is 3.5rem (about a bottom nav) plus the safe area under it, written out in the three places that need it: the bar, the resting offset and the reader's bottom padding. */

/**
 * The reader and its panel, inside the unit provider: a pasted text's places are PARTS, and every chip and sentence beneath says "Part" (13 Nov 2026).
 * A thin wrapper on purpose, so the reader below is exactly what it was for a document.
 */
export function SourceBody(props: React.ComponentProps<typeof SourceBodyInner>) {
  return (
    <SourceUnitProvider parts={Boolean(props.numberedParts)}>
      <SourceBodyInner {...props} />
    </SourceUnitProvider>
  );
}

function SourceBodyInner({
  title,
  pageCount,
  pdfUrl,
  pages,
  outline,
  summary,
  initialMade,
  initialView,
  media,
  numberedParts = false,
  sourceKind = "document",
}: {
  title: string;
  pageCount: number | null;
  /** Null when there is no file behind the source; Text is then the only view. */
  pdfUrl: string | null;
  /**
   * Every page's extracted text, always shipped in both views. It is a
   * fraction of the PDF's size and withholding it would cost a round trip on
   * every toggle.
   *
   * **Passed as data, not as rendered markup.** Search needs the raw text to
   * match against, and handing over a ReactNode *and* the strings would put
   * every page across the slow link twice. Rendering here costs one
   * `parsePageText` per page on the client, which is nothing next to 32.7KB
   * of duplicate payload.
   */
  pages: PageText[];
  /**
   * `sources.outline` — the PDF's own bookmarks, read at extraction time.
   * `unknown` because it is jsonb; lib/outline.ts validates it rather than
   * trusting the shape.
   */
  outline: unknown;
  /** The summary panel, rendered once and placed by breakpoint. */
  summary: ReactNode;
  /**
   * Activities that already exist, as the server saw them. Only the opening
   * value: the panel owns it from there — see SOURCE_MADE_EVENT. A summary
   * generated in this session would otherwise leave its pill unmarked until a
   * reload, which is the same staleness the Library rows avoid by being
   * re-rendered on navigation.
   */
  initialMade: Activity[];
  initialView: SourceView;
  /** An audio source's player and tabs. When present it takes the place of the pages and the document toolbar. */
  media?: ReactNode;
  /** Pasted text (12 Nov 2026): a document whose places are PARTS. It has no file, so the reader is the text alone, and it says "Part" wherever a page would be said. */
  numberedParts?: boolean;
  /** `sources.kind`: names the source half of the minimised bar's title ("Summary · Record"), as the panel's own header does. */
  sourceKind?: string;
}) {
  const view: SourceView = pdfUrl ? initialView : "text";
  const [current, setCurrent] = useState<SourceView>(view);
  const [pdfMounted, setPdfMounted] = useState(view === "document");
  const [sheet, setSheet] = useState<SheetState>("closed");
  /** How far a drag has pulled the sheet or the bar down, in px. 0 when nothing is being dragged. */
  const [dragY, setDragY] = useState(0);
  const dragRef = useRef<{ startY: number; startAt: number; id: number } | null>(null);
  /** Set when a touch moved enough to be a drag, so the click that follows it does not also expand the bar. */
  const draggedRef = useRef(false);
  const [made, setMade] = useState<Activity[]>(initialMade);
  /** Which activity the mobile sheet is holding: its header and its pill follow. */
  const [sheetActivity, setSheetActivity] = useState<Activity>("summary");
  const sheetName =
    sheetActivity === "quiz" ? "Quiz" : sheetActivity === "flashcards" ? "Flashcards" : "Summary";
  /** The bar names the tool and the source the way the panel's header does. */
  const sheetTitle = panelTitle(sheetActivity as PanelView, sourceKind);
  const [currentPage, setCurrentPage] = useState<number | null>(null);
  const [searching, setSearching] = useState(false);
  /** 100–200. Text size in the Text view, page zoom in the Document view. */
  const [zoom, setZoom] = useState(100);

  const speech = useSyncExternalStore(
    webSpeaker.subscribe,
    webSpeaker.getState,
    serverSpeechState,
  );

  /**
   * What read aloud reads: every page, in order. The same `pages` search
   * matches against — no second data path, and it works in both views because
   * the text is the text either way.
   *
   * `spokenText` rather than the join written out here, because the
   * highlighter computes its offsets against the same join. Two copies of one
   * expression is how a highlight ends up a page out.
   */
  const spoken = useMemo(() => spokenText(pages), [pages]);
  const scroller = useRef<HTMLElement>(null);

  /**
   * Where the reading area starts: below the chrome, plus a little air.
   *
   * One value, used twice on purpose. It is published as --source-header-h for
   * every page's scroll-margin, and it is where the current-page band begins.
   * They were 16px apart for one commit, which was enough to make a jump to
   * page 3 report page 2 — the previous page still had 16px inside the band.
   */
  const desktopChrome = useRef<HTMLElement>(null);
  const mobileChrome = useRef<HTMLDivElement>(null);
  const [chromeHeight, setChromeHeight] = useState(0);

  // Whichever chrome is on screen is the one a page has to clear. A hidden
  // element reports a height of 0 and an offsetParent of null, so taking the
  // visible one keeps this correct across the breakpoint without duplicating
  // the query in CSS.
  useEffect(() => {
    const measure = () => {
      const visible = [desktopChrome.current, mobileChrome.current].filter(
        (el): el is HTMLElement => Boolean(el) && el!.offsetParent !== null,
      );
      setChromeHeight(
        visible.reduce((tallest, el) => {
          return Math.max(tallest, el.getBoundingClientRect().height);
        }, 0),
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    for (const el of [desktopChrome.current, mobileChrome.current]) {
      if (el) observer.observe(el);
    }
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // A page chip has taken the reader somewhere, and on a phone the sheet is
  // sitting over the place it took them. It drops to the minimised bar so the
  // whole document is on screen (it used to drop to half height, which left
  // too little of it). The scroll and the highlight are the chip's own and are
  // untouched: this only moves the sheet.
  useEffect(() => {
    const onPage = () => setSheet(citationTapped);
    // A time chip is the same request for a recording: the player is behind the sheet, so the sheet drops.
    window.addEventListener(SOURCE_PAGE_EVENT, onPage);
    window.addEventListener(SOURCE_SEEK_EVENT, onPage);
    return () => {
      window.removeEventListener(SOURCE_PAGE_EVENT, onPage);
      window.removeEventListener(SOURCE_SEEK_EVENT, onPage);
    };
  }, []);

  // What exists, kept current by the panel rather than re-queried here.
  useEffect(() => {
    const onMade = (e: Event) => {
      const detail = (e as CustomEvent<{ made?: Activity[] }>).detail;
      if (detail?.made) setMade(detail.made);
    };
    window.addEventListener(SOURCE_MADE_EVENT, onMade);
    return () => window.removeEventListener(SOURCE_MADE_EVENT, onMade);
  }, []);

  useEffect(() => {
    if (sheet === "closed") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(escapePressed);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheet]);

  /** Where the reading area starts — see the note on desktopChrome. */
  const readingTop = chromeHeight + 16;

  // Which page is being read.
  //
  // Measured against the reading line — the top of the reading area, where a
  // page lands when a chip or a jump scrolls to it. See pickCurrentPage; this
  // was an IntersectionObserver band until the band turned out to invert
  // whenever the header was taller than it.
  //
  // Driven by scroll rather than observation because the answer is a
  // comparison over positions, and reading positions is what scroll gives.
  // rAF-coalesced so a fling costs one measurement per frame, not one per
  // event.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = root.getBoundingClientRect().top + readingTop;
      const pages = [...root.querySelectorAll<HTMLElement>("[data-page]")]
        // The hidden view is display:none, so its pages report a zero rect and
        // would all look like they had crossed the line.
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({
          page: Number(el.dataset.page),
          top: el.getBoundingClientRect().top,
        }))
        .filter((p) => p.page > 0);

      // Within a couple of pixels of the bottom. The last page's top can
      // never reach the reading line — there is nothing below it left to
      // scroll — so without this the final page is never reported.
      const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 2;

      const next = pickCurrentPage(pages, line, atEnd);
      if (next !== null) setCurrentPage(next);
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    root.addEventListener("scroll", onScroll, { passive: true });

    // The PDF's pages arrive after the document loads and are added and
    // removed as it virtualises; the first measurement above runs before any
    // of that exists.
    const mutations = new MutationObserver(onScroll);
    mutations.observe(root, { childList: true, subtree: true });
    window.addEventListener("resize", onScroll);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      root.removeEventListener("scroll", onScroll);
      mutations.disconnect();
      window.removeEventListener("resize", onScroll);
    };
  }, [current, readingTop, pages]);

  const choose = useCallback(
    (next: SourceView) => {
      setCurrent(next);
      if (next === "document") setPdfMounted(true);
      rememberSourceView(next);
    },
    [],
  );

  function selectActivity(activity: Activity) {
    // While the sheet is expanded the overlay stops a touch reaching these chips, because a press
    // behind it wiped the reader's place. pressChip says what each press does in each state.
    const next = pressChip(sheet, sheetActivity === activity);
    if (next.state === sheet && !next.navigate) return;
    setSheetActivity(activity);
    // The sheet is opening onto an activity, not onto History — the pills are
    // what the mobile frames use in place of the History list. Restoring the held
    // tool from the bar is not navigation, so it does not reset the tool's screen.
    if (next.navigate) {
      window.dispatchEvent(new CustomEvent(SOURCE_ACTIVITY_EVENT, { detail: { activity } }));
    }
    setSheet(next.state);
  }

  // Dragging the sheet (by its grab handle) or the bar down closes it. Pointer events with
  // touch-action off on those two regions only, so the content inside still scrolls normally.
  function dragStart(e: React.PointerEvent) {
    if ((e.target as Element).closest("button")) return;
    dragRef.current = { startY: e.clientY, startAt: e.timeStamp, id: e.pointerId };
    draggedRef.current = false;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }
  function dragMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = Math.max(0, e.clientY - d.startY);
    if (wasDrag(dy)) draggedRef.current = true;
    setDragY(dy);
  }
  function dragEnd(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    const dy = Math.max(0, e.clientY - d.startY);
    setDragY(0);
    if (wasDrag(dy) && dragOutcome(dy, e.timeStamp - d.startAt) === "close") setSheet(dragClose());
  }

  /**
   * The view pair replaced a `Document | Text` segmented toggle, in both bars.
   * Absent when there is no document to switch to — an audio source has one
   * view, and half a dead pair invites the question of what it would have
   * done.
   */
  const viewPair = pdfUrl ? (
    <ViewPair value={current} onChange={choose} />
  ) : null;

  const search = (
    <SourceSearch pages={pages} view={current} onOpenChange={setSearching} />
  );

  /**
   * Read Aloud starts the whole document.
   *
   * Starting *from a selection* is 4c and highlighting is 4b; this is the
   * plain case. Disabled only when the browser has no speech engine, and
   * saying so — the same rule as the highlight API. A control that cannot work
   * should say why rather than look as though it did.
   *
   * **On a phone it also stops.** The read-aloud bar is desktop chrome — it
   * takes the left pill's place, and the mobile bar has no pill to give. The
   * mobile frame does not draw a reading state at all, so rather than invent
   * one, the button that started the audio is the button that ends it.
   * Starting speech with no way to stop it is a trap, not a missing feature.
   *
   * **It carries its label in both bars.** It was icon-only on desktop while
   * the view toggle was taking 140px of the left pill; the toggle became two
   * icons in the right pill, and the label came back with the room.
   */
  const readAloud = (
    <button
      type="button"
      disabled={!speech.supported}
      aria-label={speech.status === "idle" ? "Read aloud" : "Stop reading"}
      title={
        !speech.supported
          ? "This browser has no speech engine"
          : speech.status === "idle"
            ? "Read this source aloud"
            : "Stop reading"
      }
      onClick={() => {
        if (speech.status !== "idle") {
          webSpeaker.cancel();
          return;
        }
        // Pressing Read Aloud is asking to be taken along, so follow mode
        // starts on even if the last reading was scrolled away from.
        window.dispatchEvent(new CustomEvent(READ_FOLLOW_EVENT));
        webSpeaker.speak(spoken);
      }}
      className={`flex shrink-0 items-center gap-2 transition-colors ${
        speech.supported
          ? "text-text-strong-950 hover:text-text-sub-600"
          : "cursor-not-allowed text-text-soft-400"
      }`}
    >
      <Icon
        name={speech.status === "idle" ? "volume-high" : "cancel-01"}
        className="size-6"
      />
      <span className="text-ui-label">
        {speech.status === "idle" ? "Read Aloud" : "Stop"}
      </span>
    </button>
  );

  /**
   * The phone's Read Aloud. Same button as above, with one more state: while text is selected in
   * the reader it reads "Read from selection" and starts from there (the behaviour the desktop
   * menu's "Read from here" has: the same placement, the same `speak(spoken, from)`, the same
   * highlighting). The phone draws its own menu over a selection, so this lives in the bar.
   *
   * The selection is placed and held while it still exists (`selectionCapture`), and the press
   * is protected: a touch on this bar can collapse the selection before the click runs, so the
   * click reads what was held, never `getSelection()`. Stop wins over it while reading, so the
   * way to end the audio is never taken away by a selection. The desktop `readAloud` above is
   * untouched.
   */
  const held = useSyncExternalStore(
    selectionCapture.subscribe,
    selectionCapture.getState,
    () => EMPTY_CAPTURE,
  );
  const fromSelection = speech.status === "idle" && held.target !== null;
  const releaseTimer = useRef(0);
  const endPress = () => {
    window.clearTimeout(releaseTimer.current);
    // After the click has had its chance; if the selection is gone and nothing took it, let go.
    releaseTimer.current = window.setTimeout(
      () => selectionCapture.pressEnd(window.getSelection()?.isCollapsed ?? true),
      600,
    );
  };
  const mobileReadAloud = (
    <button
      type="button"
      disabled={!speech.supported}
      aria-label={
        speech.status !== "idle"
          ? "Stop reading"
          : fromSelection
            ? "Read from selection"
            : "Read aloud"
      }
      title={
        !speech.supported
          ? "This browser has no speech engine"
          : speech.status !== "idle"
            ? "Stop reading"
            : fromSelection
              ? "Read aloud from the selected text"
              : "Read this source aloud"
      }
      data-read-from-selection={fromSelection ? "" : undefined}
      // Held from the first touch, so a collapse the touch causes cannot clear the selection.
      onPointerDown={() => {
        window.clearTimeout(releaseTimer.current);
        selectionCapture.pressStart();
      }}
      onPointerUp={endPress}
      onPointerCancel={endPress}
      // A mouse press moves focus and collapses the selection; keep it, as the desktop menu does.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        if (speech.status !== "idle") {
          webSpeaker.cancel();
          return;
        }
        const target = selectionCapture.take();
        window.dispatchEvent(new CustomEvent(READ_FOLLOW_EVENT));
        if (target) {
          // Clear the selection (as the menu does) so the grey tint does not fight the band.
          window.getSelection()?.removeAllRanges();
          webSpeaker.speak(spoken, target.from);
        } else {
          webSpeaker.speak(spoken);
        }
      }}
      className={`flex shrink-0 select-none items-center gap-2 transition-colors ${
        speech.supported
          ? "text-text-strong-950 hover:text-text-sub-600"
          : "cursor-not-allowed text-text-soft-400"
      }`}
    >
      <Icon
        name={speech.status === "idle" ? "volume-high" : "cancel-01"}
        className="size-6"
      />
      <span className="text-ui-label">
        {speech.status !== "idle" ? "Stop" : fromSelection ? "Read from selection" : "Read Aloud"}
      </span>
    </button>
  );

  return (
    <div
      className={`flex min-h-0 min-w-0 flex-1 gap-2 ${
        // The minimised bar is docked over the bottom of the screen, so the reader (and its
        // toolbar) stops above it rather than running underneath. Below xl only: the desktop
        // panel is a column beside the reader and has no bar.
        showsBar(sheet) ? "max-xl:pb-[calc(3.5rem_+_env(safe-area-inset-bottom,0px))]" : ""
      }`}
      style={
        // A little air above the page as well, so it does not land flush
        // against the chrome's bottom rule. Same value the current-page band
        // starts at — see readingTop.
        { "--source-header-h": `${readingTop}px` } as CSSProperties
      }
    >
      {/* Renders nothing. It subscribes to the speaker directly and paints,
          because a word boundary fires about three times a second and a
          component that re-rendered on each one would re-render this whole
          page with it. */}
      <ReadingHighlight pages={pages} view={current} scroller={scroller} />

      {/* relative: the reader toolbar floats over the document rather than
          taking a row from it. */}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {/* The mobile chrome: its own top bar, because the frame draws a back
            arrow here rather than the hamburger — a source is somewhere you
            came from somewhere else, not a top-level destination. MobileNav
            stands down on this route. */}
        <div ref={mobileChrome} className="shrink-0 lg:hidden">
          <header className="flex h-14 items-center gap-3 px-4">
            <Link
              href="/home"
              aria-label="Back"
              className="flex size-6 shrink-0 items-center justify-center text-text-strong-950"
            >
              <Icon name="arrow-left" className="size-6" />
            </Link>
            <p className="min-w-0 flex-1 truncate text-cal-md font-display text-text-strong-950">
              {title}
            </p>
            {/* The desktop button, label and all (19 Nov 2026, Sam on a real phone): the icon-only circle was unreadable.
                It never shrinks and never wraps, so the title is what gives way, with its ellipsis. */}
            <Link
              href="/upload"
              className="flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-12 bg-fill-primary px-3 py-2 text-onest-regular-xs text-text-on-primary transition-colors hover:bg-hover-primary"
            >
              <Icon name="add-circle" className="size-5" />
              New source
            </Link>
          </header>

          <ActivityPills
            selected={holdsATool(sheet) ? sheetActivity : null}
            made={made}
            onSelect={selectActivity}
          />
        </div>

        <main
          ref={scroller}
          // The reader's own selection tint — see `[data-reader]` in globals.css.
          data-reader=""
          className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0"
        >
          {/* Sticky so the toggle is still reachable forty pages down. The
              frames do not draw this header — the desktop document screens
              have no toggle in them — so its treatment is a build-time
              decision. On mobile the title is in the top bar and the toggle is
              in the bottom bar, which is what the frame draws, so this whole
              header stands down. */}
          {/* Title, New source, Share — and nothing else. The frame gives
              the title the row; page controls, search, the index and the view
              toggle all live in the floating bars over the document. The first
              build put them up here, which is what crowded the title. */}
          <header
            ref={desktopChrome}
            className="sticky top-0 z-10 hidden items-center justify-between gap-4 border-b border-stroke-soft-200 bg-bg-white-0 px-4 py-[15px] lg:flex"
          >
            <p className="min-w-0 flex-1 truncate text-cal-sm font-display text-text-strong-950">
              {title}
            </p>
            <div className="flex shrink-0 items-center gap-3">
              <Link
                href="/upload"
                className="flex h-10 items-center gap-2 rounded-12 bg-fill-primary px-3 py-2 text-onest-regular-xs text-text-on-primary transition-colors hover:bg-hover-primary"
              >
                <Icon name="add-circle" className="size-5" />
                New source
              </Link>
              {/* Share was drawn here and is REMOVED (11 Nov 2026, Sam): he does not yet know what would be shared, and a disabled button
                  explained only by a hover tooltip is a promise Grasp cannot keep. It returns when sharing is designed. */}
            </div>
          </header>

          {media ? null : <ReadingStatus pages={pages} />}

          <div className="px-4 py-5 sm:p-8">
            {media ?? (
              <>
            {pdfMounted && pdfUrl ? (
              <div hidden={current !== "document"}>
                <PdfDocument url={pdfUrl} zoom={zoom / 100} />
              </div>
            ) : null}

            {current === "text" ? (
              // CSS zoom rather than a transform: it reflows, so the column
              // re-wraps at the larger size instead of overflowing sideways.
              <div className="flex flex-col gap-6" style={{ zoom: zoom / 100 }}>
                {pages.map((p) => (
                  <div
                    key={p.page}
                    // The Text view's half of what a page chip scrolls to.
                    // `data-page` is what the current-page observer watches;
                    // the PDF's pages already carry it, so one observer and
                    // one search corpus serve both views.
                    id={sourcePageId("text", p.page)}
                    data-page={p.page}
                    className="flex flex-col gap-2"
                    style={{ scrollMarginTop: "var(--source-header-h, 0px)" }}
                  >
                    {/* data-page-label: the menu over a selection clamps a
                        selection out of this. It sits in the page's text with
                        no separator before the first word, and is not part of
                        the stored text. */}
                    <p
                      data-page-label=""
                      className="text-micro-label uppercase tracking-wide text-text-sub-600"
                    >
                      {numberedParts ? "Part" : "Page"} {p.page}
                    </p>
                    <DocumentText text={p.text} headings={p.headings} />
                  </div>
                ))}
              </div>
            ) : null}
              </>
            )}
          </div>

          {/* Inside the pane and after the pages, so Tab from a selection
              reaches it. Fixed, so the pane's overflow does not clip it. */}
          <SelectionMenu pages={pages} spoken={spoken} scroller={scroller} />
        </main>

        {media ? null : (
        <ReaderToolbar
          index={
            <SourceIndexMenu
              outline={outline}
              pages={pages}
              currentPage={currentPage}
              view={current}
            />
          }
          zoom={<ZoomControl percent={zoom} onChange={setZoom} />}
          readAloud={readAloud}
          search={search}
          pageNav={viewPair}
          pageSelect={<PageSelect currentPage={currentPage} pageCount={pageCount} />}
          showPages={Boolean(pdfUrl)}
          replaceLeft={speech.status === "idle" ? undefined : <ReadAloudBar />}
        />
        )}

        {/* The mobile bar, per 5727:3891: the view pair, Read Aloud with its
            label, a divider, search — then the page indicator on the far
            right. No index, no zoom; the two-pill desktop chrome does not come
            down. */}
        <div className={`z-30 shrink-0 items-center justify-between gap-3 border-t border-stroke-soft-200 bg-bg-white-0 px-4 py-2.5 lg:hidden ${media ? "hidden" : "flex"}`}>
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            {/* While text is selected the view pair steps aside: "Read from selection" is the
                longest label this bar carries and does not fit beside it at 360; the page readout
                steps aside for the same reason. */}
            {searching || fromSelection ? null : viewPair}
            {searching ? null : mobileReadAloud}
            {searching ? null : <ToolbarDivider />}
            {search}
          </div>
          {searching || fromSelection || !pdfUrl ? null : (
            <PageReadout currentPage={currentPage} pageCount={pageCount} />
          )}
        </div>
      </div>

      {/* The summary. A right panel from 1280px, a sheet below it.
          Expanded, a dim overlay covers the WHOLE screen (the top bar and the chips too):
          a tap on it must not reach anything beneath, because a press on a chip behind the
          sheet wiped the reader's place. Tapping it minimises; it never closes. */}
      {showsOverlay(sheet) ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Minimise ${sheetName.toLowerCase()}`}
          onClick={() => setSheet(minimise)}
          className="fixed inset-0 z-30 touch-none bg-bg-overlay xl:hidden"
        />
      ) : null}

      {/* NEVER give this `display` a breakpoint override. It was `xl:block` in
          the closed state, which beat `flex` at xl, which killed `flex-col`,
          which made `flex-1` and `min-h-0` on the scroller below mean nothing.
          The scroller then grew to its content inside an overflow-hidden box
          and everything past the fold became unreachable — the summary was
          three sections long no matter how long it actually was.

          Visibility is `invisible`/`xl:visible` rather than aria-hidden.
          aria-hidden was keyed off `sheet === "closed"`, which is the normal
          desktop state, so the whole summary panel was hidden from screen
          readers on every desktop load. visibility:hidden takes it out of the
          a11y tree below xl, leaves it in the a11y tree at xl, and still
          transitions — so the slide survives.

          Minimised, the sheet is the same box slid down until only its top strip shows, so
          nothing is rebuilt: the tool, its generated content and its scroll position are
          exactly where they were. The content inside is hidden (visibility, kept mounted)
          so it cannot be tabbed to while it is off the bottom of the screen. Every xl: class
          below is the desktop panel and is unchanged. */}
      <aside
        className={`fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-18 bg-bg-white-0 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] ${
          dragY > 0 ? "" : "transition-transform duration-200"
        } xl:static xl:z-auto xl:w-110 xl:shrink-0 xl:visible xl:translate-y-0 xl:rounded-18 xl:shadow-none ${
          sheet === "closed"
            ? "invisible translate-y-full"
            : sheet === "minimised"
              ? "visible translate-y-[calc(100%_-_3.5rem_-_env(safe-area-inset-bottom,0px))]"
              : "visible translate-y-0"
        }`}
        style={{
          // Plus the offline banner's height while it pushes the page down (below xl it is a row at the top): this is measured from the
          // top of the viewport, so without it the expanded sheet would sit over the chrome by exactly the banner's height.
          top: `calc(${Math.max(chromeHeight, 96)}px + var(${BANNER_OFFSET_VAR}, 0px))`,
          // A drag follows the finger from wherever the sheet is resting. Unset at rest and always
          // unset from xl, where nothing drags.
          // (Tailwind 4 sets `translate`, not `transform`, so this has to restate where the bar rests.)
          translate:
            dragY > 0
              ? `0 calc(${sheet === "minimised" ? "100% - 3.5rem - env(safe-area-inset-bottom, 0px)" : "0px"} + ${dragY}px)`
              : undefined,
        }}
      >
        {/* The expanded header. The grab handle is a drag region, not a button: dragging down
            closes the sheet. The single control at the top right is a chevron pointing down, and
            it minimises. There is NO close control here: the x lives on the minimised bar and
            only there. */}
        {sheet === "expanded" ? (
          <div className="shrink-0 xl:hidden">
            <div
              onPointerDown={dragStart}
              onPointerMove={dragMove}
              onPointerUp={dragEnd}
              onPointerCancel={dragEnd}
              data-sheet-drag=""
              className="flex w-full touch-none items-center justify-center py-2.5"
            >
              <span className="h-1 w-9 rounded-full bg-stroke-sub-300" />
            </div>

            <div className="flex items-center gap-2 border-b border-stroke-soft-200 px-4 pb-3">
              {/* Cal Sans 20 in the frame — Cal Sans/LG. */}
              <p className="min-w-0 flex-1 truncate text-cal-lg font-display text-text-strong-950">
                {sheetName}
              </p>
              <button
                type="button"
                aria-label={`Minimise ${sheetName.toLowerCase()}`}
                onClick={() => setSheet(minimise)}
                className="flex size-11 shrink-0 items-center justify-center rounded-10 text-text-sub-600 hover:bg-hover-weak"
              >
                <Icon name="chevron-down-small" className="size-6" />
              </button>
            </div>
          </div>
        ) : null}

        {/* The minimised bar: which tool it is, in the panel header's form ("Summary · Record"),
            a chevron pointing up, and the x, the only close control. Anywhere on the bar except the
            x expands it. A downward drag on it closes. */}
        {showsBar(sheet) ? (
          <div
            data-sheet-bar=""
            onPointerDown={dragStart}
            onPointerMove={dragMove}
            onPointerUp={dragEnd}
            onPointerCancel={dragEnd}
            onClick={() => {
              if (draggedRef.current) {
                draggedRef.current = false;
                return;
              }
              setSheet(expand);
            }}
            className="flex h-14 shrink-0 cursor-pointer touch-none items-center gap-1 pl-4 pr-1 xl:hidden"
            style={{ boxSizing: "content-box", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
          >
            <p className="min-w-0 flex-1 truncate text-ui-label text-text-strong-950">{sheetTitle}</p>
            <button
              type="button"
              aria-label={`Expand ${sheetName.toLowerCase()}`}
              onClick={(e) => {
                e.stopPropagation();
                setSheet(expand);
              }}
              className="flex size-11 shrink-0 items-center justify-center rounded-10 text-text-sub-600 hover:bg-hover-weak"
            >
              <Icon name="chevron-down-small" className="size-6 rotate-180" />
            </button>
            <button
              type="button"
              aria-label={`Close ${sheetName.toLowerCase()}`}
              onClick={(e) => {
                e.stopPropagation();
                setSheet(closeFromBar);
              }}
              className="flex size-11 shrink-0 items-center justify-center rounded-10 text-text-sub-600 hover:bg-hover-weak"
            >
              <Icon name="cancel-01" className="size-5" />
            </button>
          </div>
        ) : null}

        <div
          className={`min-h-0 flex-1 overflow-y-auto p-4 xl:p-6 ${
            contentVisible(sheet)
              ? ""
              : "max-xl:invisible max-xl:[transition:visibility_0s_linear_200ms]"
          }`}
        >
          {summary}
        </div>
      </aside>
    </div>
  );
}

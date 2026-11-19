"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { MediaMenu } from "./MediaMenu";
import { RangeHandles, RangeRow } from "./MediaRange";
import { formatMediaTime, segmentAt } from "@/lib/media-time";
import { bindMediaEvents, controlsShown, keyboardFocus, TOUCH_CONTROLS_MS } from "@/lib/media-events";
import { dragged, draftOf, draftState, fullDraft, sameRange, settled, typed, type MediaRange, type RangeDraft } from "@/lib/media-range";
import { SOURCE_SEEK_EVENT } from "@/lib/source-view";
import { mediaReaderCopy } from "@/lib/media-reader-copy";
import { chaptersEmptyKind } from "@/lib/chapters-empty";
import type { MediaNoun } from "@/lib/source-noun";

/**
 * The line being spoken, in the Transcripts tab (9 Nov 2026). In dark it goes from muted grey to full white, a jump anyone can see, and
 * that stays exactly as it was. In light the same move is grey to black, which is barely a change, so there it takes orange/600: the
 * lightest step of the ramp that reads as text on white-0 (5.04:1; orange/500 is 3.16:1). Read aloud marks the current sentence in the
 * same colour family, an orange band (`::highlight(grasp-read)`), so "orange" already means "this is the line right now".
 */
export const ACTIVE_LINE = "text-orange-600 dark:text-text-strong-950";

/**
 * WHEN THE PLAYER AND THE TABS PIN: only where there is room for the list to scroll under them, which is a window 560px tall. ONE rule for everything
 * (11 Nov 2026). It used to be two: a range's From/To row was pinned with the player and made the block 44% of a phone, so with a range showing the block
 * asked for a 760px window and stopped pinning on a short one. The row no longer pins (Sam's ruling): the player and the tabs pin, the row scrolls away with
 * the list, and the range stays obvious because its handles are ON the scrubber, which is pinned. The string is written out whole, because Tailwind only
 * emits a class it can read in the source.
 */
const PIN_PLAIN =
  "[@media(min-height:560px)]:sticky [@media(min-height:560px)]:top-0 lg:[@media(min-height:560px)]:top-[calc(var(--source-header-h,16px)_-_16px)]";

/**
 * A VIDEO source's picture (10 Nov 2026). The video file is never uploaded: `localSrc` is the reader's own file, playing from their disk,
 * and is null on any later visit, when the page shows `poster` (the thumbnail Grasp kept) and plays the SOUND from the listening copy
 * until the file is chosen again. `missing` is what says so: a slot, so this component imports nothing that talks to the server.
 * One media element serves both: it is a `<video>` whose source is the local file or the sound, so the controls, the seeking, the time
 * chips and the range are exactly the audio ones.
 */
export type MediaVideo = {
  poster: string | null;
  localSrc: string | null;
  missing?: ReactNode;
  /** The browser's own player refused the local file (a codec it lacks). The wrapper forgets the file, so the sound plays instead. */
  onLocalError?: () => void;
};

const EMPTY_SENTENCE = (w: ReturnType<typeof mediaReaderCopy>) => ({ none: w.chaptersNone, too_short: w.chaptersTooShort, failed: w.chaptersEmpty }) as const;

export type MediaSegment = { id: number; text: string; start_ms: number; end_ms: number };
export type MediaChapter = { title: string; start_ms: number; end_ms: number; description: string };

type Tab = "chapters" | "transcripts";

/**
 * What the reader needs to choose and remember a range. `applied` is what the source already has (the range is remembered with it);
 * the two functions save and forget it, and live in `MediaReaderLive` so this component imports nothing that talks to the server.
 * A range scopes generation and nothing else: it never changes what this component shows in its lists.
 */
export type MediaRangeControl = {
  applied: MediaRange | null;
  onApply: (range: MediaRange) => Promise<{ ok: boolean }>;
  onClear: () => Promise<{ ok: boolean }>;
};

/**
 * An audio source: the player, and under it Chapters and Transcripts (AUDIO-VIDEO-UI.md §2–4, Sam's frames
 * `Audio - Chapter` and `Audio Transcripts`).
 *
 * Chapters are headings Grasp wrote, each with a description of that stretch; Transcripts are the words as spoken, one
 * timestamp per line, no chapter headings. Tapping any timestamp seeks the player. Nothing is editable.
 *
 * The audio is the browser's own element: it streams the signed URL and seeks by byte range, so nothing is downloaded
 * up front that the reader does not play. No waveform is drawn (the spec: the audio screen is the video screen with the
 * picture removed). The menu (Select Part, Delete) and the section card are later pieces and are not here.
 */
export function MediaReader({
  audioUrl,
  video,
  durationMs,
  segments,
  chapters,
  chaptersOutcome = null,
  noun,
  notice,
  pending = false,
  waitLost,
  initialTab = "chapters",
  range,
  onDelete,
}: {
  audioUrl: string | null;
  /** Set for a video source: the picture above the player. Absent for audio, which renders exactly as it did. */
  video?: MediaVideo;
  durationMs: number | null;
  segments: MediaSegment[];
  /** Null: no chapters were written for this recording. [] and null read the same to a reader and are told apart only in the data. */
  chapters: MediaChapter[] | null;
  /**
   * The run's recorded outcome for the chapters step (`generation_runs.chapters_outcome`), or null. It is what tells an EMPTY tab's three reasons apart
   * (`lib/chapters-empty.ts`): asked and found nothing, never asked because it is too short, asked and failed.
   */
  chaptersOutcome?: string | null;
  /** What this source is called (`source-noun.ts`), for the sentences that name it. */
  noun: MediaNoun;
  /** Said above the player when the original file is not there to play (`OriginalNotice`). A slot, so this component imports nothing that talks to the server. */
  notice?: ReactNode;
  /**
   * The transcript, or its chapters, are still being made (`isTranscriptPending`). An empty tab is then "not yet", never "could not":
   * saying Grasp couldn't divide a recording whose chapters have not been written yet is a claim about a step that has not finished.
   * `MediaReaderLive` watches for the end of the wait and the page is fetched again.
   */
  pending?: boolean;
  /**
   * Said INSTEAD of "not yet" while the work is pending and its row can no longer be read (`MediaReaderLive`). A slot, like `notice`, so this
   * component stays free of the watcher. Ignored unless `pending`.
   */
  waitLost?: ReactNode;
  /** The tab shown first. Chapters unless a caller (a test) says otherwise: the reader's choice is this component's own state after that. */
  initialTab?: Tab;
  /** The menu's Select Part and the range it chooses. Without it the item is not offered. */
  range?: MediaRangeControl;
  /** The menu's Delete: asks for the same confirm the Library asks for. Without it the item is not offered. */
  onDelete?: () => void;
}) {
  const words = mediaReaderCopy(noun);
  const audio = useRef<HTMLMediaElement & HTMLVideoElement>(null);
  // What the one media element plays: for a video the reader's own file when this tab has it, else the sound Grasp kept.
  const mediaSrc = video?.localSrc ?? audioUrl;
  const hasMedia = Boolean(mediaSrc);
  // Where the reader was when the source changed under them, so choosing the file again does not send them back to 0:00.
  const carry = useRef<{ ms: number; play: boolean } | null>(null);
  const live = useRef({ ms: 0, play: false });
  const [tab, setTab] = useState<Tab>(initialTab);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [length, setLength] = useState(durationMs ?? 0);

  /* ---- the range: chosen with the menu's Select Part, remembered with the source ---- */
  // `applied` is the truth about the source; `draft` is what the fields and the handles share while it is being chosen. While a range
  // is applied the handles and the row stay on screen: it is never hidden state. Seeded once from the source: this component is the
  // live record after that, and a page refresh does not undo it.
  const [applied, setApplied] = useState<MediaRange | null>(range?.applied ?? null);
  const [choosing, setChoosing] = useState(false);
  const [draft, setDraft] = useState<RangeDraft | null>(() => (range?.applied ? draftOf(range.applied) : null));
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const rangeShown = (choosing || applied !== null) && draft !== null && durationMs !== null && durationMs > 0;
  const readyDraft = draft && durationMs !== null ? draftState(draft, durationMs) : null;
  const fullLength = durationMs !== null ? { startMs: 0, endMs: Math.floor(durationMs / 1000) * 1000 } : null;
  // Something to apply: a real range, that is not what is already applied (and, when none is, not the whole file, which is no range).
  const canApply = readyDraft?.kind === "ready" && !sameRange(readyDraft.range, applied ?? fullLength);

  // The From/To row is not pinned, so pressing Select Part (from the pinned menu, with the list scrolled) must bring it into view or the fields would open
  // out of sight above the list. Nothing else scrolls it: a range that is already applied when the page loads does not move the page.
  const rangeRowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (choosing) rangeRowRef.current?.scrollIntoView({ block: "nearest" });
  }, [choosing]);
  const chooseRange = () => {
    if (durationMs === null || durationMs <= 0) return;
    setChoosing(true);
    setDraft((d) => d ?? fullDraft(durationMs));
  };
  const applyRange = async () => {
    if (!range || readyDraft?.kind !== "ready") return;
    setSaving(true);
    setSaveFailed(false);
    const result = await range.onApply(readyDraft.range).catch(() => ({ ok: false }));
    setSaving(false);
    if (result.ok) setApplied(readyDraft.range);
    else setSaveFailed(true);
  };
  const clearRange = async () => {
    if (applied !== null && range) {
      setSaving(true);
      setSaveFailed(false);
      const result = await range.onClear().catch(() => ({ ok: false }));
      setSaving(false);
      if (!result.ok) {
        setSaveFailed(true);
        return;
      }
    }
    // Full length again: no handles, no row.
    setApplied(null);
    setChoosing(false);
    setDraft(null);
    setSaveFailed(false);
  };

  const seek = useCallback((ms: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = Math.max(0, ms) / 1000;
    setPosition(ms);
    void el.play().catch(() => {});
  }, []);

  // A time chip in the summary asks for a moment. The player is this component's, so the seek is too.
  useEffect(() => {
    const onSeek = (e: Event) => {
      const ms = (e as CustomEvent<{ ms?: number }>).detail?.ms;
      if (typeof ms === "number" && Number.isFinite(ms)) seek(ms);
    };
    window.addEventListener(SOURCE_SEEK_EVENT, onSeek);
    return () => window.removeEventListener(SOURCE_SEEK_EVENT, onSeek);
  }, [seek]);

  const nudge = (deltaMs: number) => {
    const el = audio.current;
    if (!el) return;
    const next = Math.min(Math.max(0, el.currentTime * 1000 + deltaMs), length || Infinity);
    el.currentTime = next / 1000;
    setPosition(next);
  };

  // THE PLAYER'S WIRING BELONGS TO THE ELEMENT, NOT TO THE COMPONENT'S MOUNT (10 Nov 2026, the audio freeze). This was a mount-only effect that read
  // `audio.current`; the <audio> element only exists once a URL does, so an element that arrived AFTER mount (the listening copy finishing while the
  // page was open) was never wired: no position, no play state, no length until a reload. A callback ref runs when the element is attached, whenever
  // that is, and its cleanup when it goes (`lib/media-events.ts`).
  const attachMedia = useCallback((el: (HTMLMediaElement & HTMLVideoElement) | null) => {
    audio.current = el;
    if (!el) return;
    const unbind = bindMediaEvents(el, {
      onTime: () => setPosition(el.currentTime * 1000),
      onMeta: () => {
        if (Number.isFinite(el.duration)) setLength(el.duration * 1000);
        // The source just changed under a reader who was listening (the file was chosen again): carry on from where they were.
        const back = carry.current;
        if (back) {
          carry.current = null;
          if (back.ms > 0 && Number.isFinite(el.duration)) el.currentTime = Math.min(back.ms / 1000, el.duration);
          if (back.play) void el.play().catch(() => {});
        }
      },
      onPlay: () => setPlaying(true),
      onPause: () => setPlaying(false),
    });
    return () => {
      unbind();
      audio.current = null;
    };
  }, []);

  // Declared in this order on purpose: in the commit where the source changes, the first effect reads what the reader was doing as of the
  // PREVIOUS commit (the second, which records it, has not run yet).
  const lastSrc = useRef(mediaSrc);
  useEffect(() => {
    if (lastSrc.current === mediaSrc) return;
    lastSrc.current = mediaSrc;
    if (video) carry.current = { ...live.current };
  }, [mediaSrc, video]);
  useEffect(() => {
    live.current = { ms: position, play: playing };
  }, [position, playing]);

  const active = segmentAt(segments, position);
  const shown = chapters && chapters.length > 0 ? chapters : null;

  /* ---- the video stage's controls: shown on hover, focus or a tap, faded after ---- */
  const [hovered, setHovered] = useState(false);
  const [focusedIn, setFocusedIn] = useState(false);
  const [touchShown, setTouchShown] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastPointer = useRef<string>("mouse");
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const poke = () => {
    setTouchShown(true);
    if (touchTimer.current) clearTimeout(touchTimer.current);
    touchTimer.current = setTimeout(() => setTouchShown(false), TOUCH_CONTROLS_MS);
  };
  useEffect(
    () => () => {
      if (touchTimer.current) clearTimeout(touchTimer.current);
    },
    [],
  );
  const controlsVisible = controlsShown({ hovered, focusedIn, touchShown, playing, menuOpen });
  // Only the controls themselves take pointer events (and only while shown): the strips that carry the scrims do not, so a click anywhere else on the
  // picture reaches the video.
  const hit = controlsVisible ? "pointer-events-auto" : "pointer-events-none";
  const togglePlay = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  };
  const stageDown = (e: React.PointerEvent) => {
    lastPointer.current = e.pointerType;
    if (e.pointerType === "mouse") return;
    // Touch: a tap on a control keeps them up a little longer; a tap on the picture shows them, or hides them if they are already up and the
    // video is playing (so the picture can be seen clean). There is no hover to do this for us.
    const onControl = (e.target as HTMLElement).closest("[data-media-controls] button, [data-media-controls] input");
    if (onControl || !controlsVisible) poke();
    else if (playing) {
      if (touchTimer.current) clearTimeout(touchTimer.current);
      setTouchShown(false);
    }
  };

  // Where the bottom of the pinned area is, measured from the top of the scrolling pane, so a row scrolled TO is never left behind it
  // (`scrollMarginTop` on every row). Measured and not guessed: the pinned area's height changes with the viewport and with the tab,
  // and its top is the desktop header's height from `lg`. Zero when nothing is pinned (a short window, below).
  const root = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = pin.current;
    const host = root.current;
    if (!el || !host) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const pinned = style.position === "sticky";
      const top = pinned ? parseFloat(style.top) || 0 : 0;
      host.style.setProperty("--media-pin-bottom", pinned ? `${top + el.offsetHeight}px` : "0px");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  // A row scrolled to clears the pinned area, plus a little air.
  const rowScroll = { scrollMarginTop: "calc(var(--media-pin-bottom, 0px) + 8px)" } as const;

  // The scrubber and the range handles over it: ONE block, used by the audio bar and by the video's overlay, so the two cannot drift apart.
  const scrub = (
  <div className="relative">
    <input
      type="range"
      min={0}
      max={Math.max(length, 1)}
      step={100}
      value={Math.min(position, Math.max(length, 1))}
      disabled={!hasMedia}
      aria-label={words.positionLabel}
      aria-valuetext={`${formatMediaTime(position)} of ${formatMediaTime(length)}`}
      onChange={(e) => {
        const el = audio.current;
        if (!el) return;
        el.currentTime = Number(e.target.value) / 1000;
        setPosition(Number(e.target.value));
      }}
      className="w-full accent-fill-primary"
    />
    {rangeShown && draft && durationMs !== null ? (
      <RangeHandles
        draft={draft}
        trackSpanMs={Math.max(length, durationMs, 1)}
        boundMs={durationMs}
        onDrag={(handle, ms) => setDraft((d) => (d ? dragged(d, handle, ms, durationMs) : d))}
      />
    ) : null}
  </div>
  );

  return (
    <div ref={root} className="mx-auto flex w-full max-w-180 flex-col">
      {/* Audio's element: no picture, so nothing to show, only something to play. A video's element is the one in its stage below. */}
      {!video && audioUrl ? <audio ref={attachMedia} src={audioUrl} preload="metadata" /> : null}

      {/* A video's sentence about where its picture is (`VideoChooser`): not pinned, so it scrolls away with the content like the notice. */}
      {video?.missing ? <div className="pb-4 sm:pb-6">{video.missing}</div> : null}

      {/* Not pinned: it says something about the file, and scrolls away with the content. */}
      {notice ? <div className="pb-6">{notice}</div> : null}

      {/* PINNED (Sam, 9 Nov 2026): the player and the tab pair stay at the top of the pane and the lists scroll under them. The title is
          not here: the page header already carries it. Sticky inside the pane's own scroller, so nothing about seeking, the tabs or the
          live refresh changes: the same elements in the same order, one wrapper around the first two.
          - The ground is `bg/white-0`, the pane's own, so text scrolling under it cannot show through in either theme.
          - From `lg` it sits under the pane's sticky header: `--source-header-h` is that header plus 16px of air (`SourceBody`'s
            `readingTop`), and the air is taken back off. Below `lg` the title is outside the scroller and the top is 0.
          - Only where there is room: in a window under 560px tall a pinned player would leave a sliver for the list, so it scrolls
            with the content there. */}
      <div
        ref={pin}
        data-media-pin=""
        className={`relative z-5 flex flex-col gap-3 bg-bg-white-0 pb-4 sm:gap-4 ${PIN_PLAIN}`}
      >
        {video ? (
          // THE VIDEO PLAYER IS ONE BLOCK, AND IT PINS (Sam, 10 Nov 2026, reversing the earlier call). The controls are INSIDE the picture, YouTube
          // style: they appear when the pointer is over it, when it has keyboard focus, or after a tap on touch (where they fade after a few seconds
          // because there is no hover), and fade when it leaves. While the video is NOT playing they stay (a poster with nothing to press is a still
          // image, and on touch there is no pointer to reveal them): FLAGGED, it is the one place this departs from "fade when it leaves".
          // The picture is a stage, so the pinned block is stage + tabs and nothing else: compact enough to pin, with the lists scrolling under it.
          // Scrims are the ratified `bg/overlay` token (the same black at 40% in both themes) stacked twice behind the controls so white ink holds
          // on a bright frame; the ink is `art/ink`, white in both themes (`text/white-0` would invert to dark ink in dark).
          <div
            data-media-stage=""
            className="group/stage relative aspect-video w-full rounded-18 bg-bg-soft-200"
            onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
            onPointerDown={stageDown}
            onFocus={(e) => setFocusedIn(keyboardFocus(e.target as HTMLElement))}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusedIn(false);
            }}
          >
            <div className="absolute inset-0 overflow-hidden rounded-18">
              <video
                ref={attachMedia}
                src={mediaSrc ?? undefined}
                poster={video.poster ?? undefined}
                preload="metadata"
                playsInline
                onError={() => {
                  if (video.localSrc) video.onLocalError?.();
                }}
                onClick={() => {
                  // A mouse click on the picture plays and pauses. A touch tap only shows the controls (see `stageDown`): the browser also sends
                  // a click after a tap, and it must not toggle play as well.
                  if (lastPointer.current === "mouse") togglePlay();
                }}
                className={`size-full object-contain ${hasMedia ? "cursor-pointer" : ""}`}
              />
            </div>
            <div
              data-media-controls=""
              className={`pointer-events-none absolute inset-0 z-10 flex flex-col justify-between text-art-ink transition-opacity duration-200 ${controlsVisible ? "opacity-100" : "opacity-0"}`}
            >
              <div className="relative flex justify-end rounded-t-18 p-1">
                <span aria-hidden className="absolute inset-0 rounded-t-18 bg-linear-to-b from-bg-overlay to-transparent" />
                <span aria-hidden className="absolute inset-0 rounded-t-18 bg-linear-to-b from-bg-overlay to-transparent" />
                <div className={`relative z-20 ${hit}`}>
                  <MediaMenu
                    onPicture
                    onOpenChange={setMenuOpen}
                    onSelectPart={range ? chooseRange : undefined}
                    selectPartDisabled={durationMs === null || durationMs <= 0}
                    onDelete={onDelete}
                  />
                </div>
              </div>
              <div className="relative flex flex-col gap-1 rounded-b-18 px-3 pb-1 pt-8">
                <span aria-hidden className="absolute inset-0 rounded-b-18 bg-linear-to-t from-bg-overlay to-transparent" />
                <span aria-hidden className="absolute inset-0 rounded-b-18 bg-linear-to-t from-bg-overlay to-transparent" />
                <div className={`relative ${hit}`}>{scrub}</div>
                <div className={`relative flex items-center gap-1 ${hit}`}>
                  <button
                    type="button"
                    onClick={() => nudge(-5000)}
                    disabled={!hasMedia}
                    aria-label="Back 5 seconds"
                    className="h-11 min-w-11 rounded-12 px-2 text-onest-medium-xs hover:bg-bg-overlay disabled:opacity-50"
                  >
                    −5s
                  </button>
                  <button
                    type="button"
                    disabled={!hasMedia}
                    onClick={togglePlay}
                    aria-label={playing ? "Pause" : "Play"}
                    className="flex size-11 items-center justify-center rounded-full hover:bg-bg-overlay disabled:opacity-50"
                  >
                    <Icon name={playing ? "pause" : "play"} className="size-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudge(5000)}
                    disabled={!hasMedia}
                    aria-label="Forward 5 seconds"
                    className="h-11 min-w-11 rounded-12 px-2 text-onest-medium-xs hover:bg-bg-overlay disabled:opacity-50"
                  >
                    +5s
                  </button>
                  <span className="ml-1 text-caption tabular-nums">
                    {formatMediaTime(position)} / {formatMediaTime(length)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 rounded-18 bg-bg-weak-50 p-3 sm:gap-3 sm:p-4">
            <div className="relative flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => nudge(-5000)}
                disabled={!hasMedia}
                aria-label="Back 5 seconds"
                className="h-10 min-w-12 rounded-12 px-3 text-onest-medium-xs text-text-strong-950 hover:bg-hover-weak disabled:text-text-soft-400"
              >
                −5s
              </button>
              <button
                type="button"
                disabled={!hasMedia}
                onClick={() => {
                  const el = audio.current;
                  if (!el) return;
                  if (el.paused) void el.play().catch(() => {});
                  else el.pause();
                }}
                aria-label={playing ? "Pause" : "Play"}
                className="flex size-12 items-center justify-center rounded-full bg-fill-primary text-text-on-primary hover:bg-hover-primary disabled:bg-bg-soft-200 disabled:text-text-soft-400"
              >
                <Icon name={playing ? "pause" : "play"} className="size-6" />
              </button>
              <button
                type="button"
                onClick={() => nudge(5000)}
                disabled={!hasMedia}
                aria-label="Forward 5 seconds"
                className="h-10 min-w-12 rounded-12 px-3 text-onest-medium-xs text-text-strong-950 hover:bg-hover-weak disabled:text-text-soft-400"
              >
                +5s
              </button>
              {/* The vertical dots, at the player bar's far right (the frame): Select Part and Delete, nothing else. */}
              {/* z-20, and no transform: a transform would make this its own stacking context, and the menu's own z-index would then only order
                  it inside this box, so the scrubber (later, and positioned) would paint over it and swallow its clicks. */}
              <div className="absolute inset-y-0 right-0 z-20 flex items-center">
                <MediaMenu
                  onSelectPart={range ? chooseRange : undefined}
                  selectPartDisabled={durationMs === null || durationMs <= 0}
                  onDelete={onDelete}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              {scrub}
              <div className="flex justify-between text-caption text-text-sub-600">
                <span>{formatMediaTime(position)}</span>
                <span>{formatMediaTime(length)}</span>
              </div>
            </div>
          </div>
        )}


        <div role="tablist" aria-label={words.tabsLabel} className="flex items-center gap-1 self-start rounded-12 bg-bg-weak-50 p-1">
          {(
            [
              ["chapters", "Chapters"],
              ["transcripts", "Transcripts"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`rounded-10 px-4 py-2 text-ui-label ${
                tab === value ? "bg-bg-white-0 text-text-strong-950" : "text-text-sub-600 hover:text-text-strong-950"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* THE FROM/TO ROW DOES NOT PIN (Sam, 11 Nov 2026): it scrolls away with the list. The range stays obvious without it, because the handles are on the
          scrubber and the scrubber is pinned. It sits first in the list, and choosing a part brings it into view (below). */}
      {rangeShown && draft ? (
        <div ref={rangeRowRef} style={rowScroll} className="pb-4 sm:pb-6">
          {rangeShown && draft ? (
            <RangeRow
              draft={draft}
              onChange={(field, text) => setDraft((d) => (d ? typed(d, field, text) : d))}
              onSettle={(field) => setDraft((d) => (d ? settled(d, field) : d))}
              durationMs={durationMs}
              canApply={canApply}
              saving={saving}
              failed={saveFailed}
              onApply={() => void applyRange()}
              onClear={() => void clearRange()}
              noun={noun}
            />
          ) : null}
        </div>
      ) : null}

      {tab === "chapters" ? (
        shown ? (
          <ol className="flex flex-col gap-6">
            {shown.map((c) => (
              <li key={`${c.start_ms}-${c.end_ms}`} className="flex flex-col gap-2" style={rowScroll}>
                <TimeChip ms={c.start_ms} onSeek={seek} />
                <h2 className="text-card-title text-text-strong-950">{c.title}</h2>
                <p className="text-body text-text-sub-600">{c.description}</p>
              </li>
            ))}
          </ol>
        ) : pending && waitLost ? (
          waitLost
        ) : (
          // Mine, flagged. An empty tab that says so beats chapters nobody can vouch for. While the work is still going it says "not yet".
          <p className="text-body text-text-sub-600">
            {pending
              ? segments.length > 0
                ? words.chaptersPending
                : words.transcriptPending
              : EMPTY_SENTENCE(words)[chaptersEmptyKind(chapters, chaptersOutcome)]}
          </p>
        )
      ) : segments.length > 0 ? (
        <ol className="flex flex-col gap-4">
          {segments.map((s) => (
            <li key={s.id} className="flex flex-col items-start gap-1.5" style={rowScroll}>
              <TimeChip ms={s.start_ms} onSeek={seek} />
              <p className={`text-body ${active?.id === s.id ? ACTIVE_LINE : "text-text-sub-600"}`}>{s.text}</p>
            </li>
          ))}
        </ol>
      ) : pending && waitLost ? (
        waitLost
      ) : (
        <p className="text-body text-text-sub-600">{pending ? words.transcriptPending : words.noTranscript}</p>
      )}
    </div>
  );
}

function TimeChip({ ms, onSeek }: { ms: number; onSeek: (ms: number) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSeek(ms)}
      aria-label={`Play from ${formatMediaTime(ms)}`}
      className="self-start rounded-6 bg-bg-weak-50 px-2 py-1 text-micro-label text-text-sub-600 hover:bg-hover-weak hover:text-text-strong-950"
    >
      {formatMediaTime(ms)}
    </button>
  );
}

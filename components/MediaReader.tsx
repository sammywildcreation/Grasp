"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { formatMediaTime, segmentAt } from "@/lib/media-time";
import { SOURCE_SEEK_EVENT } from "@/lib/source-view";
import { mediaReaderCopy } from "@/lib/media-reader-copy";
import type { MediaNoun } from "@/lib/source-noun";

/**
 * The line being spoken, in the Transcripts tab (9 Nov 2026). In dark it goes from muted grey to full white, a jump anyone can see, and
 * that stays exactly as it was. In light the same move is grey to black, which is barely a change, so there it takes orange/600: the
 * lightest step of the ramp that reads as text on white-0 (5.04:1; orange/500 is 3.16:1). Read aloud marks the current sentence in the
 * same colour family, an orange band (`::highlight(grasp-read)`), so "orange" already means "this is the line right now".
 */
export const ACTIVE_LINE = "text-orange-600 dark:text-text-strong-950";

export type MediaSegment = { id: number; text: string; start_ms: number; end_ms: number };
export type MediaChapter = { title: string; start_ms: number; end_ms: number; description: string };

type Tab = "chapters" | "transcripts";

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
  durationMs,
  segments,
  chapters,
  noun,
  notice,
  pending = false,
  initialTab = "chapters",
}: {
  audioUrl: string | null;
  durationMs: number | null;
  segments: MediaSegment[];
  /** Null: no chapters were written for this recording. [] and null read the same to a reader and are told apart only in the data. */
  chapters: MediaChapter[] | null;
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
  /** The tab shown first. Chapters unless a caller (a test) says otherwise: the reader's choice is this component's own state after that. */
  initialTab?: Tab;
}) {
  const words = mediaReaderCopy(noun);
  const audio = useRef<HTMLAudioElement>(null);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [length, setLength] = useState(durationMs ?? 0);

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

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    const onTime = () => setPosition(el.currentTime * 1000);
    const onMeta = () => Number.isFinite(el.duration) && setLength(el.duration * 1000);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onPause);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onPause);
    };
  }, []);

  const active = segmentAt(segments, position);
  const shown = chapters && chapters.length > 0 ? chapters : null;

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

  return (
    <div ref={root} className="mx-auto flex w-full max-w-180 flex-col">
      {audioUrl ? <audio ref={audio} src={audioUrl} preload="metadata" /> : null}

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
        className="relative z-5 flex flex-col gap-3 bg-bg-white-0 pb-4 sm:gap-4 [@media(min-height:560px)]:sticky [@media(min-height:560px)]:top-0 lg:[@media(min-height:560px)]:top-[calc(var(--source-header-h,16px)_-_16px)]"
      >
        <div className="flex flex-col gap-2 rounded-18 bg-bg-weak-50 p-3 sm:gap-3 sm:p-4">
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => nudge(-5000)}
              disabled={!audioUrl}
              aria-label="Back 5 seconds"
              className="h-10 min-w-12 rounded-12 px-3 text-onest-medium-xs text-text-strong-950 hover:bg-hover-weak disabled:text-text-soft-400"
            >
              −5s
            </button>
            <button
              type="button"
              disabled={!audioUrl}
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
              disabled={!audioUrl}
              aria-label="Forward 5 seconds"
              className="h-10 min-w-12 rounded-12 px-3 text-onest-medium-xs text-text-strong-950 hover:bg-hover-weak disabled:text-text-soft-400"
            >
              +5s
            </button>
          </div>

          <div className="flex flex-col gap-1">
            <input
              type="range"
              min={0}
              max={Math.max(length, 1)}
              step={100}
              value={Math.min(position, Math.max(length, 1))}
              disabled={!audioUrl}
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
            <div className="flex justify-between text-caption text-text-sub-600">
              <span>{formatMediaTime(position)}</span>
              <span>{formatMediaTime(length)}</span>
            </div>
          </div>
        </div>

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
        ) : (
          // Mine, flagged. An empty tab that says so beats chapters nobody can vouch for. While the work is still going it says "not yet".
          <p className="text-body text-text-sub-600">
            {pending ? (segments.length > 0 ? words.chaptersPending : words.transcriptPending) : words.chaptersEmpty}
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
      className="rounded-6 bg-bg-weak-50 px-2 py-1 text-micro-label text-text-sub-600 hover:bg-hover-weak hover:text-text-strong-950"
    >
      {formatMediaTime(ms)}
    </button>
  );
}

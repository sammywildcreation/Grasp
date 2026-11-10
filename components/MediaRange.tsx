"use client";

import { useRef } from "react";
import { Icon } from "./Icon";
import { Input } from "./Input";
import {
  draftState,
  formatRangeTime,
  fractionOf,
  rangeProblemLine,
  timeAt,
  type RangeDraft,
} from "@/lib/media-range";

/**
 * The two halves of choosing a range (AUDIO-VIDEO-UI.md 2.6; Sam's frame `Audio Trim Audio`, node 5598:17734): the handles ON the
 * scrubber, and the row UNDER the player. They are views of ONE draft (`lib/media-range.ts`), so typing moves the handles and dragging
 * rewrites the fields, whichever is touched.
 *
 * A range scopes generation and nothing else. It never hides the chapters or the transcript, never cuts the file.
 */

/**
 * Drawn over the scrubber, never in its way: the layer ignores the pointer, and only the two handles take it, so pressing the track still
 * seeks. Orange/400 handles, a hairline of the same orange along the top and bottom joining them, and the chosen stretch solid dark
 * between (the frame's `bg/strong-950`).
 *
 * THE TRACK IS INSET 8px EACH SIDE: that is where the native slider's thumb travels from end to end in Chrome (a 16px thumb), so the
 * playhead and the handles agree there. Firefox's and Safari's thumbs are wider, so at the very ends the playhead can sit a few pixels off
 * a handle there; the handles agree with the fields and with each other everywhere.
 */
export function RangeHandles({
  draft,
  trackSpanMs,
  boundMs,
  onDrag,
}: {
  draft: RangeDraft;
  /** What the track's full width stands for. */
  trackSpanMs: number;
  /** The source's own length: nothing is chosen past it. */
  boundMs: number;
  onDrag: (handle: "from" | "to", ms: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const from = fractionOf(draft.fromMs, trackSpanMs) * 100;
  const to = fractionOf(draft.toMs, trackSpanMs) * 100;
  const left = Math.min(from, to);
  const right = Math.max(from, to);

  return (
    <div ref={track} data-range-track="" className="pointer-events-none absolute inset-x-2 inset-y-0">
      <div
        data-range-region=""
        className="absolute top-1/2 h-6 -translate-y-1/2 rounded-6 border-y border-orange-400"
        style={{ left: `calc(${left}% - 3px)`, width: `calc(${right - left}% + 6px)` }}
      >
        <div data-range-chosen="" className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-bg-strong-950" />
      </div>
      {(["from", "to"] as const).map((handle) => {
        const ms = handle === "from" ? draft.fromMs : draft.toMs;
        const at = handle === "from" ? from : to;
        const put = (clientX: number) => {
          const box = track.current?.getBoundingClientRect();
          if (box) onDrag(handle, timeAt(clientX - box.left, box.width, trackSpanMs));
        };
        return (
          <div
            key={handle}
            role="slider"
            tabIndex={0}
            data-range-handle={handle}
            aria-label={handle === "from" ? "Part starts at" : "Part ends at"}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={boundMs}
            // A time typed past the end is not a handle position: the handle stands at the end, and says so.
            aria-valuenow={Math.min(ms, boundMs)}
            aria-valuetext={formatRangeTime(Math.min(ms, boundMs))}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              put(e.clientX);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) put(e.clientX);
            }}
            onPointerUp={(e) => e.currentTarget.releasePointerCapture(e.pointerId)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 10_000 : 1000;
              const delta = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -step : e.key === "ArrowRight" || e.key === "ArrowUp" ? step : 0;
              if (delta !== 0) {
                e.preventDefault();
                onDrag(handle, ms + delta);
              } else if (e.key === "Home") {
                e.preventDefault();
                onDrag(handle, 0); // the drag rule keeps "to" a second past "from"
              } else if (e.key === "End") {
                e.preventDefault();
                onDrag(handle, boundMs);
              }
            }}
            className="pointer-events-auto absolute top-1/2 flex h-8 w-6 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center"
            style={{ left: `${at}%` }}
          >
            <span className="flex h-6 w-1.5 items-center justify-center rounded-full bg-orange-400">
              <span className="h-3 w-0.5 rounded-full bg-art-ink" />
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * `From*` [ 0:20 ]  `To*` [ 1:20 ]  Select Part  Clear. Both times are required, and the fields stay on the clock the rest of the player
 * speaks. `Select Part` (orange) applies; `Clear` (muted) throws the range away and puts the media back to full length.
 *
 * Select Part is off until there is something to apply: both fields are times, "to" is after "from", the range is inside the file, and it
 * is not what is already applied. When both fields are times and the pair is wrong, a line says which way; a half-typed field says nothing
 * and goes back to its handle's time when it loses focus.
 *
 * INK. The frame draws "Select Part" in orange/500, which is 3.16:1 on white and fails for text; it takes orange/600 (5.04:1), the step
 * the active transcript line took for the same reason, and the token carries dark's own 600.
 */
export function RangeRow({
  draft,
  onChange,
  onSettle,
  durationMs,
  canApply,
  saving,
  failed,
  onApply,
  onClear,
  noun,
}: {
  draft: RangeDraft;
  onChange: (field: "from" | "to", text: string) => void;
  onSettle: (field: "from" | "to") => void;
  durationMs: number | null;
  canApply: boolean;
  saving: boolean;
  failed: boolean;
  onApply: () => void;
  onClear: () => void;
  noun: string;
}) {
  const state = draftState(draft, durationMs);
  const problem = state.kind === "invalid" ? rangeProblemLine(state.problem, noun) : null;

  return (
    <div data-range-row="" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-4 sm:gap-y-3">
        {(["from", "to"] as const).map((field) => (
          <label key={field} className="flex items-center gap-2 text-onest-medium-xs text-text-strong-950">
            <span>
              {field === "from" ? "From" : "To"}
              <span aria-hidden className="text-state-error-base">*</span>
            </span>
            <span className="block w-20 sm:w-24">
              <Input
                type="text"
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                required
                placeholder="0:00"
                value={field === "from" ? draft.fromText : draft.toText}
                disabled={saving}
                invalid={problem !== null}
                onChange={(e) => onChange(field, e.target.value)}
                onBlur={() => onSettle(field)}
                className="px-2.5 py-2 sm:px-3 sm:py-2.5"
              />
            </span>
          </label>
        ))}
        <button
          type="button"
          disabled={!canApply || saving}
          onClick={onApply}
          className="text-onest-medium-md text-orange-600 transition-colors hover:underline disabled:cursor-not-allowed disabled:text-text-soft-400 disabled:no-underline"
        >
          Select Part
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onClear}
          className="flex items-center gap-1.5 text-onest-medium-md text-text-sub-600 transition-colors hover:text-text-strong-950 disabled:cursor-not-allowed disabled:text-text-soft-400"
        >
          <Icon name="cancel-01" className="size-6" />
          Clear
        </button>
      </div>
      {problem ? (
        <p role="alert" className="text-small text-state-error-text">
          {problem}
        </p>
      ) : null}
      {failed ? (
        <p role="alert" className="text-small text-state-error-text">
          {/* Mine, flagged: nothing was drawn for a range that could not be saved. */}
          Couldn&apos;t save that part. Try again.
        </p>
      ) : null}
    </div>
  );
}

"use client";

import { Icon } from "./Icon";
import { formatMediaTime } from "@/lib/media-time";
import { seekSourceTime } from "@/lib/source-view";

/**
 * A summary section's citation for a recording: the stretch of audio it came from. The page chip's counterpart, in
 * the same shape and for the same reason: every generated point carries where it came from so it can be checked, and
 * for a recording the check is to listen. Tapping it plays the recording from the start of that stretch.
 *
 * The accessible name says what pressing does, as the transcript's time chips do ("Play from 4:00"). There is no
 * disclaimer about the words being machine-written: playing the audio is the correction.
 */
export function TimeRangeChip({ startMs, endMs }: { startMs: number; endMs: number }) {
  return (
    <button
      type="button"
      onClick={() => seekSourceTime(startMs)}
      aria-label={`Play from ${formatMediaTime(startMs)}`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-6 border border-stroke-soft-200 bg-bg-white-0 px-2 py-px text-caption font-medium text-text-strong-950 transition-colors hover:bg-hover-weak"
    >
      <Icon name="copy-link" className="size-3.5 text-text-sub-600" />
      {formatMediaTime(startMs)}–{formatMediaTime(endMs)}
    </button>
  );
}

"use client";

import { MediaReader } from "./MediaReader";
import type { MediaRange } from "@/lib/media-range";

/**
 * The player with its menu and range, for the style guide only. The style guide is a server component and cannot hand a client
 * component a function, and its handlers must not reach the server (a gallery that can save a range or delete a source is a gallery that
 * can do harm). Saving here just says yes after a moment, and Delete does nothing.
 */
export function MediaReaderRangePreview({ applied, durationMs }: { applied: MediaRange | null; durationMs: number }) {
  const ok = () => new Promise<{ ok: boolean }>((resolve) => setTimeout(() => resolve({ ok: true }), 250));
  return (
    <MediaReader
      audioUrl={null}
      durationMs={durationMs}
      segments={[
        { id: 0, text: "Today we look at how a venture shows that the change it claims is real.", start_ms: 0, end_ms: 6200 },
        { id: 1, text: "First, outputs and outcomes.", start_ms: 6200, end_ms: 9800 },
      ]}
      chapters={[{ title: "Why proof matters", start_ms: 0, end_ms: 9800, description: "What a funder wants to see before they believe a claim." }]}
      noun="audio"
      range={{ applied, onApply: ok, onClear: ok }}
      onDelete={() => {}}
    />
  );
}

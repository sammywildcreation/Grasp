"use client";

import { useEffect, useState } from "react";
import { MediaReader } from "./MediaReader";

/** Three seconds of a quiet tone as a WAV: a real, playable file the style guide can hand to the player with no server. */
function toneUrl(): string {
  const rate = 8000;
  const n = rate * 3;
  const b = new ArrayBuffer(44 + n * 2);
  const v = new DataView(b);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 3000), true);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}

/**
 * An audio source whose listening copy arrives AFTER the page is open: the player mounts with no URL, and the URL turns up a moment later with the
 * component KEPT (as `router.refresh()` does). That is the scenario in which the player used to freeze, and `npm run check:player` plays it in a real
 * browser. For the style guide only.
 */
export function LateAudioPreview({ afterMs = 600 }: { afterMs?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setUrl(toneUrl()), afterMs);
    return () => clearTimeout(t);
  }, [afterMs]);
  return (
    <div data-late-audio="" data-url-arrived={url ? "yes" : "no"}>
      <MediaReader audioUrl={url} durationMs={3000} segments={[]} chapters={null} noun="audio" />
    </div>
  );
}

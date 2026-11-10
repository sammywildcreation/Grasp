"use client";

import { useEffect, useState } from "react";
import { MediaReader } from "./MediaReader";

/**
 * A video playing from a file in this tab, for the style guide only (10 Nov 2026). A real twenty-four-second WebM is BUILT in the browser (an animated gradient
 * with a running clock, with the same library the app squeezes with) and played from a `blob:` URL: the same path a file the reader chose takes, so the
 * overlay's controls, their fade on hover and on a tap, and the pinned height can be seen and measured on a video that actually plays. Nothing here
 * reaches the server.
 */
async function makeClip(): Promise<string | null> {
  try {
    const mb = await import("mediabunny");
    const W = 640, H = 360, fps = 5, seconds = 24;
    if (!(await mb.canEncodeVideo("vp9", { width: W, height: H, bitrate: 600_000 }))) return null;
    const canvas = new OffscreenCanvas(W, H);
    const ctx = canvas.getContext("2d")!;
    const output = new mb.Output({ format: new mb.WebMOutputFormat(), target: new mb.BufferTarget() });
    const src = new mb.CanvasSource(canvas, { codec: "vp9", bitrate: 600_000 });
    output.addVideoTrack(src, { frameRate: fps });
    await output.start();
    for (let i = 0; i < seconds * fps; i++) {
      const t = i / fps;
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, `hsl(${(t * 40) % 360} 80% 55%)`);
      g.addColorStop(1, "#2a5bd7");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff";
      ctx.font = "56px sans-serif";
      ctx.fillText(`Grasp ${t.toFixed(1)}s`, 40, 200);
      await src.add(t, 1 / fps);
    }
    await output.finalize();
    return URL.createObjectURL(new Blob([output.target.buffer!], { type: "video/webm" }));
  } catch {
    return null;
  }
}

const ok = () => new Promise<{ ok: boolean }>((resolve) => setTimeout(() => resolve({ ok: true }), 150));

export function LocalVideoPreview() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let made: string | null = null;
    let alive = true;
    void makeClip().then((u) => {
      made = u;
      if (alive) setUrl(u);
      else if (u) URL.revokeObjectURL(u);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, []);
  return (
    <div data-local-video="" data-ready={url ? "yes" : "no"} className="h-[560px] overflow-y-auto rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4 sm:p-6">
      <MediaReader
        audioUrl={null}
        durationMs={24000}
        initialTab="transcripts"
        segments={Array.from({ length: 40 }, (_, i) => ({
          id: i,
          text: `Line ${i + 1}: the speaker explains how an output is what a programme produces and an outcome is what changes for the people it reaches.`,
          start_ms: i * 600,
          end_ms: (i + 1) * 600,
        }))}
        chapters={null}
        noun="video"
        onDelete={() => {}}
        range={{ applied: null, onApply: ok, onClear: ok }}
        video={{ poster: null, localSrc: url }}
      />
    </div>
  );
}

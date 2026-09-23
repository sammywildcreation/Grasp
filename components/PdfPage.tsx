"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Piece one: prove pdfjs renders a real page in this app.
 *
 * The worker is the part that usually breaks. pdfjs refuses to run if the
 * worker's version differs from the library's by even a patch, and the usual
 * ways of wiring it — a CDN URL, a file copied into public/ — pin a version by
 * hand that then drifts on the next npm install. Resolving it with
 * `new URL(..., import.meta.url)` makes the bundler take the worker out of the
 * same installed package as the library, so the two cannot disagree.
 *
 * Deliberately not yet: multiple pages, virtualisation, the text layer,
 * scroll-to-page, or the dark treatment.
 */
export function PdfPage({ url, pageNumber = 1 }: { url: string; pageNumber?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Kept so an unmount mid-render does not draw onto a detached canvas.
    let task: { cancel: () => void } | null = null;

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");

        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();

        const pdf = await pdfjs.getDocument({ url }).promise;
        if (cancelled) return;

        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        // Render at device resolution, then let CSS scale it back down, or the
        // page is soft on any screen worth reading on.
        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: 1 });
        const scaled = page.getViewport({ scale: dpr });

        canvas.width = Math.floor(scaled.width);
        canvas.height = Math.floor(scaled.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        // pdfjs 6 takes the canvas itself; canvasContext is optional now and
        // passing only the context is a type error, not a runtime surprise.
        const render = page.render({ canvas, viewport: scaled });
        task = render;
        await render.promise;

        if (!cancelled) {
          setMeta(
            `pdfjs ${pdfjs.version} · ${pdf.numPages} pages · page ${pageNumber} at ${Math.floor(viewport.width)}×${Math.floor(viewport.height)}`,
          );
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [url, pageNumber]);

  if (error) {
    return (
      <div className="rounded-14 border-l-[3px] border-state-error-base bg-bg-weak-50 px-5 py-4">
        <p className="text-ui-label text-text-strong-950">
          The PDF could not be rendered
        </p>
        <p className="mt-1 text-small text-text-sub-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      {/* The page is a printed artifact: white in both themes, dimmed rather
          than inverted in dark. The chrome around it follows the theme. */}
      <canvas
        ref={canvasRef}
        className="max-w-full rounded-6 bg-white shadow-sm dark:brightness-[0.85]"
      />
      {meta ? <p className="text-caption text-text-soft-400">{meta}</p> : null}
    </div>
  );
}

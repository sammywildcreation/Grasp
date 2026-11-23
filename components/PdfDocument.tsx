"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  guardTextLayerSelection,
  setTextLayerScale,
} from "@/lib/pdf-text-layer";
import { PDF_LOAD_COPY, isConnectionError, partialBody, partialTitle, viewOf } from "@/lib/pdf-load";
import { PdfLoadNotice, PdfSkeleton } from "./PdfLoadNotice";

/**
 * The whole document, virtualised, with selectable text.
 *
 * A forty-page PDF is forty canvases. Rendering them all is both slow and a
 * lot of memory — each page at device resolution is several megabytes of
 * bitmap — so only pages near the viewport are drawn, and pages that scroll
 * well away are cleared again. Every page keeps its true height whether drawn
 * or not, so the scrollbar never lies and never jumps.
 *
 * Each page carries an invisible text layer positioned over the canvas. That
 * is what makes the text selectable, and read-aloud will depend on it later,
 * so it is load-bearing rather than a nicety.
 */

type PageSize = { width: number; height: number };
const NO_SIZES: PageSize[] = [];

/** How far outside the viewport to keep pages drawn, as a fraction of it. */
const RENDER_MARGIN = "150%";

function PdfPageView({
  doc,
  pageNumber,
  size,
  scale,
  active,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  size: PageSize;
  scale: number;
  active: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const textDiv = textRef.current;
    if (!canvas || !textDiv) return;

    if (!active) {
      // Give the bitmap back. Setting width to 0 frees it; leaving the canvas
      // in place keeps the layout stable.
      canvas.width = 0;
      canvas.height = 0;
      textDiv.replaceChildren();
      return;
    }

    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    let release: (() => void) | null = null;

    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;

      const viewport = page.getViewport({ scale });
      const outputScale = window.devicePixelRatio || 1;

      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const render = page.render({
        canvas,
        viewport,
        // Draw at device resolution; CSS scales it back. Without this the page
        // is soft on any screen worth reading on.
        transform:
          outputScale !== 1
            ? [outputScale, 0, 0, outputScale, 0, 0]
            : undefined,
      });
      task = render;

      try {
        await render.promise;
      } catch {
        return; // cancelled by scrolling away
      }
      if (cancelled) return;

      // The text layer uses the CSS-pixel viewport, not the device-scaled one,
      // or every span lands at the wrong place.
      textDiv.replaceChildren();
      // Before anything is laid out: every span's font-size is computed from
      // this, and without it each one silently falls back to 16px.
      setTextLayerScale(textDiv, viewport.scale);
      pdfjs.setLayerDimensions(textDiv, viewport);
      const textContent = await page.getTextContent();
      if (cancelled) return;

      const textLayer = new pdfjs.TextLayer({
        textContentSource: textContent,
        container: textDiv,
        viewport,
      });
      await textLayer.render();
      if (cancelled) return;

      // What the viewer adds around the layer and the core TextLayer does not:
      // keeps a drag through the gaps between spans from snapping to the end
      // of the page.
      release = guardTextLayerSelection(textDiv);
    })();

    return () => {
      cancelled = true;
      task?.cancel();
      release?.();
    };
  }, [doc, pageNumber, scale, active]);

  return (
    <div
      // What a page chip scrolls to. The container exists for every page from
      // the first paint, drawn or not, so a chip can reach page 40 of 40.
      id={`pdf-page-${pageNumber}`}
      data-page={pageNumber}
      className="relative flex flex-col items-center"
      style={{
        width: size.width,
        height: size.height,
        scrollMarginTop: "var(--source-header-h, 0px)",
      }}
    >
      {/* White in both themes, dimmed in dark rather than inverted: a PDF is a
          printed artifact and paper is white. */}
      <canvas
        ref={canvasRef}
        className="rounded-6 bg-white shadow-sm dark:brightness-[0.85]"
        style={{ width: size.width, height: size.height }}
      />
      <div ref={textRef} className="textLayer" />
    </div>
  );
}

export function PdfDocument({
  url,
  zoom = 1,
}: {
  url: string;
  /**
   * Page zoom, 1 to 2, multiplying the fit-to-width scale.
   *
   * The same control that scales text in the Text view, doing the sensible
   * thing here: "make this bigger" means the page, because there is no text of
   * ours to grow. Canvases re-render at the new scale, which is what the
   * virtualiser already does when a page comes back into view.
   */
  zoom?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  // What the last finished load got: the document, the pages it measured, and whether it stopped early. `attempt` is bumped by the retry buttons;
  // a result from an older attempt is "still loading", which is derived rather than set in an effect.
  const [result, setResult] = useState<{
    attempt: number;
    doc: PDFDocumentProxy | null;
    sizes: PageSize[];
    total: number;
    failed: boolean;
    connection: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [scale, setScale] = useState(1);
  const [active, setActive] = useState<Set<number>>(new Set([1]));
  const doc = result?.doc ?? null;
  const sizes = useMemo(() => result?.sizes ?? NO_SIZES, [result]);
  const loading = !result || result.attempt !== attempt;

  // Load the document and measure every page once, so the scroll height is
  // right from the first paint rather than growing as pages render. A load
  // that stops part-way keeps the pages it measured (23 Nov 2026): they are
  // real, and they stay on screen under the notice.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const measured: PageSize[] = [];
      let loaded: PDFDocumentProxy | null = null;
      let total = 0;
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();

        loaded = await pdfjs.getDocument({ url }).promise;
        if (cancelled) return;
        total = loaded.numPages;

        for (let n = 1; n <= total; n++) {
          const page = await loaded.getPage(n);
          const { width, height } = page.getViewport({ scale: 1 });
          measured.push({ width, height });
        }
        if (cancelled) return;
        setResult({ attempt, doc: loaded, sizes: measured, total, failed: false, connection: false });
      } catch (e) {
        if (cancelled) return;
        // The raw error is for the console, never the screen.
        console.error("[pdf] the document did not load completely:", e);
        setResult({
          attempt,
          doc: loaded,
          sizes: measured,
          total,
          failed: true,
          connection: isConnectionError(e, typeof navigator === "undefined" ? undefined : navigator.onLine),
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [url, attempt]);

  // Fit the page to the pane, and follow it when the pane changes width.
  const fit = useCallback(() => {
    const container = containerRef.current;
    if (!container || sizes.length === 0) return;
    const available = container.clientWidth - 32;
    if (available > 0) setScale((available / sizes[0].width) * zoom);
  }, [sizes, zoom]);

  useEffect(() => {
    fit();
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    return () => observer.disconnect();
  }, [fit]);

  // Draw what is near the viewport, clear what is not.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || sizes.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setActive((previous) => {
          const next = new Set(previous);
          for (const entry of entries) {
            const page = Number(
              (entry.target as HTMLElement).dataset.page ?? "0",
            );
            if (!page) continue;
            if (entry.isIntersecting) next.add(page);
            else next.delete(page);
          }
          return next;
        });
      },
      { root: null, rootMargin: RENDER_MARGIN, threshold: 0 },
    );

    for (const el of container.querySelectorAll("[data-page]")) {
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sizes]);

  // A retry in flight keeps what is on screen and holds the button; the first load shows the skeleton.
  const shown = result ? viewOf({ failed: result.failed, opened: result.sizes.length, total: result.total, connection: result.connection }) : null;
  const retry = () => setAttempt((n) => n + 1);

  if (shown?.kind === "failed") {
    return (
      <PdfLoadNotice title={PDF_LOAD_COPY.failedTitle} action={PDF_LOAD_COPY.tryAgain} busy={loading} onAction={retry} />
    );
  }

  return (
    <div ref={containerRef} className="flex flex-col items-center gap-6" aria-busy={loading || undefined}>
      {!result ? <PdfSkeleton /> : null}
      {doc && sizes.length > 0
        ? sizes.map((size, i) => (
            <PdfPageView
              key={i + 1}
              doc={doc}
              pageNumber={i + 1}
              size={{ width: size.width * scale, height: size.height * scale }}
              scale={scale}
              active={active.has(i + 1)}
            />
          ))
        : null}
      {shown?.kind === "partial" ? (
        <PdfLoadNotice
          title={partialTitle(shown.opened, shown.total)}
          body={partialBody(shown.connection)}
          action={PDF_LOAD_COPY.loadRest}
          busy={loading}
          onAction={retry}
        />
      ) : null}
    </div>
  );
}

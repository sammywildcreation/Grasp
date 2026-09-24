"use client";

import { useState, type ReactNode } from "react";
import { PdfDocument } from "./PdfDocument";
import { SegmentedControl } from "./SegmentedControl";
import {
  rememberSourceView,
  sourceViewOptions,
  type SourceView,
} from "@/lib/source-view";

/**
 * A source, read either way: Document is the rendered PDF, Text is what was
 * extracted from it.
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
 */
export function SourceBody({
  title,
  pageCount,
  pdfUrl,
  text,
  initialView,
}: {
  title: string;
  pageCount: number | null;
  /** Null when there is no file behind the source; Text is then the only view. */
  pdfUrl: string | null;
  /**
   * Server-rendered and always shipped, in both views. It is a fraction of the
   * PDF's size, and withholding it would cost a round trip on every toggle.
   */
  text: ReactNode;
  initialView: SourceView;
}) {
  const view: SourceView = pdfUrl ? initialView : "text";
  const [current, setCurrent] = useState<SourceView>(view);
  const [pdfMounted, setPdfMounted] = useState(view === "document");

  function choose(next: SourceView) {
    setCurrent(next);
    if (next === "document") setPdfMounted(true);
    rememberSourceView(next);
  }

  return (
    <div className="flex flex-col">
      {/* Sticky so the toggle is still reachable forty pages down. The frames
          do not draw this header — the document screens have no toggle in them
          — so its treatment is a build-time decision. */}
      <header className="sticky top-0 z-10 flex items-start justify-between gap-6 border-b border-stroke-soft-200 bg-bg-white-0 px-8 py-6">
        <div className="min-w-0">
          <h1 className="truncate text-page-title font-display text-text-strong-950">
            {title}
          </h1>
          {pageCount ? (
            <p className="mt-2 text-small text-text-soft-400">
              {pageCount} pages
            </p>
          ) : null}
        </div>

        {pdfUrl ? (
          <SegmentedControl
            label="View"
            size="md"
            options={sourceViewOptions}
            value={current}
            onChange={choose}
          />
        ) : null}
      </header>

      <div className="p-8">
        {pdfMounted && pdfUrl ? (
          <div hidden={current !== "document"}>
            <PdfDocument url={pdfUrl} />
          </div>
        ) : null}

        {current === "text" ? (
          <div className="flex flex-col gap-6">{text}</div>
        ) : null}
      </div>
    </div>
  );
}

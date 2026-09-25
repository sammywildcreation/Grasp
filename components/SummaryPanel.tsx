"use client";

import { useState } from "react";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { PageChip } from "./PageChip";
import { ProcessingState } from "./ProcessingState";
import { createClient } from "@/lib/supabase/client";
import { startSummary } from "@/app/(app)/actions";
import { isStalled } from "@/lib/stall";
import { useWatchedRow } from "@/lib/use-watched-row";
import { formatPagesCovered } from "@/lib/page-range";

export type Section = { heading: string; body: string; cite: { page: number } };

export type SummaryState = {
  status: "none" | "pending" | "processing" | "ready" | "partial" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  overview: string;
  sections: Section[];
  updatedAt: string | null;
  /** Chunks summarised so far, and in total. Zero before the first batch. */
  progressDone: number;
  progressTotal: number;
};

/**
 * Failure copy.
 *
 * These words are mine, not the design's — Sam is drawing these states. They
 * exist because the alternative is one "something went wrong" covering causes
 * that are completely different problems to the person reading them.
 *
 * no_credit is the one that earns its keep: an exhausted Anthropic balance is
 * not a bug in this app, and saying so plainly is the difference between
 * topping up an account and spending an hour debugging working code.
 */
const FAILURES: Record<string, { title: string; body: string; retry: boolean }> = {
  no_credit: {
    title: "Generation is unavailable right now",
    body: "The service that writes summaries has no credit left on its account. Nothing is wrong with your document — it is still here, and generating will work again once the account is topped up.",
    retry: false,
  },
  generation_auth_failed: {
    title: "Generation is unavailable right now",
    body: "Grasp could not sign in to the service that writes summaries. This is a configuration problem on our side, not a problem with your document.",
    retry: false,
  },
  generation_rate_limited: {
    title: "Too many requests at once",
    body: "The service that writes summaries is busy. Your document is safe — try again in a minute.",
    retry: true,
  },
  generation_overloaded: {
    title: "The service is overloaded",
    body: "The service that writes summaries is temporarily overloaded. Your document is safe — try again shortly.",
    retry: true,
  },
  all_citations_rejected: {
    title: "That summary could not be trusted",
    body: "Every section came back citing a part of the document that does not exist, so none of it could be checked. Rather than show you a summary whose page numbers might be wrong, Grasp threw it away.",
    retry: true,
  },
  no_text: {
    title: "There is no text to summarise",
    body: "This source has no extracted text yet.",
    retry: false,
  },
};

const GENERIC = {
  title: "That did not work",
  body: "The summary could not be generated. Your document is safe.",
  retry: true,
};

/**
 * A job that outlived any worker that could still be running it. Saying so is
 * the only honest option: the row will never change on its own, so a spinner
 * here would run until the tab is closed.
 */
function Stalled({ stage }: { stage: "reading" | "writing" }) {
  return (
    <Notice title="This stopped part-way">
      {stage === "reading"
        ? "Reading this document took longer than the processing job is allowed to run, so it was cut off. Larger documents are the usual cause."
        : "Writing the summary took longer than the generation job is allowed to run, so it was cut off. Larger documents are the usual cause."}
    </Notice>
  );
}

/**
 * Shown under the sections that have already arrived, while later batches are
 * still being written.
 *
 * PLACEHOLDER COPY. Sam has not written this line, and the numbers need a
 * label he chooses — see the note in the message accompanying this change. The
 * bar and the fraction are real data: chunks summarised over chunks total.
 */
function StillWriting({ state }: { state: SummaryState }) {
  const pct =
    state.progressTotal > 0
      ? Math.round((state.progressDone / state.progressTotal) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-2 border-t border-stroke-soft-200 pt-4">
      <div className="h-2 w-full overflow-hidden rounded-full bg-bg-weak-50">
        <div
          className="h-full rounded-full bg-orange-500 transition-[width]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-small text-text-soft-400">
        Still reading the document…
      </p>
    </div>
  );
}

/**
 * Said above the summary, which renders normally underneath: the content is
 * real and worth reading, so this is not an error block.
 *
 * bg/weak-50 with a 3px orange/500 left border, the same treatment as Notice
 * and for the same reason — orange/50 does not invert and the state/*\/lighter
 * tokens go full-strength in dark. Both are in the token traps.
 *
 * The page numbers come from the sections actually on screen. Nothing else is
 * trustworthy: coverage can be non-contiguous when a middle batch fails, and
 * printing a range wider than what was measured is the same failure as a wrong
 * page number.
 */
const PARTIAL_REASONS: Record<string, string> = {
  no_credit:
    "Grasp ran out of credit with the service that writes summaries. That is ours to fix, not a problem with your document.",
  generation_auth_failed:
    "Grasp could not sign in to the service that writes summaries. That is a problem on our side, not with your document.",
  generation_rate_limited:
    "The service that writes summaries was busy. Your document is fine \u2014 you can try again.",
  generation_overloaded:
    "The service that writes summaries was overloaded. Your document is fine \u2014 you can try again.",
  generation_truncated:
    "The service cut off part of its answer. Your document is fine \u2014 you can try again.",
  generation_handover_failed:
    "Generation stopped before it reached the end. Your document is fine \u2014 you can try again.",
};

/** Sam's words. Used when the model was reached and had nothing usable to say. */
const PARTIAL_DEFAULT = "The rest couldn\u2019t be generated. You can try again.";

function PartialNotice({
  pages,
  total,
  errorCode,
  onRetry,
}: {
  pages: number[];
  total: number | null;
  errorCode: string | null;
  onRetry: () => void;
}) {
  const covered = formatPagesCovered(pages);
  if (!covered) return null;

  // "We could not reach the model" is not "the model had nothing to say about
  // this page". One of those is Grasp's fault and the wording has to own it
  // rather than leaving the reader thinking their document was the problem.
  const reason =
    (errorCode && PARTIAL_REASONS[errorCode]) || PARTIAL_DEFAULT;

  return (
    <div className="flex flex-col items-start gap-3 rounded-14 border-l-[3px] border-orange-500 bg-bg-weak-50 px-5 py-4">
      <div className="flex flex-col gap-1">
        <p className="text-ui-label text-text-strong-950">
          This summary covers {covered}
          {total ? ` of ${total}` : ""}.
        </p>
        <p className="text-small text-text-sub-600">{reason}</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export function SummaryPanel({
  sourceId,
  sourceStatus,
  sourceError,
  sourceUpdatedAt,
  pageCount,
  initial,
}: {
  sourceId: string;
  sourceStatus: string;
  sourceError: string | null;
  sourceUpdatedAt: string | null;
  /** The document's length, for the partial notice. Null when unknown. */
  pageCount: number | null;
  initial: SummaryState;
}) {
  const [state, setState] = useState<SummaryState>(initial);
  const [starting, setStarting] = useState(false);

  // Same discipline as the upload screen: the channel is live before anything
  // is triggered, the current row is fetched once it joins, and a slow poll
  // sits underneath in case Realtime goes away entirely.
  useWatchedRow<{
    id: string;
    kind: string;
    status: SummaryState["status"];
    error_code: string | null;
    error_message: string | null;
    updated_at: string | null;
    progress_done: number | null;
    progress_total: number | null;
  }>({
    table: "activities",
    select:
      "id, kind, status, error_code, error_message, updated_at, progress_done, progress_total",
    filter: `source_id=eq.${sourceId}`,
    // The realtime filter cannot express two conditions; the fetch can, and
    // must, or it will see the quiz activity too once Phase 3 exists.
    match: { kind: "summary" },
    enabled: true,
    isTerminal: (row) =>
      row.status === "ready" ||
      row.status === "partial" ||
      row.status === "failed",
    onRow: (row) => {
      if (row.kind !== "summary") return;
      setState((prev) => ({
        ...prev,
        status: row.status,
        errorCode: row.error_code,
        errorMessage: row.error_message,
        updatedAt: row.updated_at ?? prev.updatedAt,
        progressDone: row.progress_done ?? prev.progressDone,
        progressTotal: row.progress_total ?? prev.progressTotal,
      }));
      // Load on every change, not only when ready: sections are written batch
      // by batch, and that is the whole point of doing it this way.
      void loadSummary(row.id);
    },
  });

  async function loadSummary(activityId: string) {
    const supabase = createClient();
    const { data } = await supabase
      .from("summaries")
      .select("overview, sections")
      .eq("activity_id", activityId)
      .maybeSingle();
    if (data) {
      setState((prev) => ({
        ...prev,
        overview: data.overview ?? "",
        sections: (data.sections ?? []) as Section[],
      }));
    }
  }

  async function generate() {
    setStarting(true);
    setState((prev) => ({
      ...prev,
      status: "processing",
      errorCode: null,
      updatedAt: new Date().toISOString(),
      overview: "",
      sections: [],
      progressDone: 0,
      progressTotal: 0,
    }));
    const res = await startSummary(sourceId);
    setStarting(false);
    if (!res.ok) {
      setState((prev) => ({
        ...prev,
        status: "failed",
        errorCode: "generation_failed",
        errorMessage: res.error ?? null,
      }));
    }
  }

  // The source itself failed, so there is nothing to generate from. The
  // message comes from the row rather than from a lookup here, because the
  // function that failed knows more about why than this component does.
  if (sourceStatus === "failed") {
    return (
      <Notice title="This document could not be read">
        {sourceError ?? "Extraction failed."}
      </Notice>
    );
  }

  if (sourceStatus !== "ready") {
    if (isStalled(sourceStatus, sourceUpdatedAt)) return <Stalled stage="reading" />;
    return <ProcessingState title="Processing" status="Reading the pages..." />;
  }

  const working =
    state.status === "processing" || state.status === "pending" || starting;

  if (working && !starting && isStalled(state.status, state.updatedAt)) {
    return (
      <div className="flex flex-col gap-4">
        <Stalled stage="writing" />
        <Button variant="secondary" onClick={generate}>
          Try again
        </Button>
      </div>
    );
  }

  // Nothing has landed yet, so there is nothing to reveal.
  if (working && state.sections.length === 0) {
    return <ProcessingState title="Processing" status="Writing the summary..." />;
  }

  if (state.status === "failed") {
    const failure = (state.errorCode && FAILURES[state.errorCode]) || GENERIC;
    return (
      <div className="flex flex-col gap-4">
        <Notice title={failure.title}>{failure.body}</Notice>
        {failure.retry ? (
          <Button variant="secondary" onClick={generate}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  if (state.sections.length > 0) {
    return (
      <div className="flex flex-col gap-6">
        <h2 className="text-section font-sans text-text-strong-950">Summary</h2>

        {state.status === "partial" ? (
          <PartialNotice
            pages={state.sections.map((s) => s.cite.page)}
            total={pageCount}
            errorCode={state.errorCode}
            onRetry={generate}
          />
        ) : null}

        {state.overview ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-card-title text-text-strong-950">
              Document Overview
            </h3>
            <p className="text-body text-text-sub-600">{state.overview}</p>
          </div>
        ) : null}

        {state.sections.map((section, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-card-title text-text-strong-950">
                {section.heading}
              </h3>
              <PageChip page={section.cite.page} />
            </div>
            <p className="text-body text-text-sub-600">{section.body}</p>
          </div>
        ))}

        {working ? <StillWriting state={state} /> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-body text-text-sub-600">
        Ask about this source, or pick a tool to generate from it.
      </p>
      <Button variant="primary" onClick={generate}>
        Summary
      </Button>
    </div>
  );
}

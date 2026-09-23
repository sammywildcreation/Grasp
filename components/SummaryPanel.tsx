"use client";

import { useEffect, useState } from "react";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { PageChip } from "./PageChip";
import { ProcessingState } from "./ProcessingState";
import { createClient } from "@/lib/supabase/client";
import { startSummary } from "@/app/(app)/actions";
import { isStalled } from "@/lib/stall";

export type Section = { heading: string; body: string; cite: { page: number } };

export type SummaryState = {
  status: "none" | "pending" | "processing" | "ready" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  overview: string;
  sections: Section[];
  updatedAt: string | null;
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

export function SummaryPanel({
  sourceId,
  sourceStatus,
  sourceError,
  sourceUpdatedAt,
  initial,
}: {
  sourceId: string;
  sourceStatus: string;
  sourceError: string | null;
  sourceUpdatedAt: string | null;
  initial: SummaryState;
}) {
  const [state, setState] = useState<SummaryState>(initial);
  const [starting, setStarting] = useState(false);

  // Watch the activity row, and pull the summary in when it turns ready.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`summary:${sourceId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "activities",
          filter: `source_id=eq.${sourceId}`,
        },
        async ({ new: row }) => {
          const activity = row as {
            id: string;
            kind: string;
            status: SummaryState["status"];
            error_code: string | null;
            error_message: string | null;
            updated_at: string | null;
          };
          if (activity.kind !== "summary") return;

          setState((prev) => ({
            ...prev,
            status: activity.status,
            errorCode: activity.error_code,
            errorMessage: activity.error_message,
            updatedAt: activity.updated_at ?? prev.updatedAt,
          }));

          if (activity.status === "ready") {
            const { data } = await supabase
              .from("summaries")
              .select("overview, sections")
              .eq("activity_id", activity.id)
              .single();
            if (data) {
              setState((prev) => ({
                ...prev,
                overview: data.overview ?? "",
                sections: (data.sections ?? []) as Section[],
              }));
            }
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [sourceId]);

  async function generate() {
    setStarting(true);
    setState((prev) => ({
      ...prev,
      status: "processing",
      errorCode: null,
      updatedAt: new Date().toISOString(),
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

  if (state.status === "processing" || state.status === "pending" || starting) {
    if (!starting && isStalled(state.status, state.updatedAt)) {
      return (
        <div className="flex flex-col gap-4">
          <Stalled stage="writing" />
          <Button variant="secondary" onClick={generate}>
            Try again
          </Button>
        </div>
      );
    }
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

  if (state.status === "ready" && state.sections.length > 0) {
    return (
      <div className="flex flex-col gap-6">
        <h2 className="text-section font-sans text-text-strong-950">Summary</h2>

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

"use client";

import { QuizSetup } from "./QuizSetup";
import { mediaTopics, topicOptions, type CapacityResult } from "@/lib/generation-setup";
import type { MediaRange } from "@/lib/media-range";

/**
 * The style guide's copy of the quiz setup form. The guide is a Server
 * Component and cannot hand a function to a client one, so the stubs live here —
 * the same shape as the delete dialog's preview. Nothing it renders can reach the
 * server: capacity is a fixed answer and Generate does not start anything.
 */
const TOPICS = topicOptions(
  [
    { title: "Introduction", page: 1, level: 0 },
    { title: "Outputs, outcomes and impact", page: 3, level: 0 },
    { title: "Evidence and attribution", page: 9, level: 0 },
  ],
  12,
);

export type QuizSetupScenario = "roomy" | "limited" | "short" | "failed" | "replaces";

/** `audio`: the form for an audio source, with the part picked on its player (null: the whole file). Without it, a document's form. */
export function QuizSetupPreview({ scenario, audio }: { scenario: QuizSetupScenario; audio?: { part: MediaRange | null } }) {
  const load = async (): Promise<CapacityResult> => {
    if (scenario === "failed") return { ok: false, error: "preview" };
    if (scenario === "short") return { ok: true, capacity: 3 };
    if (scenario === "limited" || scenario === "replaces") return { ok: true, capacity: 13 };
    return { ok: true, capacity: 20 };
  };

  return (
    <QuizSetup
      topics={audio ? mediaTopics("audio", audio.part) : TOPICS}
      media={audio ? "audio" : null}
      replaces={scenario === "replaces"}
      loadCapacity={load}
      onGenerate={async () => ({ ok: true })}
    />
  );
}

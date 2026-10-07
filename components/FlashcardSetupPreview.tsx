"use client";

import { FlashcardSetup } from "./FlashcardSetup";
import { topicOptions, type CapacityResult } from "@/lib/generation-setup";

/**
 * The style guide's copy of the flashcard setup form. The guide is a Server
 * Component and cannot hand a function to a client one, so the stubs live here,
 * the same shape as the quiz form's preview. Nothing it renders can reach the
 * server: capacity is a fixed answer and Generate starts nothing.
 */
const ENTRIES = [
  { title: "Introduction", page: 1, level: 1 },
  { title: "Why measurement is not reporting", page: 2, level: 2 },
  { title: "Outputs, outcomes and impact", page: 3, level: 1 },
  { title: "Evidence and attribution", page: 9, level: 1 },
];

export type FlashcardSetupScenario =
  | "roomy"
  | "limited"
  | "short"
  | "failed"
  | "replaces"
  | "starting";

export function FlashcardSetupPreview({ scenario }: { scenario: FlashcardSetupScenario }) {
  const load = async (): Promise<CapacityResult> => {
    if (scenario === "failed") return { ok: false, error: "preview" };
    if (scenario === "short") return { ok: true, capacity: 3 };
    if (scenario === "limited" || scenario === "replaces") {
      return { ok: true, capacity: 13 };
    }
    return { ok: true, capacity: 20 };
  };

  return (
    <FlashcardSetup
      topics={topicOptions(ENTRIES, 12)}
      replaces={scenario === "replaces"}
      loadCapacity={load}
      // "starting" never answers, so the in-flight label can be seen and driven.
      onGenerate={() =>
        scenario === "starting" ? new Promise(() => {}) : Promise.resolve({ ok: true })
      }
    />
  );
}

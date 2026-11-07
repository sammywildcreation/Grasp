import { thingOf, type MediaNoun } from "./source-noun";

/**
 * Why a summary stopped part-way, and whether a retry can change it. Moved verbatim out of SummaryPanel so the media notice can
 * share it. The two reasons that name the source say "document" or the media noun (`thingOf`); everything else is the same.
 */
export function partialReasons(media: MediaNoun | null): Record<string, { reason: string; retry: boolean }> {
  const thing = thingOf(media);
  return {
  no_credit: {
    reason:
      `Grasp can’t generate summaries right now. This is on our side, not your ${thing}. What’s here is saved.`,
    retry: false,
  },
  generation_auth_failed: {
    reason:
      `Grasp can’t generate summaries right now. This is on our side, not your ${thing}. What’s here is saved.`,
    retry: false,
  },
  generation_rate_limited: {
    reason:
      "Grasp is busy right now. Try again in a minute. What’s here is saved.",
    retry: true,
  },
  generation_overloaded: {
    reason:
      "Grasp is busy right now. Try again in a minute. What’s here is saved.",
    retry: true,
  },
  // Mine, not Sam's, and flagged as such: these two are our side but they do
  // clear on a retry, so they say so without naming the mechanism.
  generation_truncated: {
    reason:
      "Grasp stopped before finishing this. Try again. What’s here is saved.",
    retry: true,
  },
  generation_handover_failed: {
    reason:
      "Grasp stopped before finishing this. Try again. What’s here is saved.",
    retry: true,
  },
  };
}

/** The document's, as it always was. */
export const PARTIAL_REASONS = partialReasons(null);

/** The model was reached and had nothing usable to say. Sam's words. */
export const PARTIAL_DEFAULT = {
  reason: "The rest couldn’t be generated. You can try again.",
  retry: true,
};

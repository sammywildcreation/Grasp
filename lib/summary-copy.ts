/**
 * The summary panel's sentences that name the source, for a document and for each kind of media.
 *
 * Moved out of SummaryPanel so they can be tested without rendering it (it imports server actions). For a document every
 * string is exactly what it was; for media the noun is `thingOf(media)`, defined once in `source-noun.ts`.
 */
import { capitalised, thingOf, type MediaNoun } from "./source-noun";

export type Failure = { title: string; body: string; retry: boolean };

export function summaryFailures(media: MediaNoun | null, part = false): Record<string, Failure> {
  const thing = thingOf(media);
  return {
    no_credit: {
      title: "Generation is unavailable right now",
      body: `The service that writes summaries has no credit left on its account. Nothing is wrong with your ${thing} — it is still here, and generating will work again once the account is topped up.`,
      retry: false,
    },
    generation_auth_failed: {
      title: "Generation is unavailable right now",
      body: `Grasp could not sign in to the service that writes summaries. This is a configuration problem on our side, not a problem with your ${thing}.`,
      retry: false,
    },
    generation_rate_limited: {
      title: "Too many requests at once",
      body: `The service that writes summaries is busy. Your ${thing} is safe — try again in a minute.`,
      retry: true,
    },
    generation_overloaded: {
      title: "The service is overloaded",
      body: `The service that writes summaries is temporarily overloaded. Your ${thing} is safe — try again shortly.`,
      retry: true,
    },
    all_citations_rejected: {
      title: "That summary could not be trusted",
      body: media
        ? "Every section came back pointing at a moment that does not exist, so none of it could be checked. Rather than show you a summary whose timestamps might be wrong, Grasp threw it away."
        : "Every section came back citing a part of the document that does not exist, so none of it could be checked. Rather than show you a summary whose page numbers might be wrong, Grasp threw it away.",
      retry: true,
    },
    no_text: {
      title: "There is no text to summarise",
      // A part with no words in it is not "no transcript yet": say what is true. COPY IS MINE, flagged (10 Nov 2026).
      body: media && part ? `The part you picked has no words in it. Pick a longer one, or clear it to use the whole ${media}.` : media ? "This source has no transcript yet." : "This source has no extracted text yet.",
      retry: false,
    },
  };
}

export function summaryGenericFailure(media: MediaNoun | null): Failure {
  return { title: "That did not work", body: `The summary could not be generated. Your ${thingOf(media)} is safe.`, retry: true };
}

/**
 * A job that went silent past the point a worker could still be running it.
 *
 * ALL WE KNOW IS THAT IT STOPPED (Sam, 5 Dec 2026). The row has not changed for four minutes; nothing says why. A 454-page PDF once showed a time-limit sentence here when
 * the worker had really been killed for memory: a cause we invented and a real user believed. So this names no cause
 * (not time, not size, not memory) and no advice that assumes one. If a screen ever learns the real reason it says so from the row, not from here.
 */
export function summaryStalled(stage: "reading" | "writing", media: MediaNoun | null): string {
  const thing = thingOf(media);
  return stage === "reading"
    ? `Grasp stopped partway through this ${thing} and didn't finish.`
    : "Grasp stopped partway through the summary and didn't finish.";
}

export const summaryUnreadable = (media: MediaNoun | null): string => `This ${thingOf(media)} could not be read`;

/** The line under a summary still being written, when the server has not named a phase. */
export const summaryStillWriting = (media: MediaNoun | null): string =>
  media ? `Still going through the ${media}…` : "Still reading the document…";

export const summaryOverviewHeading = (media: MediaNoun | null): string => `${capitalised(thingOf(media))} Overview`;

export const summarySubtitle = (media: MediaNoun | null, part = false): string =>
  media && part
    ? "A summary of the part you picked, with every point linked to the moment it came from."
    : media
    ? `A summary of this ${media}, with every point linked to the moment it came from.`
    : "A summary of this document, with every point linked back to the page it came from.";

/** The page-free partial notice's first line, and the reasons that named pages in the document's notice. */
export const mediaPartialTitle = (media: MediaNoun): string => `This summary doesn’t cover the whole ${media}.`;
export const mediaCovers = (media: MediaNoun): string => `Covers part of the ${media}`;

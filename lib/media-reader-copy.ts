import { capitalised, type MediaNoun } from "./source-noun";

/** The player screen's sentences that name the source, built from the noun `source-noun.ts` defines for its kind. */
export const mediaReaderCopy = (noun: MediaNoun) => ({
  positionLabel: `Position in the ${noun}`,
  tabsLabel: capitalised(noun),
  // Substituted literally from the old "this recording": reads acceptably for all three nouns.
  chaptersEmpty: `Grasp couldn't divide this ${noun} into chapters. The full transcript is under Transcripts.`,
  noTranscript: `There is no transcript for this ${noun}.`,
  // Mine, flagged (9 Nov 2026): said while the work is still going, in place of the two "could not" lines above.
  chaptersPending: `Grasp is dividing this ${noun} into chapters. They will appear here.`,
  transcriptPending: `Grasp is still writing this ${noun} down. It will appear here.`,
});

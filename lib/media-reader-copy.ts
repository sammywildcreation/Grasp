import { capitalised, type MediaNoun } from "./source-noun";

/** The player screen's sentences that name the source, built from the noun `source-noun.ts` defines for its kind. */
export const mediaReaderCopy = (noun: MediaNoun) => ({
  positionLabel: `Position in the ${noun}`,
  tabsLabel: capitalised(noun),
  // Substituted literally from the old "this recording": reads acceptably for all three nouns.
  chaptersEmpty: `Grasp couldn't divide this ${noun} into chapters. The full transcript is under Transcripts.`,
  noTranscript: `There is no transcript for this ${noun}.`,
});

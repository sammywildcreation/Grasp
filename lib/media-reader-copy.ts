import { capitalised, type MediaNoun } from "./source-noun";

/** The player screen's sentences that name the source, built from the noun `source-noun.ts` defines for its kind. */
export const mediaReaderCopy = (noun: MediaNoun) => ({
  positionLabel: `Position in the ${noun}`,
  tabsLabel: capitalised(noun),
  // Substituted literally from the old "this recording": reads acceptably for all three nouns.
  chaptersEmpty: `Grasp couldn't divide this ${noun} into chapters. The full transcript is under Transcripts.`,
  // MINE, flagged (10 Nov 2026): said when the model WAS asked and found nothing worth dividing (`chapters` is `[]`, the run's `nothing_to_divide`). That is a
  // judgement about the material, not a failure, and the failure sentence above made a short or single-topic file sound broken. The wording matches the
  // summary's own judgement ("had nothing to summarise"): Grasp found nothing, and says where the words are.
  chaptersNone: `Grasp found nothing in this ${noun} worth dividing into chapters. The full transcript is under Transcripts.`,
  // MINE, flagged (11 Nov 2026): said when the model was never asked, because the ${noun} is under the floor chapters are written from (`skipped_too_short`).
  // Neither a failure nor a judgement about the material's structure: a plain fact, in the same shape as the two sentences beside it. It names no
  // number, because the floor is a word count the reader cannot see and may change.
  chaptersTooShort: `This ${noun} is too short to divide into chapters. The full transcript is under Transcripts.`,
  noTranscript: `There is no transcript for this ${noun}.`,
  // Mine, flagged (9 Nov 2026): said while the work is still going, in place of the two "could not" lines above.
  chaptersPending: `Grasp is dividing this ${noun} into chapters. They will appear here.`,
  transcriptPending: `Grasp is still writing this ${noun} down. It will appear here.`,
});

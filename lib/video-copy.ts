/**
 * The words for a video whose picture is not on this device (video, 10 Nov 2026).
 *
 * `stays` is SAM'S, verbatim (his ruling 3): "the honest and faintly reassuring truth rather than an apology". It is said under the
 * thumbnail on any visit after the one that uploaded the video, because the video was never uploaded: it plays from the reader's own file.
 * `chooseAgain` and `notTheSameFile` are the existing audio flow's words (`ORIGINAL_COPY`), reused as ruled.
 *
 * `cannotPlay` is MINE and flagged: for a file this browser has chosen and then could not play (a codec it lacks, an iPhone's HEVC in a
 * browser without it). It says what is true (the picture will not play here) and what still works (the sound, from Grasp's copy).
 */
import { ORIGINAL_COPY } from "./original-state";

export const VIDEO_COPY = {
  stays: "Your video stays on your device. Grasp keeps the sound and what it learned. Choose the file again to watch it.",
  chooseAgain: ORIGINAL_COPY.chooseAgain,
  notTheSameFile: ORIGINAL_COPY.notTheSameFile,
  cannotPlay: "This browser can't play that video. The sound still plays, and the transcript, chapters and the rest work as before.",
  /** Accessible name of the picture area when only the thumbnail is there. */
  thumbnailAlt: "A frame from this video",
} as const;

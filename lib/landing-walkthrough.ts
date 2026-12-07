/**
 * The walkthrough on the landing page ("How it works"): one screen recording of the product, and the chapters it is cut into.
 *
 * THE RECORDING DOES NOT EXIST YET. `WALKTHROUGH_READY` is the one switch: while it is false the section shows the still picture
 * and the chapter list, and the play control is there but disabled, because a control that plays nothing is not shipped. Put the
 * files at the paths below and set it to true. A test fails unless the flag and the files agree, as it does for the sample document.
 */
export const WALKTHROUGH_READY = false;

export const WALKTHROUGH = {
  /** Served from /public. The page offers the WebM first and the MP4 to browsers that cannot play it. */
  webm: "/landing/walkthrough.webm",
  mp4: "/landing/walkthrough.mp4",
  poster: "/landing/walkthrough-poster.jpg",
  /** The narration's words, timed, for anyone who cannot hear it or has the sound off. */
  captions: "/landing/walkthrough.vtt",
  /** Seconds. Shown on the play control before the file has loaded. */
  length: 90,
} as const;

export type WalkthroughChapter = { at: number; title: string; line: string };

/** Where each chapter starts, in seconds, in the order the recording shows them. The sentence is the caption for that part. */
export const WALKTHROUGH_CHAPTERS: readonly WalkthroughChapter[] = [
  { at: 0, title: "Add a source", line: "Drop in a PDF. It is saved to your library before anything else." },
  { at: 14, title: "Summary", line: "Every point shows its page. Press the page and the document jumps there." },
  { at: 30, title: "Quiz", line: "Answer questions written from the same source." },
  { at: 44, title: "Flashcards", line: "Turn a card and say when you want it back." },
  { at: 58, title: "Read aloud and search", line: "Have it read to you, or find a word." },
  { at: 72, title: "Record", line: "Record a meeting or lecture in your browser." },
];

/** The chapter playing at `seconds`: the last one that has started. Before the first, the first. */
export function chapterAt(seconds: number, chapters: readonly WalkthroughChapter[] = WALKTHROUGH_CHAPTERS): number {
  let index = 0;
  for (let i = 0; i < chapters.length; i++) if (seconds >= chapters[i].at) index = i;
  return index;
}

/** Seconds as m:ss, the way a player shows them. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

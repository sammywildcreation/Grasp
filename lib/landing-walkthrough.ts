/**
 * The walkthrough on the landing page ("How it works"): one screen recording of the product, and the chapters it is cut into.
 *
 * `WALKTHROUGH_READY` is the one switch. While it is false the section shows a still picture and the chapter list, and the play
 * control is there but disabled, because a control that plays nothing is not shipped. A test fails unless the flag and the files
 * agree, as it does for the sample document.
 *
 * THE RECORDING (7 Dec 2026) was made on the live app with a demo account and the sample PDF: every screen in it is the product
 * doing the real thing (a real upload, summary, quiz, deck and transcription). It is narrated by a synthetic voice (Kokoro), and
 * `walkthrough.vtt` carries the same words as captions. LANDING.md says how it was made and what in it was helped along.
 * If the recording is cut again, the chapter starts below and `length` have to follow it.
 */
export const WALKTHROUGH_READY = true;

export const WALKTHROUGH = {
  /** Served from /public. The page offers the WebM first and the MP4 to browsers that cannot play it. */
  webm: "/landing/walkthrough.webm",
  mp4: "/landing/walkthrough.mp4",
  poster: "/landing/walkthrough-poster.jpg",
  /** The narration's words, timed, for anyone who cannot hear it or has the sound off. */
  captions: "/landing/walkthrough.vtt",
  /** Seconds. Shown on the play control before the file has loaded. */
  length: 111,
} as const;

export type WalkthroughChapter = { at: number; title: string; line: string };

/** Where each chapter starts, in seconds, in the order the recording shows them. The sentence is the caption for that part. */
export const WALKTHROUGH_CHAPTERS: readonly WalkthroughChapter[] = [
  { at: 0, title: "Add a source", line: "Add a PDF. It is saved to your library before anything else." },
  { at: 12.53, title: "Summary", line: "Every point shows its page. Press the page and the document jumps there." },
  { at: 30.5, title: "Quiz", line: "Answer questions written from the same source." },
  { at: 47.8, title: "Flashcards", line: "Turn a card and say when you want it back." },
  { at: 65.83, title: "Read aloud and search", line: "Have it read to you, or find a word." },
  { at: 82.4, title: "Record", line: "Record a meeting or lecture in your browser." },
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

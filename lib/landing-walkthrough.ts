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
 * If a cut is made again, its `starts` and `length` below have to follow it, and its captions file with them.
 */
export const WALKTHROUGH_READY = true;

/** One cut of the recording: its files, its length in seconds, and where each chapter starts in it. */
export type WalkthroughCut = {
  /** Served from /public. The page offers the WebM first and the MP4 to browsers that cannot play it. */
  webm: string;
  mp4: string;
  poster: string;
  /** The narration's words, timed, for anyone who cannot hear it or has the sound off. */
  captions: string;
  /** Seconds. Shown on the play control before the file has loaded. */
  length: number;
  /** Seconds at which each of WALKTHROUGH_PARTS starts, in order. */
  starts: readonly number[];
};

/**
 * Two cuts of the same walkthrough (7 Dec 2026). A desktop recording shown 330px wide cannot be read, so a phone gets the same
 * six chapters recorded on the phone layout, upright. The narration is the same; the timings are each cut's own.
 */
export const WALKTHROUGH: { desktop: WalkthroughCut; phone: WalkthroughCut } = {
  desktop: {
    webm: "/landing/walkthrough.webm",
    mp4: "/landing/walkthrough.mp4",
    poster: "/landing/walkthrough-poster.jpg",
    captions: "/landing/walkthrough.vtt",
    length: 111,
    starts: [0, 12.53, 30.5, 47.8, 65.83, 82.4],
  },
  phone: {
    webm: "/landing/walkthrough-phone.webm",
    mp4: "/landing/walkthrough-phone.mp4",
    poster: "/landing/walkthrough-phone-poster.jpg",
    captions: "/landing/walkthrough-phone.vtt",
    length: 114,
    starts: [0, 11.8, 28.73, 48.33, 69.6, 84.27],
  },
};

/** Narrower than this, the page plays the phone cut. It is Tailwind's `sm`, which is where the player's box turns upright. */
export const WALKTHROUGH_PHONE_BELOW = 640;

/** The six chapters, in the order both cuts show them. The sentence is on the page whether or not anything plays. */
export const WALKTHROUGH_PARTS: readonly { title: string; line: string }[] = [
  { title: "Add a source", line: "Add a PDF. It is saved to your library before anything else." },
  { title: "Summary", line: "Every point shows its page. Press the page and the document jumps there." },
  { title: "Quiz", line: "Answer questions written from the same source." },
  { title: "Flashcards", line: "Turn a card and say when you want it back." },
  { title: "Read aloud and search", line: "Have it read to you, or find a word." },
  { title: "Record", line: "Record a meeting or lecture in your browser." },
];

export type WalkthroughChapter = { at: number; title: string; line: string };

/** A cut's chapters: each part with the second it starts at in that cut. */
export function chaptersOf(cut: WalkthroughCut): WalkthroughChapter[] {
  return WALKTHROUGH_PARTS.map((part, i) => ({ at: cut.starts[i], ...part }));
}

/** The chapter playing at `seconds`: the last one that has started. Before the first, the first. */
export function chapterAt(seconds: number, chapters: readonly { at: number }[]): number {
  let index = 0;
  for (let i = 0; i < chapters.length; i++) if (seconds >= chapters[i].at) index = i;
  return index;
}

/** Seconds as m:ss, the way a player shows them. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

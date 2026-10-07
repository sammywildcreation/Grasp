import type { StartArt } from "@/components/GetStarted";

/**
 * The Get Started blobs, exported from Figma by node id (7 Oct 2026): quiz
 * 5641:10625 / 5600:27377, summary 6012:9229 / 6014:11683, welcome 5986:7458 /
 * 6006:7924, flashcards from Sam's own export. They are 149px pictures, drawn at 149,
 * so on a 2x screen they are soft; a larger export would fix it.
 */
export const QUIZ_ART: StartArt = {
  light: "/illustrations/quiz-start.png",
  dark: "/illustrations/quiz-start-dark.png",
  icon: "quiz",
};
export const SUMMARY_ART: StartArt = {
  light: "/illustrations/summary-start.png",
  dark: "/illustrations/summary-start-dark.png",
  icon: "summary",
};
export const FLASHCARDS_ART: StartArt = {
  light: "/illustrations/flashcards-start.png",
  dark: "/illustrations/flashcards-start-dark.png",
};
export const WELCOME_ART: StartArt = {
  light: "/illustrations/welcome-start.png",
  dark: "/illustrations/welcome-start-dark.png",
  size: 169,
};

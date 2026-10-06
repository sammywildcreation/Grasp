import { Icon } from "./Icon";

/**
 * ONE ICON PER FEATURE, used everywhere that feature is named: the chips, the
 * tool's history card, the History rows. This file is the single import point.
 *
 * **PLACEHOLDER GLYPHS.** Sam is exporting the real Quiz, Flashcards and Summary
 * icons from `5590:13604` as `quiz`, `flashcards` and `summary` and sending them
 * (6 Oct 2026). Until they arrive these map to the closest existing glyphs, which
 * are also what the chips used before, so nothing changes on screen. When they
 * land: add the three SVGs to `public/icons`, add the names to `IconName`, and
 * change the three strings below — nothing else in the app should need to move.
 * The old glyphs (`file-02`, `copy-link`, `play-list`) each mean something else
 * elsewhere (the document, the page chip), which is the collision this removes.
 */
export type Feature = "quiz" | "flashcards" | "summary";

// TODO(icons): swap for "quiz" / "flashcards" / "summary" when the exports arrive.
const GLYPH = {
  quiz: "file-02",
  flashcards: "copy-link",
  summary: "play-list",
} as const;

export function FeatureIcon({
  feature,
  className = "",
}: {
  feature: Feature;
  className?: string;
}) {
  return <Icon name={GLYPH[feature]} className={className} />;
}

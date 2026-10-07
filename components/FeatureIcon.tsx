import { Icon } from "./Icon";

/**
 * ONE ICON PER FEATURE, used everywhere that feature is named: the chips, the
 * tool's history card, the History rows. This file is the single import point.
 *
 * The glyphs are exported from Figma by node id, never chosen by name: `quiz` is
 * book-open-01 (5986:7468), `flashcards` is cards-02 (5986:7472) and `summary` is
 * catalogue (5986:7481). `file-02` and `copy-link` each mean something else
 * (the document; the page-citation chip's glyph), which is the collision this removes.
 */
export type Feature = "quiz" | "flashcards" | "summary";

export function FeatureIcon({
  feature,
  className = "",
}: {
  feature: Feature;
  className?: string;
}) {
  return <Icon name={feature} className={className} />;
}

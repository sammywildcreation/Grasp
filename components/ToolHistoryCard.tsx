import { FeatureIcon, type Feature } from "./FeatureIcon";
import { Icon } from "./Icon";

/**
 * The per-tool history card, pinned to the bottom of a tool's start screen
 * ("Flashcards History" over "View your previously generated flashcards",
 * 380:17895; the card itself is 417:10104, drawn 302 x 46). The tool's icon in a
 * rounded tile, the two lines, and a chevron on the right: it is a link, so it
 * looks like one.
 *
 * It appears only when a previous deck or quiz exists. It is one of the two ways
 * in to what was made (the other is the History row in the panel's default view);
 * mobile has no History list, so there it is the only way in. The chevron is
 * `arrow-left` turned round, as the History rows do: there is no chevron-right in
 * the icon set and icons are never hand-drawn.
 */
export function ToolHistoryCard({
  feature,
  title,
  subtitle,
  onOpen,
}: {
  feature: Feature;
  title: string;
  subtitle: string;
  /** Optional so the style guide, a Server Component, can render it. */
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-12 bg-bg-weak-50 p-2 text-left transition-colors hover:bg-hover-weak"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-10 bg-bg-white-0 text-text-sub-600">
        <FeatureIcon feature={feature} className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui-label text-text-strong-950">{title}</span>
        <span className="block truncate text-small text-text-sub-600">{subtitle}</span>
      </span>
      <Icon
        name="arrow-left"
        className="size-5 shrink-0 rotate-180 text-text-soft-400"
      />
    </button>
  );
}

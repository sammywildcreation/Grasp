import type { CSSProperties } from "react";

/**
 * Icons are the SVGs exported from the Figma frames and committed under
 * public/icons. They are rendered as a CSS mask filled with `currentColor`, so
 * the glyph geometry is exactly what Figma exported while the colour comes from
 * a token. The only edit made to the exported files was replacing the baked-in
 * stroke hex with `currentColor`; no path data was touched.
 */
export type IconName =
  | "home"
  | "archive"
  | "arrow-down-double"
  | "more-vertical"
  | "file-02"
  | "calendar-03"
  | "play-list"
  | "cloud-upload"
  | "mic-02"
  | "link-05"
  | "mail-02"
  | "square-lock-02"
  | "eye"
  | "eye-off"
  | "arrow-left"
  | "copy-link"
  | "search-01"
  | "alert-01"
  | "menu-02"
  | "add-circle"
  | "share-08"
  | "volume-high"
  | "text-lines"
  | "chevron-down-small"
  | "pause"
  | "play"
  | "cancel-01"
  | "check"
  | "quiz"
  | "flashcards"
  | "summary"
  | "arrow-right-02"
  | "scissor"
  | "delete-02"
  | "settings"
  | "sun-line"
  | "sun-fill"
  | "moon-line"
  | "moon-fill"
  | "computer-line"
  | "computer-fill";

export function Icon({
  name,
  className = "size-5",
}: {
  name: IconName;
  className?: string;
}) {
  const url = `url(/icons/${name}.svg)`;
  const style: CSSProperties = {
    maskImage: url,
    WebkitMaskImage: url,
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskPosition: "center",
    WebkitMaskPosition: "center",
    maskSize: "contain",
    WebkitMaskSize: "contain",
  };

  return (
    <span
      aria-hidden="true"
      className={`${className} shrink-0 bg-current`}
      style={style}
    />
  );
}

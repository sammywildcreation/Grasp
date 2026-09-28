"use client";

/**
 * A row of mutually exclusive choices in a track.
 *
 * Not drawn in Figma. It exists because two build-time controls need the same
 * shape — the theme switch in the sidebar and the Document/Text toggle on a
 * source — and two copies of these class strings would drift.
 *
 * **Its shape now comes from a frame.** The reader's View Toggle (380:15215)
 * draws this control exactly: a `bg/weak-50` track at radius 10 with 3px of
 * padding, segments at radius 8, and the active one on `bg/white-0`.
 *
 * **The border is gone, and the reason it existed did not survive
 * measurement.** It was added because "ground alone would not read" — true,
 * bg/white-0 on bg/weak-50 is 1.09:1 in light and 1.07:1 in dark. But
 * stroke/soft-200 on bg/weak-50 measures **1.03:1** in light, so the border
 * was not reading either. It solved nothing it was added for.
 *
 * **What actually separates the states is the label colour**, which is what
 * the frame uses: `text/strong-950` active against `text/sub-600` inactive.
 * That also fixed a real failure — inactive segments were `text/soft-400`,
 * which measures **2.41:1** on the track in light and fails AA for 12px text.
 * `text/sub-600` is 6.54:1.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  size = "sm",
  fill = false,
}: {
  /** Names the group for screen readers; the segments are the visible copy. */
  label: string;
  options: { value: T; label: string }[];
  /**
   * Null renders nothing selected. That is the honest state for a choice the
   * server could not know — see ThemeSwitch, where it lasts one frame.
   */
  value: T | null;
  onChange: (value: T) => void;
  /** sm for chrome, md for a control the page is about. */
  size?: "sm" | "md";
  /** Segments share the track's full width rather than taking their own. */
  fill?: boolean;
}) {
  // px-[9px] py-1 is the frame's own segment padding; md keeps the larger
  // control the theme switch wants.
  const sizing =
    size === "sm" ? "px-[9px] py-1 text-caption" : "px-4 py-2 text-ui-label";

  return (
    <div
      role="group"
      aria-label={label}
      className="flex shrink-0 gap-0.5 rounded-10 bg-bg-weak-50 p-[3px]"
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`rounded-8 transition-colors ${sizing} ${
              fill ? "flex-1" : ""
            } ${
              selected
                ? "bg-bg-white-0 text-text-strong-950"
                : "text-text-sub-600 hover:bg-hover-weak hover:text-text-strong-950"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

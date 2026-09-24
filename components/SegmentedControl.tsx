"use client";

/**
 * A row of mutually exclusive choices in a track.
 *
 * Not drawn in Figma. It exists because two build-time controls need the same
 * shape — the theme switch in the sidebar and the Document/Text toggle on a
 * source — and two copies of these class strings would drift.
 *
 * The selected segment carries a border as well as a lighter ground. Ground
 * alone would not read: bg/white-0 on bg/weak-50 is a 4% move in light and
 * almost nothing in dark.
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
  const sizing =
    size === "sm" ? "px-2 py-1.5 text-caption" : "px-4 py-2 text-ui-label";

  return (
    <div
      role="group"
      aria-label={label}
      className="flex shrink-0 gap-0.5 rounded-12 bg-bg-weak-50 p-0.5"
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`rounded-10 border transition-colors ${sizing} ${
              fill ? "flex-1" : ""
            } ${
              selected
                ? "border-stroke-soft-200 bg-bg-white-0 text-text-strong-950"
                : "border-transparent text-text-soft-400 hover:bg-hover-weak hover:text-text-sub-600"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

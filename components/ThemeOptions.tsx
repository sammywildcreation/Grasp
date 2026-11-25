"use client";

import { Icon } from "./Icon";
import type { Theme } from "@/lib/theme";
import { useTheme } from "@/lib/use-theme";

/**
 * "Theme Options" (Settings > General Settings, frame `Desktop - 149`, light `393:26389`, dark `426:36234`): three cards, each a picture of
 * the theme above a labelled radio. Light mode, Dark mode, System Preference.
 *
 * **It applies the moment a card is chosen.** There is no Save and no Discard on this section (Sam, 25 Nov 2026: if theme applies
 * immediately, leave the buttons off rather than add a Save that does nothing). It does so by being the SAME control as the sidebar's switch in a
 * second place: both go through `useTheme`, which reads and writes the one store in `lib/theme.ts`, so the two cannot disagree.
 *
 * Real radio inputs (visually hidden), so the group is one tab stop, the arrow keys move and select, and a screen reader says
 * "Light mode, radio, 1 of 3, checked". `value` is null for the one frame before hydration (the server cannot know a browser's choice) and
 * nothing is selected until it is known.
 *
 * Where it departs from the frame, each with its reason:
 * - **The pictures never invert.** The frame binds its thumbnails to tokens, which invert in dark, so on the dark frame the "Light mode"
 *   card draws a DARK window and "Dark mode" a LIGHT one: each shows the wrong theme. A picture of a theme has to look like that theme on
 *   either page, so each is drawn inside a `light`-scoped wrapper (the token set pinned to light) using the tokens whose light values are
 *   light and dark. The frame is to be corrected; this is the one use of `.light` outside the style guide, and the reason is the same.
 * - **The selected row's ink is `text/on-primary`**, the dark ink that does not invert, on `orange/50`, which does not invert either: the
 *   frame draws `static/static-black` there, and the pair is dark ink on a light tint in both themes.
 * - Laid out as three columns from 560px and a stack below it, which the frame (desktop only) does not draw.
 */
export const THEME_CARDS: { value: Theme; label: string }[] = [
  { value: "light", label: "Light mode" },
  { value: "dark", label: "Dark mode" },
  { value: "system", label: "System Preference" },
];

export function ThemeOptions() {
  const { theme, setTheme } = useTheme();
  return <ThemeOptionsView value={theme} onChange={setTheme} />;
}

/** The markup alone, for tests and the style guide: a value and a callback, no store. */
export function ThemeOptionsView({ value, onChange }: { value: Theme | null; onChange: (next: Theme) => void }) {
  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="sr-only">Theme</legend>
      <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-3" data-theme-options>
        {THEME_CARDS.map((card) => {
          const selected = value === card.value;
          return (
            <label
              key={card.value}
              data-theme-card={card.value}
              className={`flex cursor-pointer flex-col overflow-hidden rounded-8 border bg-bg-white-0 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-orange-500 ${
                selected ? "border-orange-500" : "border-stroke-soft-200"
              }`}
            >
              <input
                type="radio"
                name="theme"
                value={card.value}
                checked={selected}
                onChange={() => onChange(card.value)}
                className="sr-only"
              />
              <span className="flex items-center justify-center px-3 py-3.5">
                <ThemeThumb mode={card.value} />
              </span>
              <span
                className={`flex items-center gap-2.5 border-t px-3 py-3 text-onest-medium-xs ${
                  selected
                    ? "border-orange-500 bg-orange-50 text-text-on-primary"
                    : "border-stroke-soft-200 bg-bg-weak-50 text-text-strong-950"
                }`}
              >
                <Mark selected={selected} />
                {card.label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The frame's check: an orange disc with a white tick when chosen, an empty ring when not. */
function Mark({ selected }: { selected: boolean }) {
  return selected ? (
    <span aria-hidden="true" className="flex size-[19px] shrink-0 items-center justify-center rounded-full bg-orange-500">
      <Icon name="check" className="size-3.5 text-art-ink" />
    </span>
  ) : (
    <span aria-hidden="true" className="size-[19px] shrink-0 rounded-full border border-stroke-sub-300 bg-bg-white-0" />
  );
}

/**
 * A 152x95 picture of the app in a theme (its 2px and 4px corners are the picture's own geometry, not steps of the radius scale, like the logo's): a window with the three dots, a title bar and a grid of blocks. System is the light window
 * with the right half of the dark one laid over it, as the frame draws. Made of boxes from tokens (no path data, no image), inside a
 * `light` wrapper so it looks the same whichever theme the page is in (see above).
 */
function ThemeThumb({ mode }: { mode: Theme }) {
  return (
    <span aria-hidden="true" className="light relative block h-[95px] w-[152px] shrink-0">
      {mode === "dark" ? (
        <Window dark />
      ) : (
        <>
          <Window />
          {mode === "system" ? (
            <span className="absolute inset-0 [clip-path:inset(0_0_0_50%)]">
              <Window dark />
            </span>
          ) : null}
        </>
      )}
    </span>
  );
}

function Window({ dark = false }: { dark?: boolean }) {
  // In the light-scoped tree: white-0 and weak-50 are light, strong-950 and surface-800 are dark.
  const frame = dark ? "bg-bg-surface-800" : "bg-bg-weak-50";
  const screen = dark ? "bg-bg-strong-950" : "bg-bg-white-0";
  const block = dark ? "bg-bg-surface-800" : "bg-bg-weak-50";
  return (
    <span className={`absolute inset-0 overflow-hidden rounded-8 border border-stroke-soft-200 ${frame}`}>
      <span className={`absolute left-[19px] top-2.5 flex h-[85px] w-[114px] flex-col gap-1 rounded-t-[4px] p-1 ${screen}`}>
        <span className="flex h-1 shrink-0 gap-[3px]">
          <span className="size-1 rounded-full bg-state-error-base" />
          <span className="size-1 rounded-full bg-state-warning-base" />
          <span className="size-1 rounded-full bg-state-success-base" />
        </span>
        <span className={`h-[9px] w-[52px] shrink-0 rounded-[2px] ${block}`} />
        <span className="flex min-h-0 flex-1 gap-1">
          <span className="flex w-[26px] flex-col gap-1">
            <span className={`flex-1 rounded-[2px] ${block}`} />
            <span className={`flex-1 rounded-[2px] ${block}`} />
            <span className={`flex-1 rounded-[2px] ${block}`} />
          </span>
          <span className="flex flex-1 flex-col gap-1">
            <span className={`flex-1 rounded-[2px] ${block}`} />
            <span className={`flex-1 rounded-[2px] ${block}`} />
            <span className={`flex-1 rounded-[2px] ${block}`} />
          </span>
        </span>
      </span>
    </span>
  );
}

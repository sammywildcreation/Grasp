"use client";

import { Icon, type IconName } from "./Icon";
import type { Theme } from "@/lib/theme";
import { themeOptions } from "@/lib/theme";
import { useTheme } from "@/lib/use-theme";

/**
 * Light / Dark / System, in the sidebar's account block, as three ICONS (2 Dec 2026, Sam).
 *
 * Not drawn in Figma. It is one of TWO controls for the theme (the other is Settings > General Settings), and both read and write
 * through `useTheme`, a window onto the one store in `lib/theme.ts`: there is no second place that holds the answer.
 *
 * The glyphs are the design system's own (MY DS: sun, moon, computer; each in a line and a fill form), exported from Figma with
 * Sam's say-so and never drawn here. System is the computer: "follow this machine".
 *
 * An icon alone says nothing to a screen reader, so every button keeps its WORD as its accessible name (`aria-label`) and as a
 * desktop tooltip (`title`), which is an addition and never the only cue. What tells a sighted person which is active, with no hover
 * (there is none on a phone), is not colour alone: the selected button has a raised ground, a soft ring (`stroke/sub-300`, deliberately quiet: the glyph change is the main cue), AND its glyph changes
 * from the line form to the filled one. Phone targets are at least 44px tall; from `lg` they tighten to 28px with 16px glyphs.
 */
const GLYPH: Record<Theme, { line: IconName; fill: IconName }> = {
  light: { line: "sun-line", fill: "sun-fill" },
  dark: { line: "moon-line", fill: "moon-fill" },
  system: { line: "computer-line", fill: "computer-fill" },
};

export function ThemeSwitchView({ value, onChange }: { value: Theme | null; onChange: (theme: Theme) => void }) {
  return (
    <div role="group" aria-label="Theme" className="flex shrink-0 gap-0.5 rounded-10 bg-bg-weak-50 p-[3px]">
      {themeOptions.map((option) => {
        const selected = value === option.value;
        const glyph = GLYPH[option.value];
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            aria-label={option.label}
            title={option.label}
            onClick={() => onChange(option.value)}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-8 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text-strong-950 lg:min-h-7 ${
              selected
                ? "bg-bg-white-0 text-text-strong-950 ring-1 ring-inset ring-stroke-sub-300"
                : "text-text-sub-600 hover:bg-hover-weak hover:text-text-strong-950"
            }`}
          >
            <Icon name={selected ? glyph.fill : glyph.line} className="size-4" />
          </button>
        );
      })}
    </div>
  );
}

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  return <ThemeSwitchView value={theme} onChange={setTheme} />;
}

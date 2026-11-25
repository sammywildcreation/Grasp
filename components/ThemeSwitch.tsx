"use client";

import { SegmentedControl } from "./SegmentedControl";
import { themeOptions } from "@/lib/theme";
import { useTheme } from "@/lib/use-theme";

/**
 * Light / Dark / System, in the sidebar's account block.
 *
 * Not drawn in Figma — the account menu (5635:8258) arrives in Phase 4 and
 * will likely absorb this. It exists now because the design system has two
 * themes and no way to reach the second one, which made half of it
 * unverifiable. See "Tracked divergences" in CLAUDE.md.
 *
 * It is one of TWO controls for the theme (the other is Settings > General Settings), and both read and write through `useTheme`,
 * which is a window onto the one store in `lib/theme.ts`: there is no second place that holds the answer.
 *
 * No icons: the icon set is exported from the frames and there is no sun,
 * moon or monitor in it, and icons are never hand-drawn here. Three words.
 */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();

  return (
    <SegmentedControl
      label="Theme"
      options={themeOptions}
      value={theme}
      onChange={setTheme}
      fill
    />
  );
}

"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  applyTheme,
  getServerTheme,
  getTheme,
  setTheme,
  subscribeToTheme,
  themeOptions,
} from "@/lib/theme";

/**
 * Light / Dark / System, in the sidebar's account block.
 *
 * Not drawn in Figma — the account menu (5635:8258) arrives in Phase 4 and
 * will likely absorb this. It exists now because the design system has two
 * themes and no way to reach the second one, which made half of it
 * unverifiable. See "Tracked divergences" in CLAUDE.md.
 *
 * No icons: the icon set is exported from the frames and there is no sun,
 * moon or monitor in it, and icons are never hand-drawn here. Three words.
 *
 * The selected segment carries a border as well as a lighter ground. Ground
 * alone would not read — bg/white-0 on bg/weak-50 is a 4% move in light and
 * barely anything in dark.
 */
export function ThemeSwitch() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getTheme,
    getServerTheme,
  );

  // System is not a snapshot of the OS at the moment it was chosen: it has to
  // keep following. Only attached while System is the choice, so an explicit
  // Light or Dark is never overwritten by the OS changing.
  useEffect(() => {
    if (theme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => applyTheme("system");
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, [theme]);

  return (
    <div
      role="group"
      aria-label="Theme"
      className="flex gap-0.5 rounded-12 bg-bg-weak-50 p-0.5"
    >
      {themeOptions.map(({ value, label }) => {
        const selected = theme === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            onClick={() => setTheme(value)}
            className={`flex-1 rounded-10 border py-1.5 text-caption transition-colors ${
              selected
                ? "border-stroke-soft-200 bg-bg-white-0 text-text-strong-950"
                : "border-transparent text-text-soft-400 hover:bg-hover-weak hover:text-text-sub-600"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

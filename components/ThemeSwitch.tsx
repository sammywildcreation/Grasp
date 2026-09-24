"use client";

import { useEffect, useSyncExternalStore } from "react";
import { SegmentedControl } from "./SegmentedControl";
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
    <SegmentedControl
      label="Theme"
      options={themeOptions}
      value={theme}
      onChange={setTheme}
      fill
    />
  );
}

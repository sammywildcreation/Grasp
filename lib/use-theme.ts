"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  applyTheme,
  getServerTheme,
  getTheme,
  setTheme,
  subscribeToTheme,
  type Theme,
} from "@/lib/theme";

/**
 * The one way a component reads and sets the theme (Settings, 25 Nov 2026).
 *
 * The choice itself lives in `lib/theme.ts`, a module store, and this hook is only a window onto it: every control that shows or
 * sets the theme (the sidebar's switch, the Settings page's cards) goes through here, so they cannot hold two answers. A change made in
 * one is the same store write the other reads, so they agree in the same render, not "soon".
 *
 * **System keeps following the OS**, and that listener used to live inside the sidebar's `ThemeSwitch`. It lives here now, attached
 * only while System is the choice (an explicit Light or Dark is never overwritten by the OS changing), so any screen that shows the
 * theme keeps the promise on its own and does not depend on the sidebar being mounted. Two mounted controls attach two listeners that
 * make the same idempotent call.
 *
 * `theme` is null for the one frame before hydration (the server cannot know a browser's choice); a control renders nothing selected.
 */
export function useTheme(): { theme: Theme | null; setTheme: (next: Theme) => void } {
  const theme = useSyncExternalStore(subscribeToTheme, getTheme, getServerTheme);

  useEffect(() => {
    if (theme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => applyTheme("system");
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, [theme]);

  return { theme, setTheme };
}

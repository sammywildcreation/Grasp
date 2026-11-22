"use client";

import { useLayoutEffect } from "react";
import { applyTheme, getTheme } from "@/lib/theme";

/**
 * Puts the remembered theme on `<html>` when it mounts, and renders nothing (21 Nov 2026).
 *
 * For a page that can be rendered ON THE CLIENT of a first load. A `notFound()` thrown by a page makes Next serve an empty
 * `<html id="__next_error__">` shell and build the tree, the app shell around it included, in the browser; React never runs the
 * layout's inline theme script when it creates it there, so a dark-mode person got a light page with a light sidebar. A layout effect
 * runs before the first paint of that client render, so there is no flash; where the page was streamed normally the theme is
 * already on `<html>` and this changes nothing (`applyTheme` is idempotent). `error.tsx` and `global-error.tsx` do the same thing inline.
 */
export function ApplyRememberedTheme() {
  useLayoutEffect(() => {
    applyTheme(getTheme());
  }, []);
  return null;
}

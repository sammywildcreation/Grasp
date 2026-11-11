"use client";

import { useEffect } from "react";

/**
 * Warn before the reader leaves a page that holds something that cannot be made again (Record, 11 Nov 2026: a recording in progress, or one that has
 * not been saved yet). Three ways out exist and the browser covers only one of them:
 *
 *   1. closing the tab, reloading, typing a new address: `beforeunload`. The browser shows ITS OWN prompt (the words cannot be set); this makes it appear.
 *   2. clicking a link inside the app (the sidebar, Library, Home): the app router moves without unloading the page, so `beforeunload` never fires.
 *      A capture-phase click listener asks first, with `message`, and cancels the navigation if the reader says to stay.
 *   3. the Back button (above all on a phone): also an in-app move. A sentinel history entry is pushed when the guard turns on, so the first Back lands
 *      on the same page and is asked about; staying pushes the sentinel again, leaving goes back for real.
 *
 * WHAT IT CANNOT DO, and the page must not pretend it can: a crash, the browser or the OS killing the tab (a phone locking its screen, running out of
 * battery or memory), a sleeping laptop, the network or the power going, and navigation by something other than a click or Back (a script, the browser's
 * own address bar when `beforeunload` is suppressed by the browser's rules about pages the reader has not touched). Nothing here saves anything.
 */
export function useLeaveGuard(active: boolean, message: string): void {
  useEffect(() => {
    if (!active) return;
    let leaving = false;
    const sentinel = { graspLeaveGuard: true };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (leaving) return;
      e.preventDefault();
      e.returnValue = "";
    };

    const onClick = (e: MouseEvent) => {
      if (leaving || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      let url: URL;
      try {
        url = new URL(a.getAttribute("href") ?? "", location.href);
      } catch {
        return;
      }
      // Another site, or the same page: not an in-app move away from this one (an external link unloads the page and `beforeunload` asks).
      if (url.origin !== location.origin || url.pathname + url.search === location.pathname + location.search) return;
      if (!window.confirm(message)) {
        e.preventDefault();
        e.stopPropagation();
      } else {
        leaving = true;
      }
    };

    const onPopState = (e: PopStateEvent) => {
      if (leaving) return;
      // Back from the sentinel lands here with the page's own state. Ask; on "stay" put the sentinel back so the next Back is asked about too.
      if (e.state && (e.state as { graspLeaveGuard?: boolean }).graspLeaveGuard) return;
      if (window.confirm(message)) {
        leaving = true;
        history.back();
      } else {
        history.pushState(sentinel, "", location.href);
      }
    };

    history.pushState(sentinel, "", location.href);
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPopState);
      // The guard ends (the recording was saved, or the reader chose to leave): take the sentinel entry back out so Back is one press again.
      if (!leaving && (history.state as { graspLeaveGuard?: boolean } | null)?.graspLeaveGuard) {
        leaving = true;
        history.back();
      }
    };
  }, [active, message]);
}

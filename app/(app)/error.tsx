"use client";

import { useEffect, useLayoutEffect } from "react";
import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";
import { applyTheme, getTheme } from "@/lib/theme";

/**
 * A crashed render inside the app shell (21 Nov 2026).
 *
 * Lives in `app/(app)/`, so it renders INSIDE the (app) layout: the sidebar, the mobile top bar and the drawer stay, and
 * only the page area is replaced. It does not catch the layout's own failure (a layout that throws, say with the database
 * unreachable while it reads the profile, is above this boundary and falls to `global-error.tsx`).
 *
 * Nothing here is new: the page panel every screen sits in, the centred Notice-over-action column the upload screen's
 * failure uses, the existing `Notice` and `Button`. Wording is Sam's, verbatim.
 *
 * **It applies the remembered theme itself, when it mounts** (`applyTheme(getTheme())`, which is idempotent on a page that is already
 * themed). Found by running it: a server crash on a first load makes Next serve an empty `<html id="__next_error__">` shell and render
 * the whole tree, this boundary and the shell around it included, on the client; React never executes the layout's inline theme script
 * when it creates it on the client, so a dark-mode person got a light error page with a light sidebar. A layout effect runs before the
 * first paint of that client render.
 *
 * **"Try again" calls `retry`, not `reset`.** This Next (16.3) passes both. `reset` clears the error state and re-renders the
 * boundary's children WITHOUT fetching the segment again, so after a server component failed (the usual cause, and often a
 * passing one) it would show the same failure from the same payload: a button that does nothing. `retry` re-fetches and
 * re-renders, which is what a person pressing "Try again" means, and is what Next's own docs recommend for a temporary cause.
 * `reset` is the fallback if a build ever does not pass `retry`.
 */
export default function AppError({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset: () => void;
}) {
  useLayoutEffect(() => {
    applyTheme(getTheme());
  }, []);

  useEffect(() => {
    // The server-side log is matched by `digest`; the browser console is where a person who is helping finds out more.
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-18 bg-bg-white-0 px-4 py-16">
      <div className="flex w-full max-w-120 flex-col items-start gap-4">
        <Notice title="Something went wrong">
          That&apos;s on our end, not yours. Try again — if it keeps happening, reload the page.
        </Notice>
        <Button variant="primary" onClick={() => (retry ?? reset)()}>
          Try again
        </Button>
      </div>
    </div>
  );
}

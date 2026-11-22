"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import {
  BANNER_OFFSET_VAR,
  getConnectionState,
  getServerConnectionState,
  subscribeConnection,
} from "@/lib/connection-state";

/**
 * "Offline — dashboard banner" (light `5624:8194`, dark `5644:12408`; the banner is `5629:6987` / `5644:12802`), shown everywhere
 * in the app (Sam, 21 Nov 2026), not only on the dashboard: losing signal matters most mid-upload and mid-generation.
 *
 * Taken from the frame, nothing invented: a pill (radius 999) of `text/strong-950` (the frame binds the INK token as the ground, so it
 * is the page's ink in light and white in dark) with `text/white-0` text in Onest Medium 14/20, padding 11 / 18 / 11 / 16, a 10px gap,
 * an 8px `state/error/base` dot before the text, and a `0 8 24 -8` shadow at 18% black.
 *
 * **The words are Sam's of 22 Nov 2026, NOT the frame's.** The frame says "Grasp keeps everything and syncs the moment you're back", which promises
 * what the product does not do (an upload cut mid-transfer does not resume; a recording that is not saved yet lives only in its tab). The
 * sentence below is true of both. The frame is not changed here; Sam updates Figma himself.
 *
 * **Not dismissable, and goes by itself.** Dismissing a true statement helps nobody. What decides "offline", and why it is not
 * `navigator.onLine` alone, is in `lib/connection-state.ts`.
 *
 * **Where it sits, and why that is not the frame's overlay.** The frame floats it over the bottom of the page. A floating pill would
 * land on the reader's bottom toolbar (desktop and phone), the minimised sheet's bar and, if moved up, the top bar. So it is a ROW in
 * the layout instead, which nothing can be under: below `xl` at the top of the content (under the mobile top bar), from `xl` at the
 * bottom of the content column, centred, which is where the frame draws it. `order` does that from one element, so there is one
 * live region and one banner, never two copies. Appearing moves the page, which is the price of covering nothing.
 *
 * Below `xl` the source page's expanded sheet is `position: fixed` and measured from the top of the viewport, so the banner publishes
 * its height as `--app-banner-h` while it shows (see `BANNER_OFFSET_VAR`), and the sheet adds it.
 *
 * Announced to screen readers through a live region that is always in the tree: one inserted already full is not reliably read.
 */
export const OFFLINE_COPY = "You're offline. Keep this tab open — anything still running will wait for your connection.";

/** The pill alone, so the style guide can show it without a connection. */
export function OfflinePill() {
  return (
    <div className="flex max-w-full items-center gap-2.5 rounded-full bg-text-strong-950 py-[11px] pr-[18px] pl-4 text-onest-medium-xs text-text-white-0 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.18)]">
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-state-error-base" />
      <span>{OFFLINE_COPY}</span>
    </div>
  );
}

/** The gap the layout puts between this row and the page (`gap-2`). */
const GAP_PX = 8;

/** The connected banner: what the app mounts. All it does is read the connection and hand it to the view. */
export function ConnectionBanner() {
  const { offline } = useSyncExternalStore(subscribeConnection, getConnectionState, getServerConnectionState);
  return <ConnectionBannerView offline={offline} />;
}

/** The banner for a given state, so the offline markup can be rendered and tested without a connection (the server snapshot is always online). */
export function ConnectionBannerView({ offline }: { offline: boolean }) {
  const row = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const el = row.current;
    if (!offline || !el) {
      root.style.removeProperty(BANNER_OFFSET_VAR);
      return;
    }
    const publish = () => root.style.setProperty(BANNER_OFFSET_VAR, `${el.getBoundingClientRect().height + GAP_PX}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty(BANNER_OFFSET_VAR);
    };
  }, [offline]);

  return (
    <>
      <div role="status" className="sr-only">
        {offline ? OFFLINE_COPY : ""}
      </div>
      {offline ? (
        // The pill is hidden from the accessibility tree: the live region above says it once.
        <div ref={row} aria-hidden="true" className="order-first flex justify-center px-2 pt-2 lg:pt-0 xl:order-last xl:px-0">
          <OfflinePill />
        </div>
      ) : null}
    </>
  );
}

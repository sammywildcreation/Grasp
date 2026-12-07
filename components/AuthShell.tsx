import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "./Logo";
import { AuthCarousel } from "./AuthCarousel";

/**
 * The auth layout, two ways.
 *
 * From 640px up it is the split screen the desktop frames draw: form on the
 * left, orange panel on the right from 1024px. Below 640px it is the mobile
 * frame (Auth — Mobile · 1 · Login, 5740:7914) — the panel is gone entirely,
 * the form column becomes the screen, and the header stays put while the body
 * scrolls under it.
 *
 * **Below 640px the form is top-aligned, not vertically centred.** Register is
 * taller than a 390x844 viewport, and a centred flex child that overflows its
 * container loses its top edge to a scroll position you cannot reach.
 *
 * 640px is a build-time choice, not a drawn one. The frames are 390 with a
 * hard floor of 360; the thing that actually decides the breakpoint is the
 * social button row, which needs about 390px of its own and so clips on any
 * viewport under roughly 460. Tailwind's sm is the nearest step that clears
 * it with room to spare, and using one breakpoint for the whole screen beats
 * three that each need remembering.
 *
 * The panel's illustration is exported artwork from the frame rather than
 * redrawn by hand. Its heading and body are real text on top of it, so they
 * stay selectable and readable to a screen reader instead of being baked into
 * the image.
 *
 * **The logo and the name are a link to `/` (Sam, 7 Dec 2026).** Everyone on these screens is signed out, and for a signed-out
 * visitor `/` is the landing page, so the mark is the way back to it. (Someone who signs in meanwhile and presses it is sent on
 * to Home by the proxy, which is right too.) The link hugs the mark and the name; the row around it is not clickable.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh bg-bg-white-0 sm:h-auto sm:min-h-dvh sm:gap-3 sm:p-3">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center px-5 pt-4 pb-2 sm:p-5">
          <Link href="/" className="flex items-center gap-2.5 rounded-10">
            <Logo />
            <span className="text-body-large font-semibold leading-5 text-text-strong-950">
              Grasp
            </span>
          </Link>
        </div>

        {/* Scrolls under the header below sm; at sm and up the page grows
            and the whole thing scrolls as it always did. */}
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-5 pt-7 pb-6 sm:justify-center sm:overflow-visible sm:px-6 sm:pt-0 sm:pb-16">
          {/* 411px is the form column measured off 380:10366. */}
          <div className="w-full max-w-[411px]">{children}</div>
        </div>
      </div>

      {/* aria-hidden is gone, deliberately. It was right while this was a
          static picture with a caption; it is wrong now that the panel holds
          real controls, because a focusable button inside an aria-hidden
          subtree is a keyboard trap for a screen reader user. The cost is two
          tab stops of marketing before the form — the price of the dots being
          the pause mechanism WCAG 2.2.2 asks for. */}
      <aside className="relative hidden w-[702px] shrink-0 flex-col overflow-hidden rounded-18 bg-orange-500 lg:flex">
        {/* The artwork takes whatever height the copy leaves, and is clipped
            rather than overlapping it. Both used to be absolutely positioned,
            which held only while the copy stayed short — and because the image
            is absolute it painted OVER the static copy, so the text did not
            look wrong, it disappeared. A column cannot collide at any copy
            length, which is what the carousel needs. */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/auth-panel.png"
            alt=""
            /* Anchored to the BOTTOM of its box, not the top. The column
               reserves room for the copy, so the illustration gets less height
               than the panel and something has to fall outside it. Anchored
               top, that was the Quiz card; anchored bottom it is the empty
               patterned sky above the artwork, which costs nothing. */
            className="pointer-events-none absolute inset-x-0 bottom-0 w-full select-none"
          />
        </div>
        <div className="shrink-0 px-20 pb-24 text-center">
          <AuthCarousel />
        </div>
      </aside>
    </div>
  );
}

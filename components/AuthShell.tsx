import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { authCopy } from "@/lib/auth/messages";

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
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh bg-bg-white-0 sm:h-auto sm:min-h-dvh sm:gap-3 sm:p-3">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-2.5 px-5 pt-4 pb-2 sm:p-5">
          <Logo />
          <span className="text-body-large font-semibold leading-5 text-text-strong-950">
            Grasp
          </span>
        </div>

        {/* Scrolls under the header below sm; at sm and up the page grows
            and the whole thing scrolls as it always did. */}
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-5 pt-7 pb-6 sm:justify-center sm:overflow-visible sm:px-6 sm:pt-0 sm:pb-16">
          {/* 411px is the form column measured off 380:10366. */}
          <div className="w-full max-w-[411px]">{children}</div>
        </div>
      </div>

      <aside
        aria-hidden="true"
        className="relative hidden w-[702px] shrink-0 flex-col overflow-hidden rounded-18 bg-orange-500 lg:flex"
      >
        {/* The artwork takes whatever height the copy leaves, and is clipped
            rather than overlapping it. Both used to be absolutely positioned,
            which held only while the copy stayed two short lines — taking it
            to 24px for contrast ran it straight through the illustration. A
            column cannot collide at any copy length. */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/auth-panel.png"
            alt=""
            className="pointer-events-none absolute inset-x-0 top-0 w-full select-none"
          />
        </div>
        <div className="shrink-0 px-20 pb-14 text-center">
          <p className="text-section font-sans font-semibold text-text-white-0">
            {authCopy.panel.headline}
          </p>
          {/* 24px at full opacity, not 16px at 90%. White on orange/500 is
              3.16:1 — under AA for normal text, but AA Large starts at 24px
              and 3:1, so the size is what makes the copy legible rather than
              the panel changing colour. At 16px/90% it composited to 2.82:1,
              which failed even AA Large. The panel is a brand surface and
              stays orange/500. */}
          <p className="mt-3 text-onest-regular-xl font-sans text-text-white-0">
            {authCopy.panel.body}
          </p>
          <div className="mt-8 flex items-center justify-center gap-2">
            <span className="h-2.5 w-6 rounded-full bg-text-white-0" />
            <span className="size-2.5 rounded-full bg-text-white-0/40" />
            <span className="size-2.5 rounded-full bg-text-white-0/40" />
            <span className="size-2.5 rounded-full bg-text-white-0/40" />
          </div>
        </div>
      </aside>
    </div>
  );
}

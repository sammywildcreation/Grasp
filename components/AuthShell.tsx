import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { authCopy } from "@/lib/auth/messages";

/**
 * The split auth layout: form on the left, orange panel on the right.
 *
 * The panel's illustration is exported artwork from the frame rather than
 * redrawn by hand. Its heading and body are real text on top of it, so they
 * stay selectable and readable to a screen reader instead of being baked into
 * the image.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh gap-3 bg-bg-white-0 p-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2.5 p-5">
          <Logo />
          <span className="text-body-large font-semibold leading-5 text-text-strong-950">
            Grasp
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          {/* 411px is the form column measured off 380:10366. */}
          <div className="w-full max-w-[411px]">{children}</div>
        </div>
      </div>

      <aside
        aria-hidden="true"
        className="relative hidden w-[702px] shrink-0 overflow-hidden rounded-24 bg-orange-500 lg:block"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/auth-panel.png"
          alt=""
          className="pointer-events-none absolute inset-x-0 top-0 w-full select-none"
        />
        <div className="absolute inset-x-0 bottom-0 px-20 pb-24 text-center">
          <p className="text-section font-sans font-semibold text-text-white-0">
            {authCopy.panel.headline}
          </p>
          <p className="mt-3 text-body font-sans text-text-white-0/90">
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

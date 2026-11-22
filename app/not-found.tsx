import { ApplyRememberedTheme } from "@/components/ApplyRememberedTheme";
import { NotFoundContent } from "@/components/NotFoundContent";

/**
 * A URL that does not exist (21 Nov 2026).
 *
 * Renders inside the ROOT layout only, so it has the theme and the fonts but not the app shell: a visitor who mistyped an address may
 * not have a session, and the shell reads one. The content is shared with `app/(app)/not-found.tsx` (`NotFoundContent`), so the
 * wording is changed in one place. This file is only the frame: the page panel every screen sits in, centred.
 *
 * **It applies the remembered theme itself** (22 Nov 2026, the same `ApplyRememberedTheme` the in-app 404 uses). A URL that matches no
 * route is streamed normally and the layout's inline script themes it, but a `notFound()` thrown by a PAGE is served as Next's
 * client-rendered error shell, where that script never runs, and this file renders there too: in dark mode it came out light. The call is
 * idempotent where the page was already themed, and adds nothing to the markup.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col p-2">
      <ApplyRememberedTheme />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-18 bg-bg-white-0 px-4 py-16">
        <NotFoundContent />
      </div>
    </main>
  );
}

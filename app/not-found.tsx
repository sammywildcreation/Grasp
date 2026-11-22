import { NotFoundContent } from "@/components/NotFoundContent";

/**
 * A URL that does not exist (21 Nov 2026).
 *
 * Renders inside the ROOT layout only, so it has the theme and the fonts but not the app shell: a visitor who mistyped an address may
 * not have a session, and the shell reads one. The content is shared with `app/(app)/not-found.tsx` (`NotFoundContent`), so the
 * wording is changed in one place. This file is only the frame: the page panel every screen sits in, centred.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col p-2">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-18 bg-bg-white-0 px-4 py-16">
        <NotFoundContent />
      </div>
    </main>
  );
}

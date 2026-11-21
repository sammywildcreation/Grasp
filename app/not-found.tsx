import Link from "next/link";
import { Notice } from "@/components/Notice";

/**
 * A URL that does not exist (21 Nov 2026).
 *
 * Renders inside the ROOT layout only, so it has the theme and the fonts but not the app shell: a visitor who
 * mistyped an address may not have a session, and the shell reads one. Nothing here is new. It is the page panel
 * every screen sits in (`rounded-18 bg-bg-white-0`), the centred Notice-over-action column the upload screen's failure
 * uses, the existing `Notice`, and the dark action button the Library's empty state gives a `Link` (a `Button` is a
 * `<button>`, and nesting one in an anchor is invalid).
 *
 * "Go to Home" is `/home`: a signed-out visitor is sent on to sign in by the proxy, and carries `next` with them.
 *
 * Wording is Sam's, verbatim.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col p-2">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-18 bg-bg-white-0 px-4 py-16">
        <div className="flex w-full max-w-120 flex-col items-start gap-4">
          <Notice title="That page isn't here">It may have moved, or the link may be wrong.</Notice>
          <Link
            href="/home"
            className="flex h-10.5 items-center justify-center rounded-12 bg-bg-strong-950 px-4 text-ui-label text-text-white-0 transition-colors hover:bg-hover-strong"
          >
            Go to Home
          </Link>
        </div>
      </div>
    </main>
  );
}

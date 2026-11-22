import Link from "next/link";
import { Notice } from "./Notice";

/**
 * What a missing page says, in one place (21 Nov 2026), so that ONE change to the wording changes both 404s: `app/not-found.tsx`
 * (a URL outside the app, themed, no shell) and `app/(app)/not-found.tsx` (a source that does not exist, inside the app shell with
 * the sidebar). They differ only in the frame they put this in.
 *
 * Wording is Sam's. "Go to Home" is a `Link` to `/home` styled as the Library's dark action button (a `Button` is a `<button>`, and
 * nesting one in an anchor is invalid); a signed-out visitor is sent on to sign in by the proxy.
 */
export const NOT_FOUND_COPY = {
  title: "That page isn't here",
  body: "It may have moved, or the link may be wrong.",
  action: "Go to Home",
} as const;

export function NotFoundContent() {
  return (
    <div className="flex w-full max-w-120 flex-col items-start gap-4">
      <Notice title={NOT_FOUND_COPY.title}>{NOT_FOUND_COPY.body}</Notice>
      <Link
        href="/home"
        className="flex h-10.5 items-center justify-center rounded-12 bg-bg-strong-950 px-4 text-ui-label text-text-white-0 transition-colors hover:bg-hover-strong"
      >
        {NOT_FOUND_COPY.action}
      </Link>
    </div>
  );
}

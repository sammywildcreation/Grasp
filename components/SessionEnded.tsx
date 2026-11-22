import Link from "next/link";
import { Icon } from "./Icon";
import { authCopy } from "@/lib/auth/messages";
import { safeNext } from "@/lib/auth/oauth";

/**
 * The sign-in screen when the person was sent here because their session ended (22 Nov 2026): "Session expired", light `5647:8656`,
 * dark `5656:9025`. It sits in the same auth layout as the sign-in form (the logo, and the orange panel from 1024px), centred: the
 * alert badge, "You've been signed out", the two sentences, and one button.
 *
 * The button goes to the sign-in form and takes the page they were on with it: `next` is kept (as a path inside this app only, the
 * same rule the Google button uses), so signing in returns them where they were, exactly as before this screen existed.
 *
 * **Where it follows the frame and where it does not.** Words, layout, the Cal Sans 32/36 title and the 52px badge are the frame's.
 * The badge's disc is built from tokens, not the frame's `state/error/lighter` (which inverts to a solid block in dark: CLAUDE.md,
 * "Deleting a source"), the same call the delete confirm and the failed-generation screens make. **The button is the dark primary
 * every other button in the product is, where the frame draws it orange**: New source is the one orange button (14 Nov); the frame
 * is to be corrected. The frame's language picker is not built (there is no i18n), as on the sign-in screen.
 */
export function SessionEnded({ next }: { next?: string }) {
  const copy = authCopy.sessionEnded;
  const back = safeNext(next);
  const href = back ? `/login?next=${encodeURIComponent(back)}` : "/login";

  return (
    <div className="flex w-full flex-col items-center gap-6 text-center">
      <div className="flex w-full flex-col items-center gap-4.5">
        <span className="flex size-13 items-center justify-center rounded-full bg-bg-weak-50">
          <Icon name="alert-01" className="size-6.5 text-state-error-base" />
        </span>
        <h1 className="text-page-title font-display tracking-[-0.32px] text-text-strong-950">{copy.title}</h1>
        <p className="text-body text-text-sub-600">{copy.body}</p>
      </div>
      <Link
        href={href}
        className="flex h-10.5 w-full max-w-85.75 items-center justify-center rounded-12 bg-bg-strong-950 px-3 py-2 text-ui-label text-text-white-0 transition-colors hover:bg-hover-strong"
      >
        {copy.action}
      </Link>
    </div>
  );
}

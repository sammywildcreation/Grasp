"use client";

import { Button } from "./Button";
import { Notice } from "./Notice";
import { lostCopy, lostDestination, type LostBack, type LostReason } from "@/lib/lost";

/**
 * Shown IN PLACE OF a working message when the screen can no longer read the row its job is writing to (see
 * `useWatchedRow`'s `onError`). Nothing here is new: the existing `Notice` and the existing secondary `Button`.
 *
 * It says one of three things, because the watcher knows more than "the connection is down" (`lib/lost.ts`, Sam 22 Nov 2026):
 *
 * - **unreachable** (the default): "We couldn't reach the server. Check your connection and try again." with "Try again", which looks at
 *   the row now. The watcher keeps polling underneath, so when the connection comes back the screen recovers on its own and this goes
 *   away without being pressed. This is the original behaviour, unchanged.
 * - **gone**: "This <thing> isn't here any more." with "Go to Library" or "Go to Home", whichever the screen sits under. No retry: nothing
 *   will come back. The watcher still takes the message down if the row does reappear.
 * - **session**: "You've been signed out." with "Sign in again", which goes to the sign-in screen built for the redirect and returns the
 *   person to this page.
 *
 * The two that leave are plain buttons doing a full-page navigation (`navigate`, replaceable in a test): the page they came from is the
 * one that went stale, so a fresh server render is the right next page, and no router hook is needed.
 */
/** `onRetry` is optional only so the style guide (a server component) can show it; every screen passes one. */
export function ConnectionLost({
  reason = "unreachable",
  thing = "page",
  plural = false,
  back = "library",
  onRetry,
  navigate = (href) => window.location.assign(href),
}: {
  reason?: LostReason;
  /** What this screen is called, for "This <thing> isn't here any more." */
  thing?: string;
  /** "These flashcards aren't…" */
  plural?: boolean;
  back?: LostBack;
  onRetry?: () => void;
  navigate?: (href: string) => void;
}) {
  const copy = lostCopy(reason, { thing, plural, back });
  const onPress =
    reason === "unreachable"
      ? onRetry
      : () => navigate(lostDestination(reason, back, window.location.pathname));
  return (
    <Notice title={copy.title}>
      <div className="pt-2">
        <Button variant="secondary" onClick={onPress}>
          {copy.action}
        </Button>
      </div>
    </Notice>
  );
}

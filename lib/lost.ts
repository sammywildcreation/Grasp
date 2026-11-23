import { authCopy } from "./auth/messages";
import { signInAgainHref } from "./auth/session-ended";
import { CONNECTION_LOST_COPY } from "./connection";
import { RowGoneError, isJwtRejected } from "./row-watcher";

/**
 * What a waiting screen says when it can no longer read the row its job is writing to (22 Nov 2026, Sam's ruling).
 *
 * The watcher reports FOUR kinds (`RowGoneKind`, plus a plain failed read), and until now every one showed "We couldn't reach the server",
 * which is only true of one. Three messages now:
 *
 * - `unreachable`: a failed read, or a gone row whose cause the auth check could not establish (`unknown`). **The existing sentence, unchanged:**
 *   "We couldn't reach the server. Check your connection and try again." It is true of this case and ONLY this one. With "Try again".
 * - `gone`: `deleted` and `missing`, deliberately one message. The person does not care whether Grasp can PROVE it was deleted, and often it cannot
 *   (`missing` is "the session is fine and the row is absent", not a proof). "This <thing> isn't here any more." with a way back.
 * - `session`: "You've been signed out." with the action that goes to the sign-in screen built for the redirect (`SessionEnded`), which takes
 *   them back to the page they are on.
 *
 * A read that FAILS (as opposed to reading empty) is `unreachable`, EXCEPT when PostgREST refused the token: its documented JWT codes (`PGRST301`,
 * `PGRST303`, see `isJwtRejected`) are the session ending, so they say "You've been signed out." (23 Nov 2026; before this an expired token read as
 * "couldn't reach the server"). Mapped on the code only. Other failures stay `unreachable`.
 */
export type LostReason = "unreachable" | "gone" | "session";
export type LostBack = "library" | "home";

export function lostFromError(error: unknown): LostReason {
  if (error instanceof RowGoneError) {
    if (error.kind === "session") return "session";
    if (error.kind === "deleted" || error.kind === "missing") return "gone";
  }
  // PostgREST refused the token (its documented JWT codes, `isJwtRejected`): the session is over, whatever the network is doing.
  if (isJwtRejected(error)) return "session";
  return "unreachable";
}

const RANK: Record<LostReason, number> = { unreachable: 0, gone: 1, session: 2 };

/** Two watchers on one screen (the upload's source and transcript): say the more specific thing. A dead session outranks a missing row, which outranks a failed read. */
export function mostSpecific(a: LostReason | null, b: LostReason | null): LostReason | null {
  if (!a) return b;
  if (!b) return a;
  return RANK[b] > RANK[a] ? b : a;
}

/** "This quiz isn't here any more." / "These flashcards aren't here any more." */
export function goneTitle(thing: string, plural = false): string {
  return plural ? `These ${thing} aren't here any more.` : `This ${thing} isn't here any more.`;
}

/** Where "isn't here any more" goes: the Library for a screen that sits under a source, Home for one that sits under Home. */
export const BACK: Record<LostBack, { label: string; href: string }> = {
  library: { label: "Go to Library", href: "/library" },
  home: { label: "Go to Home", href: "/home" },
};

export const SESSION_LOST_COPY = {
  /** The title of the sign-in screen, as a sentence. Derived so the two cannot drift. */
  title: `${authCopy.sessionEnded.title}.`,
  /** The sign-in screen's own button label. */
  action: authCopy.sessionEnded.action,
} as const;

export type LostCopy = { title: string; action: string };

export function lostCopy(reason: LostReason, opts: { thing: string; plural?: boolean; back: LostBack }): LostCopy {
  if (reason === "session") return { title: SESSION_LOST_COPY.title, action: SESSION_LOST_COPY.action };
  if (reason === "gone") return { title: goneTitle(opts.thing, opts.plural), action: BACK[opts.back].label };
  return { title: CONNECTION_LOST_COPY.title, action: CONNECTION_LOST_COPY.retry };
}

/** Where the action goes, for the two reasons that navigate. `pathname` is the page the person is on. */
export function lostDestination(reason: "gone" | "session", back: LostBack, pathname: string): string {
  return reason === "session" ? signInAgainHref(pathname) : BACK[back].href;
}

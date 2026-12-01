/**
 * Deleting an account (Settings slice four, 1 Dec 2026): the words, and how an answer from the function becomes one of them.
 *
 * NO PASSWORD IS ASKED FOR (Sam's ruling), for anyone: the frame's "Confirm Deletion" field is gone because a Google account has no password and must be able to delete as easily.
 * The warning panel and its Delete Account button are the confirmation.
 *
 * The panel's body is Sam's, and it does NOT say "cannot be undone" itself: the heading above it carries that, and saying it twice in four lines read as nervous rather
 * than serious (Sam, 1 Dec 2026: the trailing sentence was dropped). It does not claim we keep nothing anywhere (backups are not something we can speak for). The frame's "your profile, posts, and personal
 * information" is replaced because Grasp has no posts.
 */
export const DELETE_ACCOUNT_COPY = {
  title: "Delete Account",
  line: "Manage the process of deleting account.",
  open: "Delete",
  /** The heading of the warning, as the frame uses it. */
  heading: "This action cannot be undone.",
  body: "Everything in your account goes with it — every source you've uploaded, and every summary, quiz and set of flashcards made from them.",
  discard: "Discard",
  confirm: "Delete Account",
  deleting: "Deleting…",
  /** Where each failure is said. Mine, flagged: the frame draws no failure. Each says what is true about the account NOW. */
  storageFailed: "We couldn't finish deleting your account. It's still here, though some of your files may already be gone. Try again.",
  deleteFailed: "Your files are gone, but we couldn't remove the account itself. Try again.",
  signedOut: "You've been signed out.",
  unreachable: "We couldn't reach the server. Check your connection and try again.",
  failed: "Couldn't delete your account. Try again.",
  /** The one line on the sign-in page afterwards (Sam: the person is told it happened, not dropped silently on a login form). */
  deleted: "Your account has been deleted.",
  /** Where the browser goes when it is done: a full load, so nothing of the signed-in app is left in memory. */
  after: "/login?deleted=1",
} as const;

export type DeleteError = "storage_failed" | "delete_failed" | "signed_out" | "unreachable" | "failed";
export type DeleteResult = { ok: true } | { ok: false; error: DeleteError };

/** What the function answered (an HTTP status and its JSON body), as a result. `null` status is "no answer at all". */
export function deleteResultFrom(status: number | null, body: unknown): DeleteResult {
  if (status === null) return { ok: false, error: "unreachable" };
  const b = (body && typeof body === "object" ? body : {}) as { ok?: unknown; error?: unknown };
  if (status >= 200 && status < 300 && b.ok === true) return { ok: true };
  if (status === 401 || status === 403 || b.error === "not_signed_in") return { ok: false, error: "signed_out" };
  if (b.error === "storage_failed") return { ok: false, error: "storage_failed" };
  if (b.error === "delete_failed") return { ok: false, error: "delete_failed" };
  return { ok: false, error: "failed" };
}

export function deleteMessage(error: DeleteError): string {
  const c = DELETE_ACCOUNT_COPY;
  switch (error) {
    case "storage_failed": return c.storageFailed;
    case "delete_failed": return c.deleteFailed;
    case "signed_out": return c.signedOut;
    case "unreachable": return c.unreachable;
    default: return c.failed;
  }
}

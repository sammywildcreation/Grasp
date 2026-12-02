/**
 * Send feedback (25 Nov 2026, Sam's ruling): the account menu's one way to reach a person.
 *
 * **THE ADDRESS LIVES IN THIS ONE CONSTANT.** Sam is changing it when his domain arrives, and that is a one-line edit here: nothing else in the app
 * writes the address (a test fails if one does). **It ships EMPTY, by ruling (25 Nov 2026): the brief's address was an unfilled placeholder, and
 * inventing one would send real mail to a stranger.** While it is empty (or not an address) the "Send feedback" item is NOT SHOWN, because a menu
 * item that opens nothing is what Grasp has spent weeks taking out. Setting the constant is all it takes to turn the item on.
 */
export const FEEDBACK_ADDRESS = "balosammy@gmail.com";

/** The subject the mail opens with, so feedback is recognisable in an inbox. */
export const FEEDBACK_SUBJECT = "Grasp feedback";

/** An address Grasp is willing to offer: something@something.tld, no spaces. Anything else (including empty) shows no item. */
export function isFeedbackAddress(address: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim());
}

export function feedbackHref(address: string): string {
  return `mailto:${address.trim()}?subject=${encodeURIComponent(FEEDBACK_SUBJECT)}`;
}

/**
 * Put text on the clipboard. True only when it really got there: the async API, then the old `execCommand` for a context without it (an insecure
 * origin, a permission refused). The caller says "Copied" only on true; on false the address is still on screen and selected for the reader to copy by hand.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // fall through to the older route
  }
  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  } catch {
    return false;
  }
}

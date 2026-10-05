/**
 * Evidence is stored EXACTLY as it matched the cited chunk — a PDF breaks lines
 * where the page broke them, so a stored sentence can carry newlines and runs of
 * spaces. The stored string is what proves the match, so it is never normalised
 * on the way in. Reading it is a different matter: this collapses whitespace for
 * DISPLAY, and only for display.
 */
export function displayEvidence(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * What the reader is told when transcription is paused. The two strings are Sam's, verbatim (28 Oct 2026); the time is
 * real, not "soon": the provider's own `retry-after` turned into the reader's local clock.
 */

export const TRANSCRIPTION_PAUSED_TITLE = "Transcription is paused";

export function transcriptionPausedBody(time: string) {
  return `Grasp has used up today's speech-to-text allowance. Nothing is lost — pick this up again after ${time}.`;
}

/**
 * When the pause ends, for a reader. The same calendar day reads as a time ("9:14 PM"); another day carries its weekday
 * ("Thu 9:14 AM") and past a week its date, so a daily limit that rolls into tomorrow never reads as a time already gone.
 * The clock is the reader's (their locale and zone), the same rule the flashcard deck's dates follow.
 */
export function formatResumeTime(
  pausedUntil: string | Date,
  now: Date = new Date(),
  opts: { locale?: string; timeZone?: string } = {},
): string | null {
  const at = pausedUntil instanceof Date ? pausedUntil : new Date(pausedUntil);
  if (Number.isNaN(at.getTime())) return null;
  const { locale, timeZone } = opts;
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone }).format(at);
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(d); // yyyy-mm-dd in the zone
  if (day(at) === day(now)) return time;
  const days = (at.getTime() - now.getTime()) / 86_400_000;
  if (days > 6) {
    return `${new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone }).format(at)}, ${time}`;
  }
  return `${new Intl.DateTimeFormat(locale, { weekday: "short", timeZone }).format(at)} ${time}`;
}

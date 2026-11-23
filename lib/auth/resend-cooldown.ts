/**
 * The resend cooldown (23 Nov 2026, Sam; frame "OTP — resend countdown", light `5647:7540`, dark `5656:7864`).
 *
 * **60 seconds**, because that is Supabase's own per-address cooldown on the OTP, signup-confirmation and password-reset endpoints (Sam confirmed it from
 * Supabase's rate-limit documentation). A shorter timer would let a person press into a refusal; a longer one would make them wait for nothing. The server
 * enforces it whatever this screen does: the countdown only stops the screen from offering a press the server would refuse.
 *
 * Time is held as the INSTANT the cooldown ends, never as a counter decremented once a second: a background tab's timer is throttled (Chrome can run it once
 * a minute), and a counter drifts while the instant does not. The screen asks again on every tick and when the tab comes back.
 */
export const RESEND_COOLDOWN_SECONDS = 60;

/** The instant (ms since the epoch) a cooldown started at `now` ends. */
export function cooldownEnds(now: number, seconds: number = RESEND_COOLDOWN_SECONDS): number {
  return now + seconds * 1000;
}

/** Whole seconds left, rounded UP (a part-second still has to be waited), never below zero. */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** `m:ss`, as the frame draws it ("0:42"). */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

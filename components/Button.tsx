import type { ButtonHTMLAttributes } from "react";

/**
 * Buttons, from "05 Components — As they exist now".
 *
 * Four variants are drawn: Primary action, Secondary, Delete everything
 * (destructive) and Ghost. Radius 12px — "Buttons, inputs, OTP boxes". Two more
 * exist in the screens but not on the foundations board: `inverse` and
 * `inverseRaised`, for the source-card Open button and the control on a toast.
 *
 * STATES
 *
 * focus     The one rule from "Focus states and keyboard order" — 2px orange,
 *           2px outside the shape, never replacing the border. It comes from
 *           the global :focus-visible rule, so every variant gets it.
 *
 * hover     Four ratified tokens, named by the kind of surface being hovered
 *           rather than by which component hovers it: hover/primary for the
 *           brand ground, hover/weak for weak and white grounds, hover/strong
 *           for dark ones, hover/error for destructive.
 *
 * disabled  text/soft-400's documented role is "Meta, hints, disabled", so a
 *           disabled control drops to a bg/weak-50 ground with text/soft-400
 *           ink, in every variant. A disabled button should not stay orange.
 *
 * Variants own both their ground and their ink. Do not re-colour a variant by
 * passing a bg-* or text-* class in `className`: two colour utilities of the
 * same kind resolve by stylesheet order, not by the order you wrote them, and
 * that produced an unreadable toast in dark mode.
 */
export type ButtonVariant =
  | "primary"
  | "secondary"
  | "destructive"
  | "ghost"
  | "ghostSoft"
  | "outline"
  | "inverse"
  | "surface";

const base =
  "inline-flex items-center justify-center rounded-12 px-4 py-2.5 text-ui-label font-sans " +
  "disabled:cursor-not-allowed disabled:bg-bg-weak-50 disabled:text-text-soft-400 " +
  "disabled:border-transparent";

const variants: Record<ButtonVariant, string> = {
  // The design's action button: ground bg/strong-950, ink text/white-0, both bound
  // variables, so in dark it inverts (#f9f8f6 ground, #0e121b ink) as the dark frames
  // draw it. NEW SOURCE is the one orange button and is not built from this.
  primary: "bg-bg-strong-950 text-text-white-0 enabled:hover:bg-hover-strong",
  secondary: "bg-bg-weak-50 text-text-strong-950 enabled:hover:bg-hover-weak",
  destructive:
    "bg-fill-error text-text-white-0 enabled:hover:bg-hover-error",
  ghost:
    "bg-bg-white-0 text-text-strong-950 border border-stroke-soft-200 enabled:hover:bg-hover-weak",
  // The outlined button: no fill, a 1px stroke bound to fill/primary (ORANGE), radius 12 from the
  // base, label text/strong-950. Its first use is the per-card "Show answer" on the all-cards
  // screen (12), where every read-only block has no stroke (Sam, 10 Oct 2026), so a stroke there
  // means "pressable" and has to clear 3:1 to do that job. This is the ONE place orange appears as
  // an outline, and the label stays dark so the row does not shout. Measured: fill/primary on the
  // screen's card is 2.95:1 in light (3.16:1 on the page) and 6.44:1 in dark; the greys were 1.04
  // and 1.46 in light. Ghost, not the black primary: a primary says "do this next" and a read-only
  // list has no next thing.
  outline:
    "bg-transparent text-text-strong-950 border border-fill-primary enabled:hover:bg-hover-weak",
  // "Back" on the all-cards screen (12), drawn in text/soft-400 on purpose and left
  // that way (Sam, 10 Oct 2026): 12 and 09 differ, 09's Done is the enabled ghost.
  ghostSoft:
    "bg-bg-white-0 text-text-soft-400 border border-stroke-soft-200 enabled:hover:bg-hover-weak",
  inverse:
    "bg-surface-inverse text-surface-inverse-text enabled:hover:bg-hover-strong",
  surface: "bg-bg-surface-800 text-text-white-0 enabled:hover:bg-hover-strong",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: { variant?: ButtonVariant } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`${base} transition-colors ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

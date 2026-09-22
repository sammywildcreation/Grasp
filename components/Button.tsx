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
 * hover     Every variant moves onto its own hover token. Those tokens are
 *           PENDING — Sam is defining them in Figma — and until then each one
 *           is its base token nudged toward black in light and toward white in
 *           dark, so no invented hex is sitting in the palette.
 *
 *           Sam named four: primary, secondary, ghost and the sidebar row.
 *           destructive, inverse and inverseRaised have tokens on the same
 *           derivation, because leaving three variants with no hover puts the
 *           dead button straight back. Worth confirming he wants those too.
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
  | "inverse"
  | "inverseRaised";

const base =
  "inline-flex items-center justify-center rounded-12 px-4 py-2.5 text-ui-label font-sans " +
  "disabled:cursor-not-allowed disabled:bg-bg-weak-50 disabled:text-text-soft-400 " +
  "disabled:border-transparent";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-orange-500 text-text-white-0 enabled:hover:bg-hover-primary",
  secondary:
    "bg-bg-weak-50 text-text-strong-950 enabled:hover:bg-hover-secondary",
  destructive:
    "bg-state-error-base text-text-white-0 enabled:hover:bg-hover-destructive",
  ghost:
    "bg-bg-white-0 text-text-strong-950 border border-stroke-soft-200 enabled:hover:bg-hover-ghost",
  inverse:
    "bg-surface-inverse text-surface-inverse-text enabled:hover:bg-hover-inverse",
  inverseRaised:
    "bg-surface-inverse-raised text-surface-inverse-text enabled:hover:bg-hover-inverse-raised",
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

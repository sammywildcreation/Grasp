import type { ButtonHTMLAttributes } from "react";

/**
 * Buttons, from "05 Components — As they exist now".
 *
 * Four variants are drawn: Primary action, Secondary, Delete everything
 * (destructive) and Ghost. Radius 12px — "Buttons, inputs, OTP boxes".
 *
 * Two more exist in the screens but not on the foundations board: the
 * source-card "Open" button and the "View" control on a toast, both of which
 * sit on a dark surface that stays dark in either theme. They are `inverse` and
 * `inverseRaised`, and both are on tokens still pending a dark value.
 *
 * States: rest and focus only. The focus ring is the one rule from "Focus
 * states and keyboard order" — 2px orange, 2px outside the shape, never
 * replacing the border — and it comes from the global :focus-visible rule.
 * Hover and disabled are deliberately absent: they belong to the eight
 * interaction states, which CLAUDE.md puts out of scope for now.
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
  "inline-flex items-center justify-center rounded-12 px-4 py-2.5 text-ui-label font-sans";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-orange-500 text-text-white-0",
  secondary: "bg-bg-weak-50 text-text-strong-950",
  destructive: "bg-state-error-base text-text-white-0",
  ghost: "bg-bg-white-0 text-text-strong-950 border border-stroke-soft-200",
  inverse: "bg-surface-inverse text-surface-inverse-text",
  inverseRaised: "bg-surface-inverse-raised text-surface-inverse-text",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: { variant?: ButtonVariant } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`${base} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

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
 * hover     Not drawn anywhere in the file. The first attempt moved the weak
 *           variants onto bg/soft-200, whose documented role is "Hover, inset
 *           areas" — but measured on the page that is #f5f5f5 to #f7f7f7 in
 *           light, a 0.8% step, which is a dead button. The palette simply has
 *           no hover step for a weak ground in light: there is no orange/600
 *           and no neutral between weak-50 and sub-300.
 *
 *           So every variant shifts brightness instead — down in light, up in
 *           dark, since a dark ground has to get lighter to register. No new
 *           colour enters the palette and it works on filled and unfilled
 *           grounds alike. It is a mechanism, not a token, and a real hover
 *           token would be better. Flagged for Sam.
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

/**
 * Light grounds darken on hover, dark grounds lighten — a ground already near
 * black cannot get darker and still be seen to change.
 */
const hover =
  "transition-[filter] enabled:hover:brightness-95 dark:enabled:hover:brightness-125";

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
      className={`${base} ${hover} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

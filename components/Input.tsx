import type { InputHTMLAttributes } from "react";

/**
 * Input, from "05 Components". Radius 12px — "Buttons, inputs, OTP boxes".
 *
 * Three states are drawn, and all three were measured off the frame:
 *   rest   bg/weak-50, no visible border
 *   focus  a 2px orange/500 border, plus the global focus ring outside it
 *   error  state/error/lighter ground with a 2px state/error/base border
 *
 * The border is 2px and transparent at rest so the box does not move when it
 * gains focus. The ring itself never replaces the border — see the one rule in
 * "Focus states and keyboard order".
 */
export function Input({
  invalid = false,
  className = "",
  ...props
}: { invalid?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const state = invalid
    ? "bg-state-error-lighter border-state-error-base text-text-strong-950"
    : "bg-bg-weak-50 border-transparent text-text-strong-950 focus:border-orange-500";

  return (
    <input
      aria-invalid={invalid || undefined}
      className={`w-full rounded-12 border-2 px-4 py-3 text-body font-sans placeholder:text-text-soft-400 ${state} ${className}`}
      {...props}
    />
  );
}

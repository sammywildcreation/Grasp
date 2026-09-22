import type { InputHTMLAttributes } from "react";

/**
 * Input, from "05 Components". Radius 12px — "Buttons, inputs, OTP boxes".
 *
 *   rest      bg/weak-50, no visible border
 *   hover     bg/soft-200, whose documented role is "Hover, inset areas"
 *   focus     a 2px orange/500 border, plus the global focus ring outside it
 *   error     bg/weak-50 ground, 2px state/error/base border, and helper text
 *             on state/error/text — a text-weight red, because
 *             state/error/base only reaches 3.35:1 on bg/weak-50 in light
 *   disabled  bg/weak-50 ground with text/soft-400 ink, whose documented role
 *             is "Meta, hints, disabled"
 *
 * The design draws the error state on a state/error/lighter ground, but that
 * token inverts to full-strength #fb3748 in dark — a gentle pink tint in light
 * becomes a saturated red block. The ground stays weak here and the error is
 * carried by the border and the helper text instead, which behaves in both
 * themes. Same reasoning as Notice.
 *
 * The border is 2px and transparent at rest so the box does not move when it
 * gains focus. The ring never replaces the border — see the one rule in
 * "Focus states and keyboard order".
 */
export function Input({
  invalid = false,
  helper,
  className = "",
  id,
  ...props
}: {
  invalid?: boolean;
  helper?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  const helperId = helper && id ? `${id}-helper` : undefined;

  const state = invalid
    ? "border-state-error-base"
    : "border-transparent enabled:hover:bg-bg-soft-200 focus:border-orange-500";

  return (
    <div className="flex flex-col gap-1.5">
      <input
        id={id}
        aria-invalid={invalid || undefined}
        aria-describedby={helperId}
        className={`w-full rounded-12 border-2 bg-bg-weak-50 px-4 py-3 text-body font-sans text-text-strong-950 placeholder:text-text-soft-400 disabled:cursor-not-allowed disabled:text-text-soft-400 disabled:placeholder:text-text-soft-400 ${state} ${className}`}
        {...props}
      />
      {helper ? (
        <p
          id={helperId}
          className={`text-small font-sans ${
            invalid ? "text-state-error-text" : "text-text-sub-600"
          }`}
        >
          {helper}
        </p>
      ) : null}
    </div>
  );
}

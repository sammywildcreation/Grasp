"use client";

import { useFormStatus } from "react-dom";

/**
 * The auth submit button. It is its own control because the frame draws it
 * full width at radius 12 and h-42, and because it has to reflect two states:
 * pending during a server action, and disabled until the form is valid, which
 * is how Login, Register and the OTP screen are all drawn — grey on an empty
 * form, orange once there is something to submit.
 */
export function AuthSubmit({
  children,
  disabled = false,
}: {
  children: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="flex h-10.5 w-full items-center justify-center rounded-12 bg-bg-strong-950 px-3 py-2 text-ui-label text-text-white-0 transition-colors enabled:hover:bg-hover-strong disabled:cursor-not-allowed disabled:bg-bg-weak-50 disabled:text-text-soft-400"
    >
      {children}
    </button>
  );
}

"use client";

import { useFormStatus } from "react-dom";

/**
 * The auth submit button. It is its own control because the frame draws it
 * full width at radius 12 and h-42, and because it has to reflect pending
 * state during a server action.
 */
export function AuthSubmit({ children }: { children: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-10.5 w-full items-center justify-center rounded-12 bg-orange-500 px-3 py-2 text-ui-label text-text-white-0 transition-colors enabled:hover:bg-hover-primary disabled:cursor-not-allowed disabled:bg-bg-weak-50 disabled:text-text-soft-400"
    >
      {children}
    </button>
  );
}

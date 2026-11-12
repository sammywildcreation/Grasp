"use client";

import { useFormStatus } from "react-dom";
import { signInWithGoogle } from "@/app/(auth)/actions";
import { oauthCopy } from "@/lib/auth/oauth";

/**
 * The Google button from the auth frames, live (12 Nov 2026). **APPLE IS REMOVED (11 Nov 2026, Sam's ruling):** Apple sign-in needs a
 * paid Apple developer account, which breaks the no-spend rule while Grasp is being built. The frames still draw it.
 *
 * It is its OWN form, outside the email form: a button inside that form would post whatever had been typed there (the password
 * included) to the Google action, and it would be held up by the email fields' required checks. The round trip is in
 * `lib/auth/oauth.ts` and `/auth/callback`.
 *
 * **They stack below 640px.** Side by side the pair needs about 390px, so on a
 * phone the second one clips: at 360 the page measured 387px wide and "Sign in
 * with Apple" lost its last letters. The labels are not shortened and the
 * icons do not stand in for them — the row goes vertical, each button fills
 * the width, 10px apart, 48px tall.
 */
function GoogleButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  const cls =
    "flex h-12 w-full items-center justify-center gap-3 rounded-12 border border-stroke-soft-200 bg-bg-weak-50 px-4 py-3 text-ui-label font-normal whitespace-nowrap text-text-strong-950 outline-none transition-colors hover:bg-hover-weak focus-visible:ring-2 focus-visible:ring-orange-500 disabled:cursor-not-allowed disabled:text-text-soft-400 sm:h-10.5 sm:w-auto sm:flex-1";
  return (
    // Disabled while the round trip starts: a second press would start a second one. The label does not change (no new words).
    <button type="submit" className={cls} disabled={pending} aria-busy={pending}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/google.svg" alt="" className="size-6" />
      {label}
    </button>
  );
}

export function SocialButtons({
  google,
  from,
  next,
  failed = false,
}: {
  google: string;
  from: "login" | "register";
  next?: string;
  failed?: boolean;
}) {
  return (
    <div className="flex w-full flex-col gap-3">
      <form action={signInWithGoogle} className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-4">
        <input type="hidden" name="from" value={from} />
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <GoogleButton label={google} />
      </form>
      {failed ? (
        <p role="alert" className="text-small text-state-error-text">
          {oauthCopy.failed}
        </p>
      ) : null}
    </div>
  );
}

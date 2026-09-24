"use client";

import { useActionState, useRef, useState } from "react";
import { AuthSubmit } from "./AuthSubmit";
import { resendOtp, verifyOtp, type AuthState } from "@/app/(auth)/actions";
import { authCopy } from "@/lib/auth/messages";

const LENGTH = 6;

/**
 * The six-box code entry from 5647:7354, with the two failure states the
 * design draws: a wrong code (5647:7726) and an expired one (5647:7912).
 *
 * The focused box in the frame is an orange/50 tint with a dark digit. That
 * pairing is trap 1 — orange/50 does not invert, so the digit would go white
 * on near-white in dark. The focus is carried by the orange border instead and
 * the ground stays weak, the same call made for Notice and the error input.
 *
 * **The boxes are fluid, and that is a decision rather than a transcription.**
 * The mobile frame (5740:12300) draws six 48x56 boxes 9px apart, which is
 * 333px of row. At the 360px floor there are only 320px between the margins,
 * so the row as drawn would clip — and there is no 360 frame for this screen
 * to copy the answer from. Each box therefore flexes and caps at the drawn
 * 48px: at 390 and above it is exactly the frame, and at 360 the six boxes
 * share what there is instead of pushing the sixth off the edge.
 */
export function OtpForm({ email }: { email: string }) {
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(""));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const [state, action] = useActionState<AuthState, FormData>(
    verifyOtp,
    undefined,
  );
  const [resent, resend] = useActionState<AuthState, FormData>(
    resendOtp,
    undefined,
  );

  // Nothing sets "expired" today: GoTrue returns the same error for an
  // expired code and a wrong one, so verifyOtp always reports "invalid". The
  // state and its copy stay wired up because the screen is designed and the
  // distinction is recoverable from our own send timestamp if Sam wants it.
  const expired = state?.error === "expired";
  const invalid = state?.error === "invalid";
  const code = digits.join("");

  function setAt(i: number, value: string) {
    const next = [...digits];
    next[i] = value;
    setDigits(next);
  }

  function onChange(i: number, raw: string) {
    const value = raw.replace(/\D/g, "");
    if (!value) return setAt(i, "");

    if (value.length > 1) {
      // A pasted code fills from here onward.
      const next = [...digits];
      for (let k = 0; k < value.length && i + k < LENGTH; k++) {
        next[i + k] = value[k];
      }
      setDigits(next);
      boxes.current[Math.min(i + value.length, LENGTH - 1)]?.focus();
      return;
    }

    setAt(i, value);
    if (i < LENGTH - 1) boxes.current[i + 1]?.focus();
  }

  function onKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      boxes.current[i - 1]?.focus();
    }
    if (e.key === "ArrowLeft" && i > 0) boxes.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < LENGTH - 1) boxes.current[i + 1]?.focus();
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-page-title font-display text-text-strong-950">
          {expired ? authCopy.verify.expiredTitle : authCopy.verify.title}
        </h1>
        <p className="text-body-large text-text-sub-600">
          {expired ? authCopy.verify.expiredBody : authCopy.verify.body(email)}
        </p>
      </div>

      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="token" value={code} />

        <div className="flex gap-[9px] sm:gap-3">
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => {
                boxes.current[i] = el;
              }}
              value={d}
              onChange={(e) => onChange(i, e.target.value)}
              onKeyDown={(e) => onKeyDown(i, e)}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              maxLength={LENGTH}
              aria-label={`Digit ${i + 1} of ${LENGTH}`}
              className={`h-14 min-w-0 max-w-12 flex-1 rounded-12 border-2 bg-bg-weak-50 text-center text-card-title text-text-strong-950 outline-none sm:h-12 ${
                invalid || expired
                  ? "border-state-error-base"
                  : "border-transparent focus:border-orange-500"
              }`}
            />
          ))}
        </div>

        {expired ? (
          <p className="text-small text-text-soft-400">
            {authCopy.verify.expiredHint}
          </p>
        ) : invalid ? (
          <p role="alert" className="text-small text-state-error-text">
            {authCopy.verify.wrong}
          </p>
        ) : (
          <p className="text-small text-orange-500">
            {authCopy.verify.resendPrompt}{" "}
            <button
              type="button"
              onClick={() => resend(new FormData())}
              className="underline-offset-2 hover:underline"
            >
              {authCopy.verify.resendAction}
            </button>
          </p>
        )}

        {resent?.error ? (
          <p role="alert" className="text-small text-state-error-text">
            {resent.error}
          </p>
        ) : null}

        <AuthSubmit disabled={code.length < LENGTH}>
          {authCopy.verify.submit}
        </AuthSubmit>
      </form>

      <form action={resend}>
        <input type="hidden" name="email" value={email} />
        {expired ? (
          <AuthSubmit>{authCopy.verify.expiredSubmit}</AuthSubmit>
        ) : null}
      </form>
    </div>
  );
}

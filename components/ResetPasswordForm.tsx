"use client";

import { useActionState, useRef, useState } from "react";
import { AuthField } from "./AuthField";
import { AuthSubmit } from "./AuthSubmit";
import { setNewPassword, type NewPasswordState } from "@/app/(auth)/actions";
import { authCopy } from "@/lib/auth/messages";
import { resetCopy } from "@/lib/auth/reset";
import { PASSWORD_MAX } from "@/lib/password-rules";

/**
 * "Create new password" (380:11112), shown once the code has been accepted. If the session the code opened is gone before the password is
 * saved, the reset says so and starts again: nothing about that is the reader's doing.
 */
export function ResetPasswordForm({ onRestart }: { onRestart: () => void }) {
  const [state, action] = useActionState<NewPasswordState, FormData>(setNewPassword, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [valid, setValid] = useState(false);

  if (state?.error === "timed_out") {
    return (
      <div className="flex w-full flex-col gap-6" role="alert">
        <p className="text-body-large text-text-sub-600">{resetCopy.timedOut}</p>
        <button
          type="button"
          onClick={onRestart}
          className="flex h-10.5 w-full items-center justify-center rounded-12 bg-bg-strong-950 px-3 py-2 text-ui-label text-text-white-0 transition-colors hover:bg-hover-strong"
        >
          {resetCopy.timedOutAction}
        </button>
      </div>
    );
  }

  const text = state?.error === "mismatch" ? resetCopy.mismatch : state?.error ? state.error : null;

  return (
    <form
      ref={formRef}
      action={action}
      onInput={() => setValid(formRef.current?.checkValidity() ?? false)}
      className="flex w-full flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        <h1 className="text-page-title font-display text-text-strong-950">{resetCopy.newTitle}</h1>
        <p className="text-body-large text-text-sub-600">{resetCopy.newBody}</p>
      </div>

      <div className="flex flex-col gap-4">
        <AuthField
          label={authCopy.register.passwordLabel}
          name="password"
          type="password"
          icon="square-lock-02"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
        />
        <AuthField
          label={authCopy.register.confirmLabel}
          name="confirmPassword"
          type="password"
          icon="square-lock-02"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
        />
      </div>

      {text ? (
        <p role="alert" className="text-small text-state-error-text">
          {text}
        </p>
      ) : null}

      <AuthSubmit disabled={!valid}>{resetCopy.newSubmit}</AuthSubmit>
    </form>
  );
}

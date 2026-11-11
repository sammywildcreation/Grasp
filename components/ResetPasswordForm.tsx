"use client";

import { useActionState, useRef, useState } from "react";
import { AuthField } from "./AuthField";
import { AuthSubmit } from "./AuthSubmit";
import { RequestResetForm } from "./RequestResetForm";
import { setNewPassword, type NewPasswordState } from "@/app/(auth)/actions";
import { authCopy } from "@/lib/auth/messages";
import { resetCopy } from "@/lib/auth/reset";

/**
 * "Create new password" (380:11112). A link that does not work (expired or already used: the server cannot tell them apart) shows
 * "Reset link expired" (5647:8284) with its form for a new one, and says nothing about the person having done anything wrong.
 */
export function ResetPasswordForm({ tokenHash }: { tokenHash: string }) {
  const [state, action] = useActionState<NewPasswordState, FormData>(setNewPassword, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [valid, setValid] = useState(false);

  if (state?.error === "expired") return <RequestResetForm expired />;

  const text =
    state?.error === "mismatch" ? resetCopy.mismatch : state?.error ? state.error : null;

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
        />
        <AuthField
          label={authCopy.register.confirmLabel}
          name="confirmPassword"
          type="password"
          icon="square-lock-02"
          autoComplete="new-password"
        />
      </div>

      {text ? (
        <p role="alert" className="text-small text-state-error-text">
          {text}
        </p>
      ) : null}

      {/* Once the token has been spent (the password was then refused), the session holds the permission and the token is no longer sent. */}
      {state?.recovered ? null : <input type="hidden" name="token_hash" value={tokenHash} />}
      <AuthSubmit disabled={!valid}>{resetCopy.newSubmit}</AuthSubmit>
    </form>
  );
}

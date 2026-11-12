"use client";

import { useActionState, useRef, useState } from "react";
import { AuthField } from "./AuthField";
import { AuthSubmit } from "./AuthSubmit";
import { requestReset, type ResetRequestState } from "@/app/(auth)/actions";
import { resetCopy } from "@/lib/auth/reset";

/**
 * "Forgot password" (380:10943): the email address, then on to the code. The answer is the same for an address with an account and one without
 * (`lib/auth/reset.ts`), and the next screen is the confirmation, so nothing here depends on the account.
 */
export function RequestResetForm({ onSent }: { onSent: (email: string) => void }) {
  const [state, action] = useActionState<ResetRequestState, FormData>(async (prev, formData) => {
    const result = await requestReset(prev, formData);
    if (result?.sent) onSent(result.email ?? "");
    return result;
  }, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [valid, setValid] = useState(false);

  return (
    <form
      ref={formRef}
      action={action}
      onInput={() => setValid(formRef.current?.checkValidity() ?? false)}
      className="flex w-full flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        <h1 className="text-page-title font-display text-text-strong-950">{resetCopy.forgotTitle}</h1>
        <p className="text-body-large text-text-sub-600">{resetCopy.forgotBody}</p>
      </div>

      <AuthField
        label="Email Address"
        name="email"
        type="email"
        icon="mail-02"
        placeholder="Enter email address"
        autoComplete="email"
      />

      {state?.error ? (
        <p role="alert" className="text-small text-state-error-text">
          {resetCopy.unreachable}
        </p>
      ) : null}

      <AuthSubmit disabled={!valid}>{resetCopy.forgotSubmit}</AuthSubmit>
    </form>
  );
}

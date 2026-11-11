"use client";

import { useActionState, useRef, useState } from "react";
import { AuthField } from "./AuthField";
import { AuthSubmit } from "./AuthSubmit";
import { Icon } from "./Icon";
import { requestReset, type ResetRequestState } from "@/app/(auth)/actions";
import { resetCopy } from "@/lib/auth/reset";

/**
 * "Forgot password" (380:10943) and, with `expired`, "Reset link expired" (5647:8284): the same form, because the expired screen's job is
 * to ask for a new link. After a request both show the same confirmation, whether or not the address has an account
 * (`lib/auth/reset.ts`). The confirmation has no frame: its words are mine.
 */
export function RequestResetForm({ expired = false }: { expired?: boolean }) {
  const [state, action] = useActionState<ResetRequestState, FormData>(requestReset, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [valid, setValid] = useState(false);

  if (state?.sent) {
    return (
      <div className="flex w-full flex-col gap-2" role="status">
        <h1 className="text-page-title font-display text-text-strong-950">{resetCopy.sentTitle}</h1>
        <p className="text-body-large text-text-sub-600">{resetCopy.sentBody}</p>
        <p className="text-small text-text-soft-400">{resetCopy.sentHint}</p>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      action={action}
      onInput={() => setValid(formRef.current?.checkValidity() ?? false)}
      className="flex w-full flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        {expired ? (
          <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-bg-weak-50">
            <Icon name="alert-01" className="size-6 text-state-error-base" />
          </div>
        ) : null}
        <h1 className="text-page-title font-display text-text-strong-950">
          {expired ? resetCopy.expiredTitle : resetCopy.forgotTitle}
        </h1>
        <p className="text-body-large text-text-sub-600">
          {expired ? resetCopy.expiredBody : resetCopy.forgotBody}
        </p>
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

      <AuthSubmit disabled={!valid}>{expired ? resetCopy.expiredSubmit : resetCopy.forgotSubmit}</AuthSubmit>
    </form>
  );
}

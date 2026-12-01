"use client";

import { PASSWORD_MAX } from "@/lib/password-rules";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AuthField } from "./AuthField";
import { NAME_MAX } from "@/lib/profile";
import { AuthSubmit } from "./AuthSubmit";
import { SocialButtons } from "./SocialButtons";
import { signIn, signUp, type AuthState } from "@/app/(auth)/actions";
import { authCopy } from "@/lib/auth/messages";

/**
 * Login and Register share a layout, a heading and a footer; only their fields
 * and their action differ. Copy comes from lib/auth/messages, which is
 * transcribed from the frames.
 */
export function AuthForm({
  kind,
  next,
  footer,
  oauthFailed = false,
}: {
  kind: "login" | "register";
  next?: string;
  footer: ReactNode;
  /** The Google round trip came back broken (`?oauth=failed`): one line under the Google button. A cancel carries nothing and shows nothing. */
  oauthFailed?: boolean;
}) {
  const isLogin = kind === "login";
  const copy = isLogin ? authCopy.login : authCopy.register;
  const [state, action] = useActionState<AuthState, FormData>(
    isLogin ? signIn : signUp,
    undefined,
  );

  // The frames draw the submit grey on an empty form. Native validity covers
  // it: every field is required and the email field is typed, so this is the
  // browser's own answer rather than a second set of rules to keep in step.
  const formRef = useRef<HTMLFormElement>(null);
  const [valid, setValid] = useState(false);

  return (
    <div className="flex w-full flex-col gap-10">
      <div className="flex w-full flex-col gap-6">
        <form
          ref={formRef}
          action={action}
          onInput={() => setValid(formRef.current?.checkValidity() ?? false)}
          className="flex w-full flex-col gap-6"
        >
          <div className="flex flex-col gap-2">
            <p className="text-[20px] leading-[30px] text-text-strong-950">
              {authCopy.greeting} 👋
            </p>
            <h1 className="text-page-title font-display tracking-[-0.32px] text-text-strong-950">
              {authCopy.headline}
            </h1>
          </div>

          <div className="flex flex-col gap-4">
            {!isLogin && (
              <AuthField
                label={authCopy.register.nameLabel}
                name="fullName"
                icon="mail-02"
                placeholder={authCopy.register.namePlaceholder}
                autoComplete="name"
                maxLength={NAME_MAX}
              />
            )}

            <AuthField
              label={copy.emailLabel}
              name="email"
              type="email"
              icon="mail-02"
              placeholder={copy.emailPlaceholder}
              autoComplete="email"
            />

            <AuthField
              label={copy.passwordLabel}
              name="password"
              type="password"
              icon="square-lock-02"
              autoComplete={isLogin ? "current-password" : "new-password"}
              maxLength={isLogin ? undefined : PASSWORD_MAX}
            />

            {!isLogin && (
              <AuthField
                label={authCopy.register.confirmLabel}
                name="confirmPassword"
                type="password"
                icon="square-lock-02"
                autoComplete="new-password"
                maxLength={PASSWORD_MAX}
              />
            )}

            {isLogin && (
              <p className="text-right text-ui-label font-normal text-text-sub-600">
                <Link href="/forgot-password" className="hover:text-text-strong-950">
                  {authCopy.login.forgot}
                </Link>
              </p>
            )}
          </div>

          {state?.error ? (
            <p role="alert" className="text-small text-state-error-text">
              {state.error}
            </p>
          ) : null}

          {next ? <input type="hidden" name="next" value={next} /> : null}
          <AuthSubmit disabled={!valid}>{copy.submit}</AuthSubmit>
        </form>

        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-stroke-soft-200" />
          <span className="text-ui-label text-text-sub-600">
            {copy.divider}
          </span>
          <span className="h-px flex-1 bg-stroke-soft-200" />
        </div>

        <SocialButtons google={copy.google} from={kind} next={next} failed={oauthFailed} />
      </div>

      {footer}
    </div>
  );
}

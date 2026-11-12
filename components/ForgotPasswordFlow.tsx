"use client";

import { useState } from "react";
import { OtpForm } from "./OtpForm";
import { RequestResetForm } from "./RequestResetForm";
import { ResetPasswordForm } from "./ResetPasswordForm";
import { resendResetCode, verifyResetCode } from "@/app/(auth)/actions";
import { resetCopy } from "@/lib/auth/reset";

/**
 * Reset by code, in three steps on one route: the email address, the six-digit code (the SAME input signup uses), the new password.
 * The address lives in this component's state and not in the URL, and the code screen is shown for every address, so nothing on screen
 * depends on whether the address has an account. A reload starts again, which costs one more email and leaks nothing.
 */
export function ForgotPasswordFlow() {
  const [email, setEmail] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  if (verified) {
    return (
      <ResetPasswordForm
        onRestart={() => {
          setVerified(false);
          setEmail(null);
        }}
      />
    );
  }
  if (email !== null) {
    return (
      <OtpForm
        email={email}
        verifyAction={verifyResetCode}
        resendAction={resendResetCode}
        copy={{ title: resetCopy.codeTitle, body: resetCopy.codeBody, wrong: resetCopy.codeWrong, resent: resetCopy.codeResent }}
        onVerified={() => setVerified(true)}
        resendWhenInvalid
      />
    );
  }
  return <RequestResetForm onSent={setEmail} />;
}

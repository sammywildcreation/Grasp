"use client";

import { OtpForm } from "./OtpForm";
import { ResetPasswordForm } from "./ResetPasswordForm";
import { resetCopy } from "@/lib/auth/reset";

/** Style guide only: the reset code screen with a stub that answers "wrong or expired" (nothing is sent), and the new-password screen (never submitted here). */
export function ResetFlowPreview({ stage }: { stage: "code" | "wrong" | "password" }) {
  if (stage === "password") return <ResetPasswordForm onRestart={() => {}} />;
  return (
    <OtpForm
      email="sam@example.com"
      verifyAction={async () => (stage === "wrong" ? { error: "invalid" } : undefined)}
      resendAction={async () => ({ sent: true })}
      copy={{ title: resetCopy.codeTitle, body: resetCopy.codeBody, wrong: resetCopy.codeWrong, resent: resetCopy.codeResent }}
      resendWhenInvalid
    />
  );
}

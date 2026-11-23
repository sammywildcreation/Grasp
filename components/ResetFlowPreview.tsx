"use client";

import { OtpForm } from "./OtpForm";
import { ResetPasswordForm } from "./ResetPasswordForm";
import { resetCopy } from "@/lib/auth/reset";

/** Style guide only: the reset code screen with a stub that answers "wrong or expired" (nothing is sent), and the new-password screen (never submitted here). */
export function ResetFlowPreview({ stage }: { stage: "code" | "wrong" | "password" | "counting" | "refused" }) {
  if (stage === "password") return <ResetPasswordForm onRestart={() => {}} />;
  return (
    <OtpForm
      email="sam@example.com"
      verifyAction={async () => (stage === "wrong" ? { error: "invalid" } : undefined)}
      // "refused" stands in for the server saying no (the text is a stub, not Supabase's): the line is shown and the link stays.
      resendAction={async () => (stage === "refused" ? { error: "The server refused that request." } : { sent: true })}
      copy={{ title: resetCopy.codeTitle, body: resetCopy.codeBody, wrong: resetCopy.codeWrong, resent: resetCopy.codeResent }}
      resendWhenInvalid
      // The earlier previews show the link, as they always did; "counting" shows the cooldown line from 0:42, the frame's own figure (23 Nov 2026).
      cooldownSeconds={stage === "counting" ? 42 : 0}
    />
  );
}

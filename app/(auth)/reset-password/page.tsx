import { redirect } from "next/navigation";

/**
 * Password reset used to arrive here from an emailed link. It is a six-digit code now (12 Nov 2026), entered on /forgot-password, so a
 * link already in someone's inbox lands on the start of the flow instead of an error. Kept public (see the proxy) so that redirect works
 * signed out.
 */
export default function ResetPasswordPage() {
  redirect("/forgot-password");
}

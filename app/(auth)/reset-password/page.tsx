import Link from "next/link";
import { Icon } from "@/components/Icon";
import { RequestResetForm } from "@/components/RequestResetForm";
import { ResetPasswordForm } from "@/components/ResetPasswordForm";
import { resetCopy } from "@/lib/auth/reset";

export const metadata = { title: "Create new password — Grasp" };

/**
 * Where the emailed link lands (`?token_hash=…`). The page does NOT spend the token: it only shows the form, and the token is verified
 * when the new password is submitted, so an email scanner opening the link cannot use it up. A visit with no token is an expired link.
 */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token_hash: tokenHash } = await searchParams;
  const token = typeof tokenHash === "string" ? tokenHash : "";

  return (
    <div className="flex w-full flex-col gap-8">
      {token ? <ResetPasswordForm tokenHash={token} /> : <RequestResetForm expired />}
      <Link href="/login" className="flex items-center justify-center gap-2 text-ui-label text-text-strong-950">
        <Icon name="arrow-left" className="size-6" />
        {resetCopy.back}
      </Link>
    </div>
  );
}

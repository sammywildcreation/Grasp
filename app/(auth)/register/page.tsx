import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { authCopy } from "@/lib/auth/messages";
import { FAILED_VALUE } from "@/lib/auth/oauth";

export const metadata = { title: "Create account — Grasp" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { oauth } = await searchParams;
  return (
    <AuthForm
      kind="register"
      oauthFailed={oauth === FAILED_VALUE}
      footer={
        <p className="text-center text-ui-label text-text-sub-600">
          {authCopy.register.switchPrompt}{" "}
          <Link href="/login" className="font-semibold">
            {authCopy.register.switchAction}
          </Link>
        </p>
      }
    />
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/Icon";
import { OtpForm } from "@/components/OtpForm";
import { authCopy } from "@/lib/auth/messages";

export const metadata = { title: "Check your email — Grasp" };

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { email } = await searchParams;
  if (typeof email !== "string" || !email) redirect("/login");

  return (
    <div className="flex w-full flex-col gap-8">
      <OtpForm email={email} />
      <Link
        href="/login"
        className="flex items-center justify-center gap-2 text-ui-label text-text-strong-950"
      >
        <Icon name="arrow-left" className="size-6" />
        {authCopy.verify.back}
      </Link>
    </div>
  );
}

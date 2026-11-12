import Link from "next/link";
import { ForgotPasswordFlow } from "@/components/ForgotPasswordFlow";
import { Icon } from "@/components/Icon";
import { resetCopy } from "@/lib/auth/reset";

export const metadata = { title: "Forgot password — Grasp" };

export default function ForgotPasswordPage() {
  return (
    <div className="flex w-full flex-col gap-8">
      <ForgotPasswordFlow />
      <Link href="/login" className="flex items-center justify-center gap-2 text-ui-label text-text-strong-950">
        <Icon name="arrow-left" className="size-6" />
        {resetCopy.back}
      </Link>
    </div>
  );
}

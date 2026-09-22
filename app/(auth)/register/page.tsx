import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { authCopy } from "@/lib/auth/messages";

export const metadata = { title: "Create account — Grasp" };

export default function RegisterPage() {
  return (
    <AuthForm
      kind="register"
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

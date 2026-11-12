import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { Notice } from "@/components/Notice";
import { authCopy } from "@/lib/auth/messages";
import { FAILED_VALUE } from "@/lib/auth/oauth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata = { title: "Sign in — Grasp" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next, oauth } = await searchParams;

  // Developer-facing, not product copy: without keys nothing on this screen
  // can work, and a silent failure on submit is worse than saying so.
  if (!isSupabaseConfigured()) {
    return (
      <Notice title="Supabase is not configured">
        Copy <code>.env.local.example</code> to <code>.env.local</code> and fill
        in the project URL and anon key, then restart the dev server. The steps
        are in <code>supabase/README.md</code>.
      </Notice>
    );
  }

  return (
    <AuthForm
      kind="login"
      next={typeof next === "string" ? next : undefined}
      oauthFailed={oauth === FAILED_VALUE}
      footer={
        <p className="text-center text-ui-label text-text-sub-600">
          {authCopy.login.switchPrompt}{" "}
          <Link href="/register" className="font-semibold">
            {authCopy.login.switchAction}
          </Link>
        </p>
      }
    />
  );
}

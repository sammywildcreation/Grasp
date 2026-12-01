import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { SessionEnded } from "@/components/SessionEnded";
import { Notice } from "@/components/Notice";
import { authCopy } from "@/lib/auth/messages";
import { FAILED_VALUE } from "@/lib/auth/oauth";
import { SESSION_ENDED_PARAM, isSessionEnded } from "@/lib/auth/session-ended";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ACCOUNT_DELETED_PARAM, isAccountDeleted } from "@/lib/auth/account-deleted";
import { DELETE_ACCOUNT_COPY } from "@/lib/delete-account";

export const metadata = { title: "Sign in — Grasp" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next, oauth, [SESSION_ENDED_PARAM]: session, [ACCOUNT_DELETED_PARAM]: deleted } = await searchParams;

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

  // Sent here because a session that existed no longer verifies (the proxy says so): say why, then the button goes to the form.
  if (isSessionEnded(session)) {
    return <SessionEnded next={typeof next === "string" ? next : undefined} />;
  }

  const form = (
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

  // Someone who has just deleted everything is told it happened, not dropped silently on a login form: the existing Notice, one line, above the form.
  if (isAccountDeleted(deleted)) {
    return (
      <div className="flex w-full flex-col gap-6" data-account-deleted>
        <Notice title={DELETE_ACCOUNT_COPY.deleted} />
        {form}
      </div>
    );
  }
  return form;
}

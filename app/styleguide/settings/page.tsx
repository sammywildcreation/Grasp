import { AppShell } from "@/components/AppShell";
import { GeneralSettings } from "@/components/GeneralSettings";
import { PrivacySettings } from "@/components/PrivacySettings";
import { ProfileSettings } from "@/components/ProfileSettings";
import { SettingsChromeView } from "@/components/SettingsChrome";
import { SettingsList } from "@/components/SettingsList";

export const metadata = { title: "Settings — style guide" };

/** A stand-in picture for the sidebar and the Profile section: a drawn gradient, so no image file is needed and nothing is fetched. */
const PICTURE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='512' height='512'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#6ea8fe'/><stop offset='1' stop-color='#c77dff'/></linearGradient></defs><rect width='512' height='512' fill='url(#g)'/><circle cx='256' cy='210' r='90' fill='#fff' fill-opacity='.85'/><rect x='96' y='330' width='320' height='200' rx='160' fill='#fff' fill-opacity='.85'/></svg>",
  );

type Path = "/settings" | "/settings/general" | "/settings/profile" | "/settings/privacy";

/**
 * The real Settings frame inside the real app shell, with made-up data and no session, so the page can be seen and measured where the
 * app needs a sign-in. `?at=/settings` (the list on a phone, General on a desktop), `?at=/settings/general` or `?at=/settings/profile`;
 * `&name=` sets the signed-in name (to see a very long one in the sidebar, the account menu and the form) and `&avatar=1` gives them a picture.
 * Profile is a fixture: nothing is sent. Closed on a deployed site with the rest of /styleguide.
 */
export default async function SettingsGuide({ searchParams }: { searchParams: Promise<{ at?: string; name?: string; avatar?: string; open?: string; google?: string; state?: string; del?: string }> }) {
  const { at, name, avatar, open, google, state, del } = await searchParams;
  const path: Path = at === "/settings/general" || at === "/settings/profile" || at === "/settings/privacy" ? at : "/settings";
  const fullName = name ?? "Samuel Balogun";
  const avatarUrl = avatar === "1" ? PICTURE : avatar === "broken" ? "/this-picture-does-not-exist.jpg" : null;
  async function signOut() {
    "use server";
  }
  return (
    <AppShell
      user={{ name: fullName, email: "sam@gmail.com", avatarUrl }}
      recent={[{ id: "x", title: "Measuring Social Impact: A Practical Guide" }]}
      onSignOut={signOut}
    >
      <SettingsChromeView pathname={path}>
        {path === "/settings/privacy" ? (
          <PrivacySettings
            fixture
            hasPassword={state === "unknown" ? null : google !== "1"}
            preview={{
              open: open === "1" || (Boolean(state) && state !== "saved"),
              // `state=filled`: a valid new password typed; `state=wrong`: the wrong current password refused; `state=partial`: some rules met.
              current: state === "wrong" ? "wrong" : state === "filled" ? "Current1" : "",
              next: state === "filled" || state === "wrong" ? "Newpass123" : state === "partial" ? "Newpass" : "",
              confirm: state === "filled" || state === "wrong" ? "Newpass123" : "",
              failure: state === "wrong" ? "That isn't your current password." : null,
              saved: state === "saved",
              // `del=1`: the Delete Account warning open. `del=storage|account|unreachable`: it open with that failure after a press. `del=ok`: a press succeeds (the preview shows the line, nothing is sent).
              deleteOpen: del === "1" || del === "storage" || del === "account" || del === "unreachable",
              deleteFailure:
                del === "storage" ? "We couldn't finish deleting your account. It's still here, though some of your files may already be gone. Try again."
                : del === "account" ? "Your files are gone, but we couldn't remove the account itself. Try again."
                : del === "unreachable" ? "We couldn't reach the server. Check your connection and try again."
                : null,
              deleteOutcome: del === "ok" ? { ok: true } : { ok: false, error: "storage_failed" },
            }}
          />
        ) : path === "/settings/profile" ? (
          <ProfileSettings fixture initial={{ fullName, avatarUrl, email: "sam@gmail.com" }} />
        ) : path === "/settings" ? (
          <>
            <div className="lg:hidden">
              <SettingsList />
            </div>
            <div className="max-lg:hidden">
              <GeneralSettings />
            </div>
          </>
        ) : (
          <GeneralSettings />
        )}
      </SettingsChromeView>
    </AppShell>
  );
}

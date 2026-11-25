import { AppShell } from "@/components/AppShell";
import { GeneralSettings } from "@/components/GeneralSettings";
import { SettingsChromeView } from "@/components/SettingsChrome";
import { SettingsList } from "@/components/SettingsList";

export const metadata = { title: "Settings — style guide" };

/**
 * The real Settings frame inside the real app shell, with made-up data and no session, so the page can be seen and measured where the
 * app needs a sign-in. `?at=/settings` (the list on a phone, General on a desktop) or `?at=/settings/general`. Closed on a deployed site
 * with the rest of /styleguide.
 */
export default async function SettingsGuide({ searchParams }: { searchParams: Promise<{ at?: string }> }) {
  const { at } = await searchParams;
  const path = at === "/settings/general" ? "/settings/general" : "/settings";
  async function signOut() {
    "use server";
  }
  return (
    <AppShell
      user={{ name: "Samuel Balogun", email: "sam@gmail.com" }}
      recent={[{ id: "x", title: "Measuring Social Impact: A Practical Guide" }]}
      onSignOut={signOut}
    >
      <SettingsChromeView pathname={path}>
        {path === "/settings" ? (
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

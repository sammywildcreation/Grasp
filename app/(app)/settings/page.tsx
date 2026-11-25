import { GeneralSettings } from "@/components/GeneralSettings";
import { SettingsList } from "@/components/SettingsList";

export const metadata = { title: "Settings — Grasp" };

/**
 * `/settings`. A phone has no tab row, so here it is the list of sections; a desktop has the tabs, so here it is simply the first section
 * (General Settings), and the tab row marks it. One URL, two shapes, decided by CSS, because a server render cannot know the screen.
 */
export default function SettingsPage() {
  return (
    <>
      <div className="lg:hidden">
        <SettingsList />
      </div>
      <div className="max-lg:hidden">
        <GeneralSettings />
      </div>
    </>
  );
}

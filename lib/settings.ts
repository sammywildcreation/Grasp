/**
 * The Settings sections (25 Nov 2026, Sam's rulings).
 *
 * THREE sections, not the five the frames draw: Profile Settings, General Settings, Privacy & Security. **Notifications Settings and
 * Subscription are ruled out of v1** (there is no notification system, no storage quota and no pricing, so those tabs would be toggles and a
 * meter that do nothing) and must not appear. A test fails if either word reaches the list.
 *
 * `built` is the one switch a slice flips. Slice one built General; slice two built Profile; slice three built Privacy & Security (Change Password; Delete Account is slice four); an unbuilt section is listed (the nav has its three items) but
 * is not a link and has no route, so there is no empty shell to look broken. Slices two and three set `built: true` and add the page.
 */
export type SettingsSection = {
  id: "profile" | "general" | "privacy";
  label: string;
  href: string;
  built: boolean;
};

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  { id: "profile", label: "Profile Settings", href: "/settings/profile", built: true },
  { id: "general", label: "General Settings", href: "/settings/general", built: true },
  { id: "privacy", label: "Privacy & Security", href: "/settings/privacy", built: true },
];

export const SETTINGS_ROOT = "/settings";

/** What the page says about itself, as drawn (the frames' header). */
export const SETTINGS_COPY = {
  title: "Settings Page",
  subtitle: "Manage your preferences and configure various options.",
  /** The phone's back control. The word is the page's own name for the list it returns to. */
  back: "Settings",
  /** On the phone list, beside a section with nothing behind it. An existing phrase (Home's tiles), true while the slice is unbuilt. */
  unbuilt: "Not available yet",
} as const;

/**
 * Which section a path is in. `/settings` itself is General on a desktop (it shows that section) and the list on a phone, so for the
 * nav's purposes it is General. Anything outside Settings is null.
 */
export function activeSectionId(pathname: string): SettingsSection["id"] | null {
  if (pathname === SETTINGS_ROOT) return "general";
  for (const s of SETTINGS_SECTIONS) {
    if (pathname === s.href || pathname.startsWith(`${s.href}/`)) return s.id;
  }
  return null;
}

/** True on the phone's list page, where there is no section open and so no back control. */
export function isSettingsIndex(pathname: string): boolean {
  return pathname === SETTINGS_ROOT;
}

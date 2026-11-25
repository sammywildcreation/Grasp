import { ThemeOptions } from "./ThemeOptions";

/**
 * General Settings (frame `Desktop - 149`). **Theme only, in this slice.** The frame also draws Regional Preferences (Language, Timezone,
 * Time Format, Date Format): they are NOT built and not drawn greyed out, by ruling (Sam, 25 Nov 2026): there is one language, and nothing
 * in Grasp shows a date ambiguous enough to need the others.
 *
 * No Discard and no Save Changes: the theme applies the moment a card is chosen, so a Save here would do nothing. They come back with
 * the first setting that needs them (Profile, next slice).
 *
 * The title is a heading inside the white card, as the frame has it; the section's own title and description sit in a bordered well above its cards.
 */
export const GENERAL_COPY = {
  title: "General Settings",
  themeTitle: "Theme Options",
  themeLine: "Pick theme to personalize experience.",
} as const;

export function GeneralSettings() {
  return (
    <section aria-labelledby="general-settings-title" className="flex flex-col gap-6 rounded-12 bg-bg-white-0 p-4 lg:p-6">
      <h2 id="general-settings-title" className="text-onest-medium-md text-text-strong-950">
        {GENERAL_COPY.title}
      </h2>

      <div className="flex flex-col gap-3.5 rounded-12 border border-stroke-soft-200 bg-bg-soft-200 p-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-onest-medium-xs text-text-strong-950">{GENERAL_COPY.themeTitle}</h3>
          <p className="text-caption text-text-sub-600">{GENERAL_COPY.themeLine}</p>
        </div>
        <hr className="border-stroke-soft-200" />
        <ThemeOptions />
      </div>
    </section>
  );
}

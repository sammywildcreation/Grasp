import Link from "next/link";
import { Icon } from "./Icon";
import { SETTINGS_COPY, SETTINGS_SECTIONS } from "@/lib/settings";

/**
 * The phone's Settings: the sections as a list, one row each, a chevron on the ones that open. No frame draws this (Sam approved a plain
 * treatment from existing patterns, as with the error pages): the Library's row shape, the `arrow-right-02` chevron the History rows use.
 *
 * A section with nothing behind it is a row that is not a link and says so in words ("Not available yet", the phrase Home's tiles
 * use), because a row that looks live and goes nowhere is the thing the dead-promises rule bans. It is the same `built` switch the tabs read.
 *
 * Hidden from a desktop by the page that places it: there the tabs do this job.
 */
export function SettingsList() {
  return (
    <ul className="flex flex-col overflow-hidden rounded-12 bg-bg-white-0" data-settings-list>
      {SETTINGS_SECTIONS.map((s, i) => {
        const divider = i > 0 ? "border-t border-stroke-soft-200" : "";
        return (
          <li key={s.id} className={divider}>
            {s.built ? (
              <Link
                href={s.href}
                className="flex min-h-14 items-center gap-3 px-4 py-3 text-ui-label text-text-strong-950 hover:bg-hover-weak"
              >
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                <Icon name="arrow-right-02" className="size-5 shrink-0 text-text-sub-600" />
              </Link>
            ) : (
              <div aria-disabled="true" className="flex min-h-14 cursor-not-allowed items-center gap-3 px-4 py-3 text-ui-label text-text-soft-400">
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                <span className="shrink-0 text-caption">{SETTINGS_COPY.unbuilt}</span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

import { Icon, type IconName } from "./Icon";

/**
 * One of the three ways in, measured off "Dashboard — library reworked":
 * a bg/weak-50 box at radius 30, 262x147, with a bg/white-0 icon tile at
 * radius 16.
 *
 * The title is Onest Medium 18/26, which is not a step on the type ramp — the
 * nearest is Card title at 19/26. Left as drawn and quarantined with the other
 * off-board values.
 *
 * Phase 1 has no upload, so these are not interactive yet.
 */
export function SourceBox({
  icon,
  title,
  formats,
}: {
  icon: IconName;
  title: string;
  formats: string;
}) {
  return (
    <div className="flex h-[147px] w-[262px] flex-col gap-2.5 rounded-18 bg-bg-weak-50 py-3 pl-5 pr-3">
      <span className="flex size-[50px] items-center justify-center rounded-14 bg-bg-white-0 text-orange-500">
        <Icon name={icon} className="size-6" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-[18px] leading-[26px] font-medium text-text-strong-950">
          {title}
        </p>
        <p className="text-ui-label font-normal text-text-sub-600">{formats}</p>
      </div>
    </div>
  );
}

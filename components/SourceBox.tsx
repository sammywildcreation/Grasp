import Link from "next/link";
import { Chip } from "./Chip";
import { Icon, type IconName } from "./Icon";

/**
 * One of the three ways in, measured off "Dashboard — library reworked":
 * a bg/weak-50 box at radius 30 — 18 on the ratified scale — 262x147, with a
 * bg/white-0 icon tile.
 *
 * The title is Onest Medium 18/26, which is not a step on the type ramp; the
 * nearest is Card title at 19/26. Left as drawn.
 *
 * Below 640px it is the compact tile from 5718:11951 — three in one row, each
 * taking a third of the width, 36px icon tile, title at 13/18 and formats at
 * 11/15. The mobile frame draws all three identically; ours keeps the dimmed
 * ink that says which two do not work yet, but drops the "Not available yet"
 * chip, which cannot sit in a 108px-wide tile without wrapping to three lines.
 * The dimming is the signal there; the chip was always the reinforcement.
 *
 * A box either goes somewhere or says it does not. Phase 1 built all three
 * inert, which left two of them looking identical to the one that works and
 * silently doing nothing when pressed — the worst of both. Only Documents has
 * a destination; the other two say so.
 */
export function SourceBox({
  icon,
  title,
  formats,
  href,
}: {
  icon: IconName;
  title: string;
  formats: string;
  /** Omit when nothing is built behind it yet. */
  href?: string;
}) {
  const unavailable = !href;

  const body = (
    <>
      <span
        className={`flex size-9 items-center justify-center rounded-10 bg-bg-white-0 sm:size-[50px] sm:rounded-14 ${
          unavailable ? "text-text-soft-400" : "text-orange-500"
        }`}
      >
        <Icon name={icon} className="size-6" />
      </span>
      <div className="flex flex-col gap-1">
        <p
          className={`text-small font-medium sm:text-[18px] sm:leading-[26px] ${
            unavailable ? "text-text-soft-400" : "text-text-strong-950"
          }`}
        >
          {title}
        </p>
        <p
          className={`text-micro-label font-normal sm:text-ui-label ${
            unavailable ? "text-text-soft-400" : "text-text-sub-600"
          }`}
        >
          {formats}
        </p>
      </div>
    </>
  );

  const shell =
    "flex min-w-0 flex-1 flex-col gap-2 rounded-14 bg-bg-weak-50 py-3 pl-3 pr-2.5 " +
    "sm:h-[147px] sm:w-[262px] sm:flex-none sm:gap-2.5 sm:rounded-18 sm:pl-5 sm:pr-3";

  if (unavailable) {
    return (
      <div aria-disabled="true" className={`${shell} cursor-not-allowed`}>
        {body}
        <div className="mt-auto hidden sm:block">
          {/* These words are mine, not the design's. */}
          <Chip>Not available yet</Chip>
        </div>
      </div>
    );
  }

  return (
    <Link
      href={href}
      className={`${shell} transition-colors hover:bg-hover-weak`}
    >
      {body}
    </Link>
  );
}

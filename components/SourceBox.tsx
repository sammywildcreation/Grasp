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
        className={`flex size-[50px] items-center justify-center rounded-14 bg-bg-white-0 ${
          unavailable ? "text-text-soft-400" : "text-orange-500"
        }`}
      >
        <Icon name={icon} className="size-6" />
      </span>
      <div className="flex flex-col gap-1">
        <p
          className={`text-[18px] leading-[26px] font-medium ${
            unavailable ? "text-text-soft-400" : "text-text-strong-950"
          }`}
        >
          {title}
        </p>
        <p
          className={`text-ui-label font-normal ${
            unavailable ? "text-text-soft-400" : "text-text-sub-600"
          }`}
        >
          {formats}
        </p>
      </div>
    </>
  );

  const shell =
    "flex h-[147px] w-[262px] flex-col gap-2.5 rounded-18 bg-bg-weak-50 py-3 pl-5 pr-3";

  if (unavailable) {
    return (
      <div aria-disabled="true" className={`${shell} cursor-not-allowed`}>
        {body}
        <div className="mt-auto">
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

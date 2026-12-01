import Link from "next/link";
import { SAMPLE_COPY, SAMPLE_HREF } from "@/lib/sample";

/**
 * "First run — sample nudge" (light `5639:7361`, dark `5644:14618`): the offer of the sample document on Home, under a hairline where the Library will be once there is one. The Notice pattern
 * (`bg/weak-50` with a 3px orange left border, which behaves in both themes) with the one action beside it. It is a link to the New source screen with `?sample=1`; nothing happens here.
 *
 * Where it departs from the frame: "Show me" is the DARK primary button (the frame draws it orange; New source is the one orange button, 14 Nov), and the copy sits above the button on a narrow screen.
 */
export function SampleNudge() {
  return (
    <div data-sample-nudge className="flex w-full max-w-128 flex-col gap-3 rounded-14 border-l-[3px] border-orange-500 bg-bg-weak-50 py-4 pl-5 pr-4 min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-4">
      <div className="min-w-0 flex-1">
        <p className="text-ui-label font-semibold text-text-strong-950">{SAMPLE_COPY.title}</p>
        <p className="mt-1 text-small text-text-sub-600">{SAMPLE_COPY.body}</p>
      </div>
      <Link
        href={SAMPLE_HREF}
        className="flex h-10 shrink-0 items-center justify-center rounded-12 bg-bg-strong-950 px-4 text-ui-label text-text-white-0 transition-colors hover:bg-hover-strong"
      >
        {SAMPLE_COPY.action}
      </Link>
    </div>
  );
}

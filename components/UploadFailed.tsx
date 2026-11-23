import { Button } from "./Button";
import { Icon } from "./Icon";
import {
  FAILURE_BUTTONS,
  failureActions,
  failureCopy,
  type Failure,
} from "@/lib/upload-failure";

/**
 * "Upload failed — retry" (light `5624:6828`, dark `5644:10987`), built 22 Nov 2026: the alert badge, the Cal Sans heading, ONE sentence and the
 * buttons, centred in the panel. Every upload failure that is not "too large" lands here, and which words it shows is a function of the CAUSE
 * (`lib/upload-failure.ts`); the raw browser or database error is never shown (Sam's standing rule).
 *
 * Presentational: it renders `failure` and calls what it is given, so it can be shown on the style guide and tested without a session.
 *
 * **Where it follows the frame and where it does not.** Layout, type and the badge are the frame's. The primary button is the dark primary every other
 * button is, not the frame's orange (New source is the one orange button, 14 Nov); the sentence is `text/sub-600`, not the frame's `soft-400`
 * (2.63:1); the badge's disc is `bg/weak-50` because the frame's `state/error/lighter` inverts to a solid block in dark. The frame's sentence says
 * "dropped at 62%": there is no progress to quote, so it does not, and the sentence never narrates the buttons (Sam).
 */
export function UploadFailed({
  failure,
  onRetry,
  onChoose,
  signInHref,
}: {
  failure: Failure;
  onRetry?: () => void;
  onChoose?: () => void;
  signInHref?: string;
}) {
  const copy = failureCopy(failure);
  const actions = failureActions(failure.cause);

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 px-4 py-16 text-center sm:py-24" data-upload-failed={failure.cause}>
      <div className="flex w-full max-w-120 flex-col items-center gap-4.5">
        <span className="flex size-13 items-center justify-center rounded-full bg-bg-weak-50">
          <Icon name="alert-01" className="size-6.5 text-state-error-base" />
        </span>
        <h1 role="alert" className="text-cal-md font-display text-text-strong-950 sm:text-cal-2xl">
          {copy.title}
        </h1>
        {copy.body ? <p className="text-body text-text-sub-600">{copy.body}</p> : null}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {actions.map((action) => {
          if (action === "sign_in") {
            return (
              <a
                key={action}
                href={signInHref ?? "/login"}
                className="inline-flex h-10.5 items-center justify-center rounded-12 bg-bg-strong-950 px-4 text-ui-label text-text-white-0 transition-colors hover:bg-hover-strong"
              >
                {FAILURE_BUTTONS.sign_in}
              </a>
            );
          }
          if (action === "retry") {
            return (
              <Button key={action} variant="primary" onClick={onRetry}>
                {FAILURE_BUTTONS.retry}
              </Button>
            );
          }
          return (
            <Button key={action} variant={actions.includes("retry") ? "secondary" : "primary"} onClick={onChoose}>
              {FAILURE_BUTTONS.choose}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

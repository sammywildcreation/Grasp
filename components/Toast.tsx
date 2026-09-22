import { Button } from "./Button";

/**
 * Toast, from "05 Components". Radius 14px — "Cards, toasts, inline notices".
 *
 * The ground is a dark surface with a status dot and one action. In the file
 * this ground is text/strong-950 — an ink token used as a surface, which would
 * invert to white in dark mode. It is on --surface-inverse here instead, which
 * is pending a real dark value.
 */
export function Toast({
  message,
  action,
}: {
  message: string;
  action?: string;
}) {
  return (
    <div className="inline-flex items-center gap-3 rounded-14 bg-surface-inverse py-3 pl-4 pr-3">
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full bg-state-success-base"
      />
      <p className="text-ui-label font-sans text-surface-inverse-text">
        {message}
      </p>
      {action ? (
        <Button variant="inverseRaised" className="ml-4">
          {action}
        </Button>
      ) : null}
    </div>
  );
}

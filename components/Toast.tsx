import { Button } from "./Button";

/**
 * Toast, from "05 Components". Radius 14px — "Cards, toasts, inline notices".
 *
 * The ground is surface-raised, the token for anything that floats — toast,
 * menu, dropdown, popover. In the file the toast ground is text/strong-950, an
 * ink token used as a surface, which would invert to white in dark. The raised
 * token sits lighter than whatever it floats over in dark and carries a
 * hairline border there, so it reads as an object rather than a patch of page.
 *
 * Both are PENDING Sam's values from Figma.
 */
export function Toast({
  message,
  action,
}: {
  message: string;
  action?: string;
}) {
  return (
    <div className="inline-flex items-center gap-3 rounded-14 bg-bg-strong-950 py-3 pl-4 pr-3">
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full bg-state-success-base"
      />
      <p className="text-ui-label font-sans text-text-white-0">
        {message}
      </p>
      {action ? (
        <Button variant="surface" className="ml-4">
          {action}
        </Button>
      ) : null}
    </div>
  );
}

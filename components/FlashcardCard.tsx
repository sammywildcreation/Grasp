import type { ReactNode } from "react";

/**
 * The card of the review screens (06, 07, 08, 08b): an orange strip with a line of
 * guidance, over a body on `bg/soft-200`. One shell for every face and for the waiting
 * moment, so they cannot drift apart.
 *
 * The frames draw the strip as the card frame's own orange behind a body with rounded
 * corners, so the orange shows in the corners above the body and nowhere below. The strip
 * is `fill/primary` and its words are `text/on-primary`, both tokens. **The frames' strip
 * fill is not bound to a variable: it is a raw #fa5d19 in BOTH themes, where the token is
 * #fa5d19 in light and #ff8447 in dark. The build follows the token and the dark strip is
 * therefore lighter than the dark frame draws it; flagged for the design to bind it.**
 */
export function FlashcardCard({
  strip,
  children,
  className = "",
  ...rest
}: {
  strip: string;
  children: ReactNode;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  return (
    <div className={`relative flex min-h-0 flex-col ${className}`} {...rest}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-14 rounded-t-14 bg-fill-primary" />
      <p className="relative py-2 text-center text-onest-regular-xs text-text-on-primary">{strip}</p>
      <div className="relative flex min-h-0 flex-1 flex-col rounded-14 bg-bg-soft-200">{children}</div>
    </div>
  );
}

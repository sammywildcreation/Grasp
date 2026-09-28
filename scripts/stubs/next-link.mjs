/**
 * Stands in for `next/link` when a test renders a component outside Next.
 *
 * The real Link expects Next's router context. What a component test checks is
 * that component's own markup, so an anchor is the honest substitute — and it
 * keeps the loader from having to boot a framework to assert on a button.
 */
import { createElement } from "react";

export default function Link({ href, children, ...rest }) {
  return createElement(
    "a",
    { href: typeof href === "string" ? href : "#", ...rest },
    children,
  );
}

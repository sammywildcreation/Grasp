import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

/**
 * Empty state, copy taken verbatim from "Library — empty".
 *
 * An icon tile, a title, two lines of body, and one primary action.
 */
export function EmptyState({
  icon = "archive",
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-20 text-center">
      <span className="flex size-16 items-center justify-center rounded-14 bg-bg-weak-50 text-text-sub-600">
        <Icon name={icon} className="size-6" />
      </span>
      <h2 className="mt-6 text-section font-sans text-text-strong-950">
        {title}
      </h2>
      <p className="mt-3 max-w-100 text-body-large font-sans text-text-soft-400">
        {body}
      </p>
      {action ? <div className="mt-10">{action}</div> : null}
    </div>
  );
}

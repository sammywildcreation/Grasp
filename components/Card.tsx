import type { ReactNode } from "react";

/**
 * Card, from "04 Radius" — 14px is "Cards, toasts, inline notices", 18px is
 * "Dialogs, panels, big cards". Ground is bg/white-0 with a stroke/soft-200
 * border, measured off the Light Theme frames.
 */
export function Card({
  size = "card",
  className = "",
  children,
}: {
  size?: "card" | "panel";
  className?: string;
  children: ReactNode;
}) {
  const radius = size === "panel" ? "rounded-18" : "rounded-14";
  return (
    <div
      className={`border border-stroke-soft-200 bg-bg-white-0 ${radius} ${className}`}
    >
      {children}
    </div>
  );
}

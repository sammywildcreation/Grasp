import type { ReactNode } from "react";

/**
 * Chips and tags, from "05 Components". Radius 6px — "Chips, tags".
 *
 * Two tones are drawn: neutral (Quiz, Flashcards) on bg/weak-50, and brand
 * (ADD, Beta) on orange/50 with orange/500 text.
 *
 * Note on dark: orange/50 does not invert — it stays a light tint — so the
 * brand chip keeps orange/500 as its text colour rather than text/strong-950,
 * which is what would go white-on-near-white.
 */
export type ChipTone = "neutral" | "brand";

const tones: Record<ChipTone, string> = {
  neutral: "bg-bg-weak-50 text-text-sub-600",
  brand: "bg-orange-50 text-orange-500",
};

export function Chip({
  tone = "neutral",
  children,
}: {
  tone?: ChipTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-6 px-2 py-1 text-caption font-sans ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

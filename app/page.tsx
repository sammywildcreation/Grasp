import Link from "next/link";
import { Logo } from "@/components/Logo";

/**
 * A stub. Phase 0 is the design system only — no screens — so this exists to
 * replace the create-next-app starter (which carried hardcoded hexes) and to
 * give the style guide a way in.
 */
export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg-soft-200 px-6 text-center">
      <Logo className="size-16" />
      <h1 className="text-display font-display text-text-strong-950">Grasp</h1>
      <p className="max-w-100 text-body-large text-text-sub-600">
        Phase 0 — the design system. No screens yet.
      </p>
      <Link
        href="/styleguide"
        className="inline-flex items-center justify-center rounded-12 bg-fill-primary px-4 py-2.5 text-ui-label font-sans text-text-on-primary transition-colors hover:bg-hover-primary"
      >
        Open the style guide
      </Link>
    </main>
  );
}

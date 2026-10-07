import { ActivityPills, type Activity } from "./ActivityPills";
import { StartBlob } from "./GetStarted";
import { WELCOME_ART } from "@/lib/start-art";

/**
 * Level 1: what a source opens on, from "01 · Source ready — pick a tool" (5986:7255).
 * A blob, "Good to see you. What should we work on?", one line and the three chips.
 * Pressing a chip opens that tool's home, never a finished result.
 *
 * **There is no ask box here.** The frame draws none, and the box stays out until
 * something can answer it: a send button wired to nothing is a button that lies. The
 * line under the headline is the frame's own and still says "Ask about this source",
 * which is not yet true; that copy is Sam's to settle, not rewritten here.
 */
export const WELCOME_COPY = {
  line1: "Good to see you.",
  line2: "What should we work on?",
  subtitle: "Ask about this source, or pick a tool to generate from it.",
} as const;

export function WelcomePanel({
  made = [],
  onSelect,
}: {
  made?: Activity[];
  onSelect?: (activity: Activity) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
      <StartBlob art={WELCOME_ART} />
      <div className="flex w-full flex-col items-center gap-2">
        <h3 className="text-cal-2xl text-text-strong-950">
          {WELCOME_COPY.line1}
          <br />
          {WELCOME_COPY.line2}
        </h3>
        <p className="text-body text-text-sub-600">{WELCOME_COPY.subtitle}</p>
      </div>
      <ActivityPills
        selected={null}
        made={made}
        onSelect={onSelect}
        className="flex-wrap justify-center px-0 py-0"
      />
    </div>
  );
}

import Image from "next/image";
import { Button } from "./Button";

/**
 * A tool's start screen: a blob, a headline, one sentence and one button, with the
 * tool's history card pinned to the bottom when a previous one exists. From
 * "Master Memory with Smart Flashcards" (380:17388, and 380:17895 with the card).
 *
 * Shared, so the quiz's "Generate Quiz AI" start screen (380:13604) is this same
 * component when it is built. **Get Started opens the form and starts nothing**, so
 * there is nothing here to confirm: the warning that generating replaces what exists
 * is the form's own notice, above Generate.
 *
 * The button is `primary` (orange/500 with dark ink), not the frame's dark fill:
 * it is the screen's primary action. The subtitle is `text/sub-600`, not the soft
 * grey drawn, for contrast.
 *
 * `art` is the blob with its tile. **PLACEHOLDER until Sam's exports arrive** (light
 * and dark): the caller passes the paths, so the swap is one constant.
 */
export type StartArt = { light: string; dark: string };

export function GetStarted({
  art,
  heading,
  subtitle,
  cta,
  onStart,
  history,
}: {
  art: StartArt;
  heading: string;
  subtitle: string;
  cta: string;
  onStart?: () => void;
  /** The tool's history card, or null when there is nothing earlier to open. */
  history?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
        <Image
          src={art.light}
          alt=""
          width={149}
          height={149}
          priority
          className="size-37 shrink-0 dark:hidden"
        />
        <Image
          src={art.dark}
          alt=""
          width={149}
          height={149}
          priority
          className="hidden size-37 shrink-0 dark:block"
        />
        <div className="flex w-full flex-col items-center gap-2">
          <h3 className="max-w-92.75 text-cal-2xl text-text-strong-950">{heading}</h3>
          <p className="max-w-104 text-body text-text-sub-600">{subtitle}</p>
        </div>
        <Button onClick={onStart}>{cta}</Button>
      </div>
      {history ? <div className="shrink-0 pt-4">{history}</div> : null}
    </div>
  );
}

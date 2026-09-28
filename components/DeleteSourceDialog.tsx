"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { deletableKinds, deletionSentence, deletionTitle } from "@/lib/source-delete";
import type { LibrarySource } from "@/lib/library";

/**
 * "Dialog — delete source" (5636:7376). The only destructive thing in Grasp.
 *
 * It is a **native `<dialog>` opened with `showModal()`**, not a div with a
 * fixed scrim. That buys the focus trap, Escape, the inert background and the
 * top layer from the platform — all the things a hand-rolled modal gets subtly
 * wrong, and this is the screen where "subtly wrong" means someone loses a
 * document. No dependency, and the frame's chrome is all still ours.
 *
 * **Focus opens on "Keep it".** The dialog exists because the action cannot be
 * undone, so the key that is already under the reader's finger — Enter — must
 * land on the safe half of the choice.
 *
 * **The body sentence is composed, not quoted.** The frame writes out all
 * three activities; most sources have one or none, and naming a quiz that was
 * never made is the same class of false claim as telling a reader page 15 was
 * empty. See lib/source-delete.ts — the sentence shape is the frame's and only
 * the list moves.
 *
 * **The alert badge's disc is tokens, not the exported fill.** Figma draws it
 * on `state/error/lighter`, which inverts to full strength in dark and puts the
 * mark at 1.14:1 against its own background. `bg/weak-50` under a
 * `state/error/base` mark is the rule this project already follows for Notice
 * and for the error state on Input, and measures 3.35:1 light / 4.58:1 dark.
 */
export function DeleteSourceDialog({
  source,
  onCancel,
  onConfirm,
}: {
  /** The source awaiting confirmation, or null when the dialog is closed. */
  source: LibrarySource | null;
  onCancel: () => void;
  onConfirm: (source: LibrarySource) => Promise<{ ok: boolean; error?: string }>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  // Keeps the last source on screen while the dialog closes. Clearing it on
  // the same render that closes would paint one frame of an empty white card,
  // because close() happens in the effect afterwards.
  const [subject, setSubject] = useState<LibrarySource | null>(source);
  const [error, setError] = useState<string | null>(null);

  // The documented way to adjust state when a prop changes: set it during the
  // same render, which React re-runs before committing anything to the DOM.
  if (source && source !== subject) setSubject(source);

  // showModal() is imperative and has no declarative equivalent, so this is
  // one of the few places an effect legitimately drives the DOM.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (source && !el.open) {
      setError(null);
      setBusy(false);
      el.showModal();
    } else if (!source && el.open) {
      el.close();
    }
  }, [source]);

  const kinds = deletableKinds(subject?.activities, subject?.has_transcript);

  async function confirm() {
    if (!source) return;
    setBusy(true);
    setError(null);
    const result = await onConfirm(source);
    if (!result.ok) {
      // Staying open is the point: a failed delete that closes the dialog
      // looks exactly like a successful one.
      setBusy(false);
      setError(result.error ?? "That did not go through. Try again.");
    }
  }

  return (
    <dialog
      ref={ref}
      // alertdialog, not the implicit dialog role: this interrupts to ask
      // about something that cannot be undone.
      role="alertdialog"
      aria-labelledby="delete-source-title"
      aria-describedby="delete-source-body"
      // `cancel` covers Escape; `close` covers everything else that closes it.
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={onCancel}
      // Light dismiss: the backdrop is part of the dialog's own box, so a click
      // that lands on the element itself rather than on the card is a click
      // outside. Cancelling is the safe direction, so it is allowed.
      onClick={(e) => {
        if (e.target === ref.current && !busy) ref.current?.close();
      }}
      className="m-auto w-[min(500px,calc(100vw-32px))] rounded-18 bg-bg-white-0 p-0 text-left shadow-[0_24px_60px_-12px_rgba(0,0,0,0.3)] backdrop:bg-bg-overlay"
    >
      <div className="flex flex-col gap-4 px-6.5 pt-6.5 pb-5.5">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-bg-weak-50">
          <Icon name="alert-01" className="size-6 text-state-error-base" />
        </div>

        <h2
          id="delete-source-title"
          className="text-onest-semibold-lg text-text-strong-950 [word-break:break-word]"
        >
          {subject ? deletionTitle(subject.title) : ""}
        </h2>

        <p id="delete-source-body" className="text-small text-text-sub-600">
          {deletionSentence(kinds)}
        </p>

        {error ? (
          <p role="alert" className="text-small text-state-error-text">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 pt-1.5">
          <Button
            variant="secondary"
            autoFocus
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            Keep it
          </Button>
          <Button variant="destructive" disabled={busy} onClick={confirm}>
            {busy ? "Deleting…" : "Delete everything"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

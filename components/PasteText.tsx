"use client";


import { Button } from "./Button";
import { PASTE_COPY, pasteState } from "@/lib/text-paste";

/**
 * The Document tab's "Paste text" body, from "Document upload — paste text" (5596:15519): a large box and "Add text", the same dark `primary` button as Browse files.
 *
 * Presentational, so the style guide can show it without a session. The pills above it and the upload it starts belong to `DocumentUpload`.
 *
 * DIVERGENCE FROM THE FRAME, recorded (13 Nov 2026, Sam's ruling): the frame draws the box white with a `stroke/sub-300` border. The 7 Oct ruling is
 * that fields sit on `bg/weak-50` with no border, and it is newer than the frame, so that is what is built; Sam will update the frame. The button is DARK
 * (the `primary` variant, 14 Nov 2026, Sam's ruling): the frame draws it orange, but the 7 Oct rule stands that New source is the one orange button and every
 * other button is black, which is what makes the orange mean something. It is disabled until the text can be added. (Frame to be corrected.)
 */
export function PasteText({
  value,
  onChange,
  onAdd,
}: {
  value: string;
  onChange?: (value: string) => void;
  onAdd?: () => void;
}) {
  const paste = pasteState(value);
  return (
    <div className="flex w-full max-w-162.5 flex-col items-center gap-4 sm:gap-7">
      <textarea
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        readOnly={!onChange}
        aria-label={PASTE_COPY.boxLabel}
        placeholder={PASTE_COPY.placeholder}
        className="h-72 w-full resize-none rounded-12 bg-bg-weak-50 p-4 text-body text-text-strong-950 placeholder:text-text-sub-600 sm:h-123.75 sm:px-6 sm:py-5"
      />
      {paste.line ? (
        <p
          role={paste.line.tone === "error" ? "alert" : undefined}
          className={`max-w-120 text-center text-small ${paste.line.tone === "error" ? "text-state-error-text" : "text-text-sub-600"}`}
        >
          {paste.line.text}
        </p>
      ) : null}
      <Button variant="primary" disabled={!paste.canAdd} onClick={onAdd} className="h-10.5 w-full px-3 py-2 sm:w-50">
        {PASTE_COPY.add}
      </Button>
    </div>
  );
}

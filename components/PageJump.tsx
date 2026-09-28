"use client";

import { useId, useRef, useState } from "react";
import { parsePageInput } from "@/lib/reader";
import { scrollToSourcePage } from "@/lib/source-view";

/**
 * Where you are, and how to be somewhere else. "12 of 40", and type over it.
 *
 * The frames name a page number in the reader toolbar but do not draw one, so
 * the treatment is a build-time decision like the Document/Text toggle beside
 * it. An input rather than a readout with a popover behind it: the readout has
 * to exist anyway, and a number you can type over is the whole control, with
 * no second surface to place, dismiss and keep out of the way of the page.
 *
 * **The input follows the scroll only while it is not focused.** Syncing a
 * field someone is typing in is how a jump box eats the number you are
 * entering — the reader types "1", the scroll reports page 7, and the box says
 * 7 before they can type "2".
 *
 * Escape reverts and blurs, so getting out costs nothing and there is no state
 * left half-typed.
 */
export function PageJump({
  currentPage,
  pageCount,
}: {
  /** Null before anything has been measured; the field is then empty. */
  currentPage: number | null;
  pageCount: number | null;
}) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // The style guide renders two readers side by side; a fixed id would be a
  // duplicate, which silently breaks the label association.
  const id = useId();

  const settled = currentPage === null ? "" : String(currentPage);
  // Derived, not synced. The field is a readout whenever it is not being
  // typed in, so a page chip, a search hit or the index moving the reader
  // shows up here for free — no effect mirroring a prop into state, and no
  // window where the two disagree.
  const shown = editing ? draft : settled;

  function commit() {
    const page = parsePageInput(draft, pageCount);
    setEditing(false);
    // Refused, or accepted: either way `editing` is false now, so the field
    // falls back to the readout and a typo cannot be left on screen.
    if (page === null) return;
    scrollToSourcePage(page);
    input.current?.blur();
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5 text-ui-label text-text-sub-600">
      <label className="sr-only" htmlFor={id}>
        Go to page
      </label>
      <input
        id={id}
        data-page-jump=""
        ref={input}
        // Not type="number": the spinners are noise at this size, and the
        // browser's own validation would fight parsePageInput over what
        // counts as a page. inputMode still brings up a numeric keypad.
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={shown}
        onFocus={() => {
          setDraft(settled);
          setEditing(true);
        }}
        onBlur={commit}
        onChange={(e) => {
          setEditing(true);
          setDraft(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setEditing(false);
            input.current?.blur();
          }
        }}
        className="h-8 w-11 rounded-10 border border-stroke-soft-200 bg-bg-white-0 px-1.5 text-center text-text-strong-950 outline-none transition-colors hover:bg-hover-weak"
      />
      {pageCount ? <span>of {pageCount}</span> : null}
    </div>
  );
}

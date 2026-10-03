"use client";

import { SelectionMenuView } from "./SelectionMenu";

/**
 * The selection menu on its own, for the gallery.
 *
 * A client wrapper because the menu takes callbacks, and a Server Component
 * cannot hand functions across the boundary. Inert: the real one acts on a live
 * selection, and a gallery must not be able to start speech.
 */
const noop = () => {};

export function SelectionMenuPreview({ canRead }: { canRead: boolean }) {
  return (
    <div className="inline-block">
      <SelectionMenuView
        canRead={canRead}
        speechSupported
        onReadFromHere={noop}
        onReadSelection={noop}
        onCopy={noop}
        // Static in the gallery: the real one is fixed over a selection.
        style={{ position: "static" }}
      />
    </div>
  );
}

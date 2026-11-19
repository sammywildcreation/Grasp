"use client";

import { Button } from "./Button";
import { Notice } from "./Notice";
import { CONNECTION_LOST_COPY } from "@/lib/connection";

/**
 * Shown IN PLACE OF a working message when the screen can no longer read the row its job is writing to (see
 * `useWatchedRow`'s `onError`). Nothing here is new: the existing `Notice`, the existing secondary `Button`, and a sentence the
 * reset flow already uses (`lib/connection.ts`).
 *
 * "Try again" looks at the row now. The watcher keeps polling underneath, so when the connection comes back the screen
 * recovers on its own and this goes away without being pressed.
 */
/** `onRetry` is optional only so the style guide (a server component) can show it; every screen passes one. */
export function ConnectionLost({ onRetry }: { onRetry?: () => void }) {
  return (
    <Notice title={CONNECTION_LOST_COPY.title}>
      <div className="pt-2">
        <Button variant="secondary" onClick={onRetry}>
          {CONNECTION_LOST_COPY.retry}
        </Button>
      </div>
    </Notice>
  );
}

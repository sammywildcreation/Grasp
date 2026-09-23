"use client";

import { useEffect } from "react";

/**
 * Development-only. Reports when a subtree mounts and unmounts.
 *
 * The document pane is a Server Component with no client state to log, so if
 * it flickers the cause must be the subtree being torn down and rebuilt. A
 * MOUNT with no preceding UNMOUNT is a first render; an UNMOUNT followed by a
 * MOUNT is the flicker, and says the pane is being remounted rather than
 * re-rendered.
 *
 * Remove once the flicker is explained.
 */
export function RenderTrace({ label, detail }: { label: string; detail?: string }) {
  useEffect(() => {
    console.log(`[trace] ${label} MOUNT`, detail, new Date().toISOString());
    return () => console.log(`[trace] ${label} UNMOUNT`, new Date().toISOString());
  }, [label, detail]);

  return null;
}

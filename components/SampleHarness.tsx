"use client";

import { useEffect } from "react";
import { SampleNudge } from "./SampleNudge";
import { fetchSampleFile } from "@/lib/sample";

/** The style guide's page for the sample offer (1 Dec 2026): the offer as Home shows it, and a hook (`window.__sample`) so a browser check can run the REAL `fetchSampleFile` against the real static file. Closed on a deployed site with the rest of /styleguide. */
export function SampleHarness() {
  useEffect(() => {
    (window as unknown as { __sample: unknown }).__sample = {
      fetch: async () => {
        try {
          const f = await fetchSampleFile();
          return { ok: true, name: f.name, type: f.type, size: f.size, head: new TextDecoder().decode(new Uint8Array(await f.slice(0, 5).arrayBuffer())) };
        } catch (e) {
          return { ok: false, error: (e as Error).message };
        }
      },
    };
  }, []);
  return (
    <main className="flex min-h-screen flex-col items-center gap-10 bg-bg-white-0 px-4 py-10 sm:px-8" data-sample-guide>
      <div className="flex w-full max-w-[1080px] flex-col items-center border-t border-stroke-soft-200 pt-10">
        <SampleNudge />
      </div>
    </main>
  );
}

"use client";

import { useEffect } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { ProcessingState } from "./ProcessingState";
import { uploadWithProgress } from "@/lib/upload-progress";

/**
 * The style guide's page for upload progress (1 Dec 2026): the three states of the bar as the upload screen shows them, and a hook for the browser
 * check (`window.__upload`) that runs storage-js's own `uploadToSignedUrl` and `uploadWithProgress` against the same local server so the REAL request each
 * one sends, and the error each one returns, can be compared. Nothing here is reachable on a deployed site (the whole style guide is closed there).
 */
export function UploadProgressHarness() {
  useEffect(() => {
    (window as unknown as { __upload: unknown }).__upload = {
      /** Both uploaders against `mock`, the same path, token, blob and options. */
      both: async (mock: string, path: string, token: string, size: number, type: string) => {
        const blob = new Blob([new Uint8Array(size).fill(7)], { type });
        const client = createBrowserClient(mock, "anon-key");
        const theirs = await client.storage.from("sources").uploadToSignedUrl(path, token, blob, { upsert: true, contentType: type });
        const progress: number[] = [];
        const stamps: number[] = [];
        const mine = await uploadWithProgress(path, token, blob, {
          upsert: true,
          contentType: type,
          onProgress: (p) => (progress.push(p), stamps.push(performance.now())),
          config: { storageUrl: `${mock}/storage/v1`, apikey: "anon-key", bearer: async () => "anon-key" },
        });
        const shape = (e: unknown) => {
          const x = e as { name?: string; status?: number; statusCode?: string; message?: string } | null;
          return x ? { name: x.name, status: x.status ?? null, statusCode: x.statusCode ?? null, message: x.message } : null;
        };
        return { theirs: { data: theirs.data ?? null, error: shape(theirs.error) }, mine: { error: shape(mine.error) }, progress, stamps, end: performance.now() };
      },
    };
  }, []);

  return (
    <main className="flex flex-col gap-10 bg-bg-white-0 p-4 sm:p-8" data-upload-guide>
      <section data-state="squeezing" className="rounded-18 border border-stroke-soft-200">
        <ProcessingState title="Getting your file ready" status="Squeezing it down so it uploads quickly." value={42} />
      </section>
      <section data-state="uploading" className="rounded-18 border border-stroke-soft-200">
        <ProcessingState title="Uploading" value={63} showPercent />
      </section>
      <section data-state="uploading-start" className="rounded-18 border border-stroke-soft-200">
        <ProcessingState title="Uploading" value={0} showPercent />
      </section>
      <section data-state="processing" className="rounded-18 border border-stroke-soft-200">
        <ProcessingState title="Listening to your audio" status="Grasp is writing down every word. A long audio takes a few minutes." />
      </section>
      <section data-state="processing-document" className="rounded-18 border border-stroke-soft-200">
        <ProcessingState title="Reading your document" status="Grasp is going through it page by page." />
      </section>
    </main>
  );
}

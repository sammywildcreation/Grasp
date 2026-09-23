"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { ProcessingState } from "./ProcessingState";
import { createClient } from "@/lib/supabase/client";
import { useWatchedRow } from "@/lib/use-watched-row";
import { createUpload, startExtraction } from "@/app/(app)/actions";
import { MAX_UPLOAD_BYTES } from "@/lib/upload";

type Status = "idle" | "uploading" | "processing" | "ready" | "failed";

/**
 * Document upload, from "Document upload — file" (5590:13604).
 *
 * The file goes straight to Storage with a signed token. It never passes
 * through a route handler: serverless bodies cap around 4.5MB and the screen
 * offers 50MB.
 *
 * Once uploaded, extraction is a background job and this stops driving the
 * flow — status comes back over Realtime, which is also what makes the
 * chapter-by-chapter reveal possible later instead of a spinner.
 */
export function DocumentUpload() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  // Subscribe before the job starts, catch up after joining, and poll
  // underneath. See lib/use-watched-row — the previous version triggered
  // extraction before the channel existed, so a fast job finished before
  // anyone was listening and the screen waited forever for an event that had
  // already been emitted.
  useWatchedRow<{ status: Status; error_message: string | null }>({
    table: "sources",
    select: "status, error_message",
    filter: `id=eq.${sourceId ?? ""}`,
    enabled: Boolean(sourceId),
    isTerminal: (row) => row.status === "ready" || row.status === "failed",
    onRow: (row) => {
      setStatus(row.status);
      if (row.status === "failed") {
        setError(row.error_message ?? "Processing failed.");
      }
      if (row.status === "ready" && sourceId) {
        router.push(`/sources/${sourceId}`);
      }
    },
    start: async () => {
      if (!sourceId) return;
      const started = await startExtraction(sourceId);
      if (!started.ok) {
        setStatus("failed");
        setError(started.error ?? "Could not start processing.");
      }
    },
  });

  const handleFile = useCallback(async (file: File) => {
    setError(null);

    if (file.size > MAX_UPLOAD_BYTES) {
      setError("That file is over 50MB.");
      return;
    }

    setStatus("uploading");

    // Every step here can throw, not just return an error. A server action
    // whose module fails to load rejects rather than resolving, and without
    // this catch the spinner ran forever on a failure that took five seconds
    // — which is how a broken import looked like a hang.
    try {
      const ticket = await createUpload(file.name, file.size, file.type);
      if (!ticket.ok) {
        setStatus("failed");
        setError(ticket.error);
        return;
      }

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("sources")
        .uploadToSignedUrl(ticket.path, ticket.token, file);

      if (uploadError) {
        setStatus("failed");
        setError(uploadError.message);
        return;
      }

      // Extraction is started by the watcher once its channel is live, not
      // here. Starting it now would race the subscription.
      setStatus("processing");
      setSourceId(ticket.sourceId);
    } catch (e) {
      setStatus("failed");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  if (status === "uploading" || status === "processing") {
    return (
      <ProcessingState
        title="Processing"
        status={status === "uploading" ? "Uploading..." : "Reading the pages..."}
      />
    );
  }

  if (status === "failed") {
    return (
      <div className="mx-auto flex max-w-120 flex-col items-start gap-4 py-24">
        {/* The message comes from whatever failed — the action, the upload or
            the extraction job — rather than being flattened into one line. */}
        <Notice title="That upload did not work">
          {error ?? "Something went wrong."}
        </Notice>
        <Button
          variant="secondary"
          onClick={() => {
            setStatus("idle");
            setError(null);
            setSourceId(null);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6 py-24">
      <div className="flex items-center gap-1 rounded-12 bg-bg-weak-50 p-1">
        <span className="rounded-10 bg-bg-white-0 px-4 py-2 text-ui-label text-text-strong-950">
          Upload file
        </span>
        {/* Paste text is a separate screen (5596:15519) and is not built yet. */}
        <span className="px-4 py-2 text-ui-label text-text-soft-400">
          Paste text
        </span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        className={`flex flex-col items-center gap-3 rounded-18 px-16 py-10 ${
          dragging ? "bg-bg-weak-50" : ""
        }`}
      >
        <h1 className="text-section font-display text-text-strong-950">
          Drag and drop your document
        </h1>
        <p className="text-body-large text-text-soft-400">
          PDF, up to 50MB.
        </p>

        <input
          ref={fileInput}
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
        <Button
          variant="primary"
          className="mt-4"
          onClick={() => fileInput.current?.click()}
        >
          Browse files
        </Button>

        {error ? (
          <p role="alert" className="mt-4 max-w-100 text-center text-small text-state-error-text">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

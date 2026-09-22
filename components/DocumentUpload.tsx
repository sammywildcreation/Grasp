"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { ProcessingState } from "./ProcessingState";
import { createClient } from "@/lib/supabase/client";
import {
  createUpload,
  startExtraction,
  MAX_UPLOAD_BYTES,
} from "@/app/(app)/actions";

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

  // Watch the row rather than poll it.
  useEffect(() => {
    if (!sourceId) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`source:${sourceId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "sources",
          filter: `id=eq.${sourceId}`,
        },
        ({ new: row }) => {
          const next = row as {
            status: Status;
            error_message: string | null;
          };
          setStatus(next.status);
          if (next.status === "failed") {
            setError(next.error_message ?? "Processing failed.");
          }
          // Extraction finished: the source page is where the pages and the
          // summary live, so stop watching and go there.
          if (next.status === "ready") router.push(`/sources/${sourceId}`);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [sourceId, router]);

  const handleFile = useCallback(async (file: File) => {
    setError(null);

    if (file.size > MAX_UPLOAD_BYTES) {
      setError("That file is over 50MB.");
      return;
    }

    setStatus("uploading");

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

    setSourceId(ticket.sourceId);
    setStatus("processing");

    const started = await startExtraction(ticket.sourceId);
    if (!started.ok) {
      setStatus("failed");
      setError(started.error ?? "Could not start processing.");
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

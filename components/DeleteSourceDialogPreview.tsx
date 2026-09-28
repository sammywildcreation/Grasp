"use client";

import { useState } from "react";
import { Button } from "./Button";
import { DeleteSourceDialog } from "./DeleteSourceDialog";
import type { LibrarySource } from "@/lib/library";

/**
 * The delete confirm, on the style guide, wired to nothing.
 *
 * Four buttons because the body sentence is the part worth reading and it is
 * different in all four cases. `onConfirm` resolves to a failure so the
 * gallery can show the error line without a database — and so that nothing
 * here can ever delete anything.
 */
const CASES: { label: string; source: LibrarySource }[] = [
  {
    label: "All three",
    source: {
      id: "a",
      kind: "document",
      title: "Measuring Social Impact: A Practical Guide",
      size_bytes: 2_400_000,
      created_at: new Date().toISOString(),
      activities: [{ kind: "quiz" }, { kind: "flashcards" }, { kind: "summary" }],
    },
  },
  {
    label: "Summary only",
    source: {
      id: "b",
      kind: "document",
      title: "Grant report template",
      size_bytes: 180_000,
      created_at: new Date().toISOString(),
      activities: [{ kind: "summary" }],
    },
  },
  {
    label: "Transcript and flashcards",
    source: {
      id: "c",
      kind: "recording",
      title: "Guest lecture — impact evaluation",
      size_bytes: 18_000_000,
      created_at: new Date().toISOString(),
      has_transcript: true,
      activities: [{ kind: "flashcards" }],
    },
  },
  {
    label: "Nothing made yet",
    source: {
      id: "d",
      kind: "document",
      title: "Theory of change — draft 4",
      size_bytes: 96_000,
      created_at: new Date().toISOString(),
      activities: [],
    },
  },
];

export function DeleteSourceDialogPreview() {
  const [pending, setPending] = useState<LibrarySource | null>(null);

  return (
    <div className="flex flex-wrap gap-2">
      {CASES.map(({ label, source }) => (
        <Button key={label} variant="ghost" onClick={() => setPending(source)}>
          {label}
        </Button>
      ))}

      <DeleteSourceDialog
        source={pending}
        onCancel={() => setPending(null)}
        onConfirm={async () => ({
          ok: false,
          error: "Nothing is wired up here — this is the style guide.",
        })}
      />
    </div>
  );
}

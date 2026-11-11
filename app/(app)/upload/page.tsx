import { DocumentUpload } from "@/components/DocumentUpload";

export const metadata = { title: "Add a source — Grasp" };

/**
 * New source: Document / Audio & video / Record. Home's three boxes arrive with `?tab=audio` or `?tab=record` so the
 * right tab is already active; anything else (or nothing) is the Document tab.
 */
export default async function UploadPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab = tab === "audio" || tab === "record" ? tab : "document";
  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
      <DocumentUpload initialTab={initialTab} />
    </div>
  );
}

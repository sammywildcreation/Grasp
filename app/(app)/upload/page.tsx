import { DocumentUpload } from "@/components/DocumentUpload";

export const metadata = { title: "Add a document — Grasp" };

/**
 * Documents only for now. The frame draws Document / Audio & video / Record
 * tabs across the top; the other two are later phases, so they are not built
 * rather than rendered as tabs that go nowhere.
 */
export default function UploadPage() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
      <DocumentUpload />
    </div>
  );
}

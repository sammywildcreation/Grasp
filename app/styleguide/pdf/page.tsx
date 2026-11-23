import { PdfDocument } from "@/components/PdfDocument";

/**
 * Style guide only (closed on a deployed site with the rest of `/styleguide`): the real Document view pointed at any address, so its load states can be
 * driven in a browser: `/styleguide/pdf?url=<address of a PDF>`. It exists because the gallery's source block never fetches a PDF, and the skeleton,
 * the half-loaded notice and the failed one can only be seen against a document that arrives slowly, stops part-way or never comes (23 Nov 2026).
 */
export default async function PdfProbe({ searchParams }: { searchParams: Promise<{ url?: string }> }) {
  const { url } = await searchParams;
  return (
    <div className="mx-auto max-w-3xl p-4">
      {url ? <PdfDocument url={url} /> : <p className="text-small text-text-sub-600">Add ?url= to point this at a PDF.</p>}
    </div>
  );
}

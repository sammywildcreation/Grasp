import { UploadShell } from "@/components/UploadShell";

export const metadata = { title: "Add a source — Grasp" };

/**
 * New source: Document / Audio & video / Record. Home's three boxes arrive with `?tab=audio` or `?tab=record` so the
 * right tab is already active; anything else (or nothing) is the Document tab.
 */
export default async function UploadPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab = tab === "audio" || tab === "record" || tab === "link" ? tab : "document";
  return <UploadShell initialTab={initialTab} />;
}

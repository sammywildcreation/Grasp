"use client";

import { useState } from "react";
import { DocumentUpload } from "./DocumentUpload";
import { UploadPanel } from "./UploadPanel";
import type { SourceTab } from "./UploadTabs";

/** The New source screen: the upload on the left, the disabled panel on the right. The tab lives in `DocumentUpload`; the panel's header follows it. */
export function UploadShell({ initialTab = "document", sample = false }: { initialTab?: SourceTab; sample?: boolean }) {
  const [tab, setTab] = useState<SourceTab>(initialTab);
  return (
    <>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
        <DocumentUpload initialTab={initialTab} onTabChange={setTab} sample={sample} />
      </div>
      <UploadPanel tab={tab} />
    </>
  );
}

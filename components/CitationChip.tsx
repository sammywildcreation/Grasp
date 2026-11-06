"use client";

import { PageChip } from "./PageChip";
import { TimeRangeChip } from "./TimeRangeChip";
import { chipFor, type SectionCite } from "@/lib/summary-cite";

/** The chip a section earns. A recording never gets a page chip, and a document never gets a time chip. */
export function CitationChip({ cite, recording }: { cite: SectionCite; recording: boolean }) {
  const chip = chipFor(cite, recording);
  if (!chip) return null;
  return chip.kind === "page" ? (
    <PageChip page={chip.page} />
  ) : (
    <TimeRangeChip startMs={chip.startMs} endMs={chip.endMs} />
  );
}

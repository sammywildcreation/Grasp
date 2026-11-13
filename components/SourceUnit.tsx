"use client";

import { createContext, useContext, type ReactNode } from "react";
import { wordsFor } from "@/lib/part-words";

/**
 * Whether the source being read is PASTED TEXT, whose places are parts and not pages (12 Nov 2026). Provided once by `SourceBody`, around the
 * reader and the panel, so a chip or a sentence deep inside the quiz or the flashcards can say "Part" without the flag being threaded through
 * every component between. Outside a source (the style guide, the Library) the default is false and nothing changes: a document says "page".
 */
const SourceUnitContext = createContext(false);

export function SourceUnitProvider({ parts, children }: { parts: boolean; children: ReactNode }) {
  return <SourceUnitContext.Provider value={parts}>{children}</SourceUnitContext.Provider>;
}

/** True for a pasted source. */
export function useIsTextSource(): boolean {
  return useContext(SourceUnitContext);
}

/** `(sentence) => sentence` for a document, and the same sentence with "part" where it said "page" for pasted text. */
export function useUnitWords(): (text: string) => string {
  return wordsFor(useContext(SourceUnitContext));
}

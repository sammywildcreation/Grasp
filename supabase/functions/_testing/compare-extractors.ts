/**
 * Old extractor against new, on real PDFs, one report per file (2 Dec 2026).
 *   cd supabase/functions && deno run --allow-all _testing/compare-extractors.ts <file.pdf> [...]
 * The invariants (a failure prints FAIL and the exit code is 1):
 *   1 same page count, 2 same non-empty pages, 3 the new words are the old words in the same order minus lines of only digits
 *   (and exactly as many as the log would say were dropped), 4 every chunk's page: every chunk belongs to its own page (hard); chunk count per page is shown as a warning only.
 * Not an invariant but shown, so a person can judge it: the headings found, the breaks added, what was dropped.
 */
import { extractText, getDocumentProxy } from "npm:unpdf@0.12.1";
import { chunkPages } from "../_shared/citations.ts";
import { describeLayout, layoutPages, type LayoutPage } from "../_shared/pdf-layout.ts";
import { plainTextOf } from "../_shared/extract-job.ts";

const BOLD = /bold|black|heavy|demi/i;
const words = (t: string) => t.split(/\s+/).filter(Boolean);
let failed = false;

for (const path of Deno.args) {
  const name = path.split("/").pop()!;
  const buf = new Uint8Array(await Deno.readFile(path));
  const pdf = await getDocumentProxy(buf);
  const t0 = performance.now();
  const { text } = await extractText(pdf, { mergePages: false });
  const oldMs = performance.now() - t0;
  const oldPages = (text as string[]).map((t) => (t ?? "").trim());

  const t1 = performance.now();
  const pages: LayoutPage[] = [];
  const rawNew: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const tc: any = await page.getTextContent();
    let bold = (_: string) => false;
    try {
      await page.getOperatorList();
      bold = (f: string) => { try { const o: any = page.commonObjs.get(f); return o?.bold === true || BOLD.test(o?.name ?? ""); } catch { return false; } };
    } catch { /* size only */ }
    rawNew.push(plainTextOf(tc.items.filter((i: any) => typeof i.str === "string")));
    pages.push({ view: page.view as any, items: tc.items.filter((i: any) => typeof i.str === "string").map((i: any) => ({ str: i.str, y: i.transform?.[5] ?? 0, height: i.height ?? 0, hasEOL: !!i.hasEOL, bold: i.fontName ? bold(i.fontName) : false })) });
  }
  const laid = layoutPages(pages);
  const newMs = performance.now() - t1;
  const newPages = laid.pages.map((p) => p.text.trim());
  const r = laid.report;

  const out: string[] = [];
  const check = (label: string, ok: boolean, detail = "") => { out.push(`  ${ok ? "ok  " : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`); if (!ok) failed = true; };

  out.push(`\n=== ${name} — ${pdf.numPages} pages ===`);
  check("1 page count", newPages.length === oldPages.length, `${oldPages.length} / ${newPages.length}`);
  // 5: the text the handover builds from the layout items is, byte for byte, what extractText wrote (so the separate extractText pass can go).
  const rawOld = text as string[];
  const mismatched = rawOld.map((t, i) => (t ?? "") === rawNew[i] ? 0 : i + 1).filter(Boolean);
  check("5 plain text from the items is exactly extractText's, every page, untrimmed", mismatched.length === 0 && rawOld.length === rawNew.length, mismatched.length ? `differs on pages ${mismatched.slice(0, 10).join(",")}` : `${rawNew.length} pages identical`);
  const nz = (ps: string[]) => ps.map((t, i) => (t ? i + 1 : 0)).filter(Boolean);
  const a = nz(oldPages), b = nz(newPages);

  // 3: words, page by page: new must be a subsequence of old; the leftovers must be digits and add up to the dropped count.
  let leftoverTotal = 0, wordsOk = true, bad = "";
  const leftPages: number[] = [];
  oldPages.forEach((o, i) => {
    const ow = words(o), nw = words(newPages[i] ?? "");
    let j = 0; const left: string[] = [];
    for (const w of ow) { if (j < nw.length && nw[j] === w) j++; else left.push(w); }
    if (j !== nw.length) { wordsOk = false; bad ||= `page ${i + 1}: the new text has words the old does not (or reordered)`; }
    if (left.some((w) => !/^\d+$/.test(w))) { wordsOk = false; bad ||= `page ${i + 1}: a non-digit word was removed (${left.find((w) => !/^\d+$/.test(w))})`; }
    if (left.length) { leftoverTotal += left.length; leftPages.push(i + 1); }
  });
  check("3 words identical minus dropped numbers", wordsOk && leftoverTotal === r.furnitureDropped, `${leftoverTotal} words removed, log says ${r.furnitureDropped} lines dropped${bad ? `; ${bad}` : ""}`);

  // 2: a page may become empty ONLY because it lost a furniture line (a printed page number alone on it): nothing to cite. Never the other way, never for another reason.
  const onlyOld = a.filter((x) => !b.includes(x)), onlyNew = b.filter((x) => !a.includes(x));
  const unexplained = onlyOld.filter((x) => !leftPages.includes(x));
  check("2 non-empty pages: none gained, none lost except a page that held only a dropped number", onlyNew.length === 0 && unexplained.length === 0, `old ${a.length}, new ${b.length}; emptied by a dropped number: ${onlyOld.length - unexplained.length}${unexplained.length ? `; LOST WITHOUT A DROPPED LINE: ${unexplained}` : ""}${onlyNew.length ? `; gained: ${onlyNew}` : ""}`);

  // 4: chunks. By construction a chunk's page is its row's page; shown per page, and the chunk text itself compared.
  const oc = chunkPages(oldPages.map((t, i) => ({ page: i + 1, text: t }))), nc = chunkPages(newPages.map((t, i) => ({ page: i + 1, text: t })));
  const count = (cs: typeof oc) => { const m = new Map<number, number>(); for (const c of cs) m.set(c.page, (m.get(c.page) ?? 0) + 1); return m; };
  const om = count(oc), nm = count(nc);
  const diffPages = [...new Set([...om.keys(), ...nm.keys()])].filter((p) => om.get(p) !== nm.get(p)).sort((x, y) => x - y);
  // 4a is a WARNING, not an invariant (Sam, 5 Dec 2026): paragraph breaks move chunk boundaries, which is the extractor working. 4b stays hard.
  out.push(`  ${diffPages.length === 0 ? "ok  " : "warn"} 4a chunk count per page (not an invariant) —`+ `${oc.length} old chunks, ${nc.length} new${diffPages.length ? `; differs on pages ${diffPages.join(",")} (${diffPages.map((p) => `${om.get(p) ?? 0}→${nm.get(p) ?? 0}`).join(" ")})` : ""}`);
  const pageWords = new Map(newPages.map((t, i) => [i + 1, words(t).join(" ")]));
  const stray = nc.filter((c) => !(pageWords.get(c.page) ?? "").includes(words(c.text).join(" "))).length;
  check("4b every new chunk's text is on its own page", stray === 0, `${stray} strays of ${nc.length}`);
  // The same chunk, same index: normalised text equal once the dropped digits are accounted for.
  let same = 0, differ = 0;
  for (let i = 0; i < Math.min(oc.length, nc.length); i++) {
    if (oc[i].page !== nc[i].page) { differ++; continue; }
    const ow = words(oc[i].text), nw = words(nc[i].text);
    (ow.join(" ") === nw.join(" ") || ow.filter((w) => !/^\d+$/.test(w)).join(" ") === nw.filter((w) => !/^\d+$/.test(w)).join(" ")) ? same++ : differ++;
  }
  out.push(`  info chunks at the same index with the same page and words (digits aside): ${same} of ${Math.min(oc.length, nc.length)}${differ ? `; ${differ} differ (a chunk boundary moved by a character or two, or a number was dropped from it)` : ""}`);

  out.push(`  layout: ${describeLayout(r)}; body height ${r.bodyHeight?.toFixed(1)}; pages that lost a line: ${leftPages.join(",") || "none"}`);
  out.push(`  time: old ${oldMs.toFixed(0)} ms, new ${newMs.toFixed(0)} ms (new includes weight lookup)`);
  // The headings' TEXT is printed only on request (SHOW_HEADINGS=1): the files compared are often confidential, and a report should describe what the extractor did, not what the document says.
  const shown = laid.pages.flatMap((p, i) => (p.headings ?? []).map((li) => ({ page: i + 1, text: p.text.split("\n")[li] })));
  if (Deno.env.get("SHOW_HEADINGS") === "1") out.push(`  headings (${shown.length}):${shown.length ? "\n    " + shown.slice(0, 40).map((h) => `p${h.page}: ${h.text.slice(0, 70)}`).join("\n    ") : " none"}`);
  else out.push(`  headings (${shown.length}), by words per heading: ${shown.length ? shown.slice(0, 40).map((h) => `p${h.page}:${h.text.split(/\s+/).length}w`).join(" ") : "none"}  (SHOW_HEADINGS=1 prints the text)`);
  console.log(out.join("\n"));
}
if (failed) Deno.exit(1);

/**
 * Real, tiny PDFs for the extract-document tests, built byte by byte so the REAL `unpdf` parser runs on them
 * (Sam's ruling, 27 Oct 2026: do not fake unpdf, because a PDF extractor's faults live in parsing).
 *
 * Plain ASCII, Helvetica, one text line per page, an empty content stream for a page with no text (which is what a
 * scanned image page looks like to a text-layer extractor), and an optional outline (the PDF's own bookmarks).
 * The cross-reference table is computed, not guessed, so the file is valid rather than merely tolerated.
 */

export type OutlineNode = {
  title: string;
  /** 1-based page the bookmark jumps to, or "none" for a destination that cannot be resolved. */
  page: number | "none";
  /** How the destination names the page: an object reference (the usual), a bare page index, or a named destination. */
  how?: "ref" | "index" | "named" | "notapage";
  items?: OutlineNode[];
};

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

/** A page drawn line by line, for the layout tests: where each line sits, how big it is, and whether it is bold. `y` is the baseline from the bottom of a 792-high page. */
export type DrawnLine = { text: string; size: number; y: number; bold?: boolean; x?: number };
export type DrawnPage = { lines: DrawnLine[] };

export function buildPdf(opts: { pages: (string | DrawnPage)[]; outline?: OutlineNode[] }): Uint8Array {
  const n = opts.pages.length;
  const bodies = new Map<number, string>();
  const pageObj = (i: number) => 4 + 2 * i;
  const contentObj = (i: number) => 5 + 2 * i;

  let catalogExtra = "";
  bodies.set(2, `<< /Type /Pages /Kids [${opts.pages.map((_, i) => `${pageObj(i)} 0 R`).join(" ")}] /Count ${n} >>`);
  bodies.set(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const boldId = 4 + 2 * n;
  bodies.set(boldId, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const streams = new Map<number, string>();
  opts.pages.forEach((entry, i) => {
    const drawn = typeof entry === "string" ? null : entry;
    const text = typeof entry === "string" ? entry : "";
    bodies.set(
      pageObj(i),
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentObj(i)} 0 R /Resources << /Font << /F1 3 0 R /F2 ${boldId} 0 R >> >> >>`,
    );
    // One text line per page, as before. A page whose text contains newlines (the sample document's stand-in, which needs more than the ~80 characters one line holds) is set as several lines.
    const lines = text.split("\n");
    if (drawn) {
      streams.set(contentObj(i), drawn.lines.map((l) => `BT /${l.bold ? "F2" : "F1"} ${l.size} Tf ${l.x ?? 72} ${l.y} Td (${esc(l.text)}) Tj ET`).join("\n"));
      return;
    }
    streams.set(contentObj(i), !text ? "" : lines.length === 1 ? `BT /F1 14 Tf 72 700 Td (${esc(text)}) Tj ET` : `BT /F1 12 Tf 72 740 Td 16 TL ${lines.map((l) => `(${esc(l)}) Tj T*`).join(" ")} ET`);
  });

  if (opts.outline) {
    const rootId = 5 + 2 * n;
    let next = rootId + 1;
    type Placed = { id: number; node: OutlineNode; children: Placed[] };
    const place = (nodes: OutlineNode[]): Placed[] => nodes.map((node) => {
      const id = next++;
      return { id, node, children: place(node.items ?? []) };
    });
    const tree = place(opts.outline);
    const named: string[] = [];
    const destOf = (node: OutlineNode): string => {
      if (node.page === "none") return "/Dest /NoSuchNamedDestination";
      // A destination that points at an object that is not a page (the font), which the page lookup cannot resolve.
      if (node.how === "notapage") return `/Dest [3 0 R /Fit]`;
      if (node.how === "index") return `/Dest [${node.page - 1} /Fit]`;
      if (node.how === "named") {
        const name = `Named${named.length + 1}`;
        named.push(`/${name} [${pageObj(node.page - 1)} 0 R /Fit]`);
        return `/Dest /${name}`;
      }
      return `/Dest [${pageObj(node.page - 1)} 0 R /Fit]`;
    };
    const count = (ps: Placed[]): number => ps.reduce((a, p) => a + 1 + count(p.children), 0);
    const emit = (ps: Placed[], parent: number) => {
      ps.forEach((p, k) => {
        const dest = destOf(p.node);
        bodies.set(
          p.id,
          `<< /Title (${esc(p.node.title)}) /Parent ${parent} 0 R ${dest}` +
            `${k > 0 ? ` /Prev ${ps[k - 1].id} 0 R` : ""}${k < ps.length - 1 ? ` /Next ${ps[k + 1].id} 0 R` : ""}` +
            `${p.children.length ? ` /First ${p.children[0].id} 0 R /Last ${p.children[p.children.length - 1].id} 0 R /Count ${count(p.children)}` : ""} >>`,
        );
        emit(p.children, p.id);
      });
    };
    bodies.set(rootId, `<< /Type /Outlines /First ${tree[0].id} 0 R /Last ${tree[tree.length - 1].id} 0 R /Count ${count(tree)} >>`);
    emit(tree, rootId);
    catalogExtra = ` /Outlines ${rootId} 0 R`;
    if (named.length) {
      const destsId = next;
      bodies.set(destsId, `<< ${named.join(" ")} >>`);
      catalogExtra += ` /Dests ${destsId} 0 R`;
    }
  }
  bodies.set(1, `<< /Type /Catalog /Pages 2 0 R${catalogExtra} >>`);

  const ids = [...new Set([...bodies.keys(), ...streams.keys()])].sort((a, b) => a - b);
  let out = "%PDF-1.4\n";
  const offsets = new Map<number, number>();
  for (const id of ids) {
    offsets.set(id, out.length);
    const stream = streams.get(id);
    out += stream !== undefined
      ? `${id} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
      : `${id} 0 obj\n${bodies.get(id)}\nendobj\n`;
  }
  const xref = out.length;
  const size = ids[ids.length - 1] + 1;
  out += `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let id = 1; id < size; id++) out += `${String(offsets.get(id) ?? 0).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

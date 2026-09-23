/**
 * Pull just the text-layer rules out of pdfjs-dist's viewer stylesheet.
 *
 * pdf_viewer.css is about 3,400 lines, nearly all of it chrome for pdfjs's own
 * viewer — toolbars, sidebars, dialogs — none of which this app renders. Our
 * users are on mobile data, so shipping all of it to get the forty lines that
 * make text selection work is the wrong trade.
 *
 * Hand-copying those forty lines would drift silently on the next upgrade, so
 * this extracts them instead. Re-run after bumping pdfjs-dist:
 *
 *   node scripts/extract-pdf-text-layer-css.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const version = require("pdfjs-dist/package.json").version;
const source = readFileSync(
  require.resolve("pdfjs-dist/web/pdf_viewer.css"),
  "utf8",
);

/** Take a top-level rule and everything nested inside it. */
function extractBlock(css, selector) {
  const start = css.indexOf(`${selector}{`);
  if (start === -1) throw new Error(`Could not find ${selector} in pdf_viewer.css`);

  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") {
      depth--;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error(`Unbalanced braces after ${selector}`);
}

const blocks = [".textLayer", ".textLayerImages"].map((s) => extractBlock(source, s));

const out = `/*
 * Text layer styles for pdfjs, extracted from pdfjs-dist@${version}.
 *
 * DO NOT EDIT BY HAND. Regenerate with:
 *   node scripts/extract-pdf-text-layer-css.mjs
 *
 * These position the invisible spans pdfjs lays over the rendered canvas. They
 * are what makes the text selectable — and read-aloud later depends on that
 * selection, so this is load-bearing rather than cosmetic.
 */

${blocks.join("\n\n")}
`;

writeFileSync("app/pdf-text-layer.css", out);
console.log(`wrote app/pdf-text-layer.css from pdfjs-dist@${version} (${out.length} bytes)`);

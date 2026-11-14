/**
 * Reading the ARTICLE out of a web page, not its navigation and adverts (14 Nov 2026).
 *
 * `@mozilla/readability` (Apache-2.0, the algorithm behind Firefox's Reader View) over `linkedom` (ISC, a small DOM that runs without a browser), both pinned exactly. They
 * run under Deno through `npm:`, the way `unpdf` and `mammoth` do; checked on real pages (Wikipedia, Scientific American, React docs, a YouTube watch page, X, example.com).
 * jsdom was the other candidate: far heavier to load for no gain here.
 *
 * What comes out is the page's text with PARAGRAPHS kept (a blank line between blocks, which is the shape `cutParts` takes), the title, the host, and the picture and kind
 * the page itself declares (Open Graph). Nothing the page contains is ever executed: it is parsed as data. A page that needs JavaScript to show anything has an empty body
 * here, and a page with no readable article gives `text: ""`: both are a normal "too little", never an error.
 */
import { parseHTML } from "npm:linkedom@0.18.5";
import { Readability } from "npm:@mozilla/readability@0.5.0";

// The runtime types carry no DOM (linkedom is a DOM without a browser), so the parts of it used here are typed loosely, on purpose.
// deno-lint-ignore no-explicit-any
type Dom = any;

export type PageRead = {
  title: string;
  host: string;
  text: string;
  /** `article` when the page says it is one (Open Graph), else `web page`. Never a guess from the address. */
  kind: "article" | "web page";
  /** An https picture the page declares for itself, or null. */
  image: string | null;
};

const BLOCKS = "p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,figcaption,dt,dd,tr,td,th,div,section,article,ul,ol,table";

function metaContent(doc: Dom, key: string): string | null {
  const el = doc.querySelector(`meta[property="${key}"],meta[name="${key}"]`);
  const v = el?.getAttribute("content")?.trim();
  return v ? v : null;
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export function extractPage(html: string, finalUrl: string): PageRead {
  const url = new URL(finalUrl);
  const host = url.hostname.replace(/^www\./, "");
  let doc: Dom;
  try {
    doc = (parseHTML(html) as Dom).document;
  } catch {
    return { title: host, host, text: "", kind: "web page", image: null };
  }
  if (!doc || !doc.documentElement) return { title: host, host, text: "", kind: "web page", image: null };

  const pageTitle = metaContent(doc, "og:title") ?? doc.title?.trim() ?? "";
  const kind = metaContent(doc, "og:type")?.toLowerCase() === "article" ? "article" : "web page";
  let image: string | null = null;
  const og = metaContent(doc, "og:image");
  if (og) {
    try {
      const abs = new URL(og, url);
      if (abs.protocol === "https:") image = abs.href;
    } catch { /* no picture */ }
  }

  let text = "";
  let readTitle = "";
  try {
    const article = new Readability(doc as Dom, { charThreshold: 200 }).parse();
    if (article?.content) {
      readTitle = (article.title ?? "").trim();
      const root: Dom = (parseHTML(`<!doctype html><html><body>${article.content}</body></html>`) as Dom).document;
      // Put a paragraph break after every block, and a line break for <br>, so the text keeps the page's own paragraphs.
      for (const br of Array.from(root.querySelectorAll("br") as Dom[]) as Dom[]) br.replaceWith(root.createTextNode("\n"));
      for (const el of Array.from(root.querySelectorAll(BLOCKS) as Dom[]) as Dom[]) el.append(root.createTextNode("\n\n"));
      text = (root.body?.textContent ?? "")
        .replace(/ /g, " ")
        .split("\n")
        .map((l: string) => l.replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
  } catch {
    text = "";
  }

  const title = clip((pageTitle || readTitle || host).replace(/\s+/g, " "), 120);
  return { title, host, text, kind, image };
}

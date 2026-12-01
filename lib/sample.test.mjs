import { strict as assert } from "node:assert";
import test from "node:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SampleNudge } from "../components/SampleNudge.tsx";
import { SAMPLE_COPY, SAMPLE_FILE_NAME, fetchSampleFile, SAMPLE_HREF, SAMPLE_PARAM, SAMPLE_PATH, SAMPLE_READY, SAMPLE_VALUE, isPdfResponse, shouldOfferSample, wantsSample } from "./sample.ts";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("THE FLAG AND THE FILE AGREE: the offer is on exactly when the PDF and its markdown source are in the repo (never a dead tap, never a file nobody turned on)", () => {
  const pdf = existsSync(new URL(`public${SAMPLE_PATH}`, root));
  const md = existsSync(new URL("content/sample/measuring-social-impact.md", root));
  assert.equal(SAMPLE_READY, pdf, SAMPLE_READY ? "SAMPLE_READY is true but the PDF is not at public/sample/" : "the PDF is in the repo but SAMPLE_READY is still false");
  if (SAMPLE_READY) {
    assert.ok(md, "the markdown source is kept beside the PDF");
    assert.equal(readFileSync(new URL(`public${SAMPLE_PATH}`, root)).subarray(0, 5).toString(), "%PDF-");
    assert.ok(statSync(new URL(`public${SAMPLE_PATH}`, root)).size < 2_000_000, "a few hundred KB, not megabytes");
  }
});

test("the rule: offered while there are NO sources at all, and only then", () => {
  assert.equal(shouldOfferSample(0, true), true);
  for (const n of [1, 2, 3, 50]) assert.equal(shouldOfferSample(n, true), false, String(n));
  assert.equal(shouldOfferSample(0, false), false, "not until the file is in the repo");
  assert.equal(shouldOfferSample(0), SAMPLE_READY);
});

test("delete everything and it is offered again (the rule has no memory: it is the count, not a flag that was set once)", () => {
  const history = [0, 1, 2, 1, 0];
  assert.deepEqual(history.map((n) => shouldOfferSample(n, true)), [true, false, false, false, true]);
  assert.doesNotMatch(strip(read("lib/sample.ts")), /localStorage|cookie|dismiss|seen|shown/i);
});

test("?sample=1 starts the sample only for an account with no sources; a stale link on one that has sources does nothing", () => {
  assert.equal(wantsSample("1", 0, true), true);
  assert.equal(wantsSample("1", 1, true), false);
  assert.equal(wantsSample("1", 0, false), false);
  for (const v of [undefined, "", "0", "true", "yes", ["1"], "1 "]) assert.equal(wantsSample(v, 0, true), false, String(v));
  assert.equal(SAMPLE_PARAM, "sample");
  assert.equal(SAMPLE_VALUE, "1");
  assert.equal(SAMPLE_HREF, "/upload?sample=1");
});

test("only a real PDF response is the sample: a signed-out redirect that answers 200 with HTML is not", () => {
  assert.equal(isPdfResponse(true, "application/pdf"), true);
  assert.equal(isPdfResponse(true, "application/pdf; charset=binary"), true);
  assert.equal(isPdfResponse(true, "text/html; charset=utf-8"), false);
  assert.equal(isPdfResponse(true, null), false);
  assert.equal(isPdfResponse(false, "application/pdf"), false);
});

test("THE WORDS: the frame's, and the file is named so its title is the document's own", () => {
  assert.deepEqual({ ...SAMPLE_COPY }, { title: "First time here?", body: "Open a sample document and watch Grasp turn it into a quiz.", action: "Show me", loadFailed: "Couldn't load the sample. Check your connection and try again." });
  assert.equal(SAMPLE_FILE_NAME.replace(/\.[^.]+$/, ""), "Measuring Social Impact: A Practical Guide", "createUpload makes the title from the name without its extension");
  assert.match(SAMPLE_FILE_NAME, /\.pdf$/);
  assert.doesNotMatch(JSON.stringify(SAMPLE_COPY), /demo|canned|example result/i);
});

test("NO SECOND CLASS OF SOURCE: nothing that makes, reads, lists, generates from or deletes a source knows the sample exists", () => {
  const allowed = new Set(["lib/sample.ts", "components/SampleNudge.tsx", "components/DocumentUpload.tsx", "components/UploadShell.tsx", "app/(app)/upload/page.tsx", "app/(app)/home/page.tsx"]);
  const files = [
    "app/(app)/actions.ts", "app/(app)/library/page.tsx", "app/(app)/sources/[id]/page.tsx", "components/SourceBody.tsx", "components/SummaryPanel.tsx", "components/LibraryList.tsx", "components/Sidebar.tsx",
    "lib/stuck-source.ts", "lib/source-delete.ts", "lib/upload-transfer.ts", "lib/upload-failure.ts", "lib/upload.ts",
    "supabase/functions/extract-document/index.ts", "supabase/functions/generate-summary/index.ts", "supabase/functions/generate-quiz/index.ts", "supabase/functions/generate-flashcards/index.ts", "supabase/functions/_shared/citations.ts",
  ];
  for (const f of files) {
    assert.ok(!allowed.has(f));
    assert.doesNotMatch(strip(read(f)), /\bsample\b/i, `${f} must not know about the sample`);
  }
  // No column, no flag, no migration.
  const migrations = ["sources", "activities"].map((t) => read(`supabase/migrations/20260922090${t === "sources" ? "000" : "100"}_${t}.sql`)).join("\n");
  assert.doesNotMatch(migrations, /\bsample\b/i);
});

test("the hand-off is the ordinary upload: the sample is fetched and given to handleFile, which is also what a dropped file is given to; the page asks nothing extra unless ?sample is present", () => {
  const u = strip(read("components/DocumentUpload.tsx"));
  assert.match(u, /await handleFile\(await fetchSampleFile\(\)\);/);
  assert.match(u, /if \(!sample \|\| sampleStarted\.current\) return;\s*sampleStarted\.current = true;/, "started once, however many times the effect runs");
  assert.match(u, /setStatus\("idle"\);\s*setError\(SAMPLE_COPY\.loadFailed\);/, "a failed fetch creates nothing and says so on the picker");
  // handleFile is the one function dropped files, picked files and the sample all go through.
  assert.ok((u.match(/handleFile\(/g) ?? []).length >= 3);
  assert.match(u, /makeTicket: \(\) => createUpload\(file\.name, file\.size, file\.type\)/, "the same ticket");
  const page = strip(read("app/(app)/upload/page.tsx"));
  assert.match(page, /if \(SAMPLE_READY && sampleParam !== undefined\) \{[\s\S]*select\("id", \{ count: "exact", head: true \}\)[\s\S]*wantsSample\(sampleParam, count \?\? 1\)/, "the count is asked only when the parameter is present, and an unreadable count is 'has sources'");
});

test("HOME: the offer is the dashboard's, under a hairline, where the Library goes; it reads the same snippet the Library does, so 'no sources' is one fact", () => {
  const h = strip(read("app/(app)/home/page.tsx"));
  assert.match(h, /shouldOfferSample\(sources\.length\) \? \(/);
  assert.ok(h.indexOf("shouldOfferSample(sources.length)") < h.indexOf("sources.length > 0 ? ("), "the offer sits above the Library block, which is absent when there are none");
  assert.match(h, /<SampleNudge \/>/);
});

test("the offer's button is a link to the New source screen with ?sample=1, the DARK primary (New source is the one orange button)", () => {
  const n = strip(read("components/SampleNudge.tsx"));
  assert.match(n, /href=\{SAMPLE_HREF\}/);
  assert.match(n, /bg-bg-strong-950/);
  assert.doesNotMatch(n, /fill-primary|orange-500 px|bg-orange/);
  assert.match(n, /border-l-\[3px\] border-orange-500 bg-bg-weak-50/, "the Notice pattern");
});

test("fetchSampleFile: a real PDF becomes the File named as the sample; a 404, an HTML answer, an offline fetch each throw and nothing is created", async () => {
  const pdf = new Response(new Uint8Array([37, 80, 68, 70, 45]), { status: 200, headers: { "content-type": "application/pdf" } });
  let asked = "";
  const file = await fetchSampleFile(async (u) => ((asked = u), pdf));
  assert.equal(asked, "/sample/measuring-social-impact.pdf");
  assert.equal(file.name, SAMPLE_FILE_NAME);
  assert.equal(file.type, "application/pdf");
  assert.equal(file.size, 5);
  await assert.rejects(fetchSampleFile(async () => new Response("nope", { status: 404, headers: { "content-type": "application/pdf" } })), /not a pdf/);
  await assert.rejects(fetchSampleFile(async () => new Response("<html>sign in</html>", { status: 200, headers: { "content-type": "text/html" } })), /not a pdf/);
  await assert.rejects(fetchSampleFile(async () => { throw new TypeError("Failed to fetch"); }), /Failed to fetch/);
});

test("the offer renders the frame's words and one link to the sample", () => {
  const h = renderToStaticMarkup(createElement(SampleNudge));
  assert.match(h, /First time here\?/);
  assert.match(h, /Open a sample document and watch Grasp turn it into a quiz\./);
  assert.match(h, /<a [^>]*href="\/upload\?sample=1"[^>]*>Show me<\/a>/);
  assert.equal((h.match(/<a /g) ?? []).length, 1);
  assert.equal((h.match(/<button/g) ?? []).length, 0, "a link, not a control that does something itself");
});

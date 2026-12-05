import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProcessingState } from "./ProcessingState.tsx";
import { workingCopy } from "../lib/upload-status.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const html = (props) => renderToStaticMarkup(createElement(ProcessingState, props));

test("a value is a real fill that wide, a role=progressbar with its number, and a percentage only when asked for", () => {
  const h = html({ title: "Uploading", value: 63, showPercent: true });
  assert.match(h, /role="progressbar"/);
  assert.match(h, /aria-valuenow="63"/);
  assert.match(h, /style="width:63%"/);
  assert.match(h, /data-processing-percent[^>]*>63%</);
  assert.doesNotMatch(h, /data-indeterminate/);
  const noNumber = html({ title: "Getting your file ready", status: "Squeezing it down so it uploads quickly.", value: 42 });
  assert.doesNotMatch(noNumber, /data-processing-percent/);
  assert.match(noNumber, /Squeezing it down so it uploads quickly\./);
});

test("the value is rounded and held inside 0..100", () => {
  assert.match(html({ title: "t", value: 150, showPercent: true }), /width:100%/);
  assert.match(html({ title: "t", value: -5, showPercent: true }), /width:0%/);
  assert.match(html({ title: "t", value: 33.6, showPercent: true }), /34%</);
});

test("0 is a determinate bar at 0%, not the indeterminate one", () => {
  const h = html({ title: "Uploading", value: 0, showPercent: true });
  assert.match(h, /aria-valuenow="0"/);
  assert.doesNotMatch(h, /processing-indeterminate/);
  assert.match(h, /0%</);
});

test("with no value the track is INDETERMINATE: a travelling segment, no number, never an empty track", () => {
  const h = html({ title: "Reading your document", status: "Grasp is going through it page by page." });
  assert.match(h, /data-indeterminate="true"/);
  assert.match(h, /processing-indeterminate h-full w-2\/5/, "a 40% segment, not a zero-width one");
  assert.doesNotMatch(h, /aria-valuenow/);
  assert.match(h, /Grasp is going through it page by page\./);
  assert.doesNotMatch(h, /data-processing-percent/);
});

test("the percentage is not shown for an indeterminate bar, and no empty line is drawn when there is no status", () => {
  const h = html({ title: "Uploading", showPercent: true });
  assert.doesNotMatch(h, /data-processing-percent/);
  assert.doesNotMatch(h, /<p class="text-body-large[^>]*><\/p>/);
});

test("the stylesheet: the segment travels, and under reduced motion it stops and sits full width at low strength", () => {
  const css = read("../app/globals.css");
  assert.match(css, /@keyframes processing-indeterminate/);
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {\n  .processing-indeterminate"));
  assert.match(reduced, /animation: none/);
  assert.match(reduced, /width: 100%/);
  assert.match(reduced, /opacity: 0\.35/);
});

test("THE WORDS: uploading has a title and no supporting line; the other phases keep theirs", () => {
  assert.deepEqual(workingCopy("uploading", "audio"), { title: "Uploading", line: "" });
  assert.deepEqual(workingCopy("uploading", "document"), { title: "Uploading", line: "" });
  assert.deepEqual(workingCopy("squeezing", "audio"), { title: "Getting your file ready", line: "Squeezing it down so it uploads quickly." });
  assert.equal(workingCopy("processing", "document").title, "Reading your document");
  assert.equal(workingCopy("processing", "audio").title, "Listening to your audio");
  assert.equal(workingCopy("processing", "text").title, "Reading your text");
  for (const kind of ["document", "text", "audio", "video", "recording"]) {
    assert.doesNotMatch(JSON.stringify(workingCopy("uploading", kind)), /quick|across/);
  }
});

test("THE SCREEN: every upload goes through uploadWithProgress, starts the number at 0, and feeds the bar; nothing else uploads", () => {
  const s = read("./DocumentUpload.tsx");
  assert.doesNotMatch(s, /uploadToSignedUrl/);
  assert.match(s, /import \{ uploadWithProgress \} from "@\/lib\/upload-progress-client"/);
  // The bytes that feed the bar: the document (held blob), the squeezed audio, and both recording uploads, each starting from 0.
  const withBar = [...s.matchAll(/setUploadPercent\(0\);\s*return uploadWithProgress\(([^;]*?onProgress: setUploadPercent[^;]*?)\);/g)];
  assert.equal(withBar.length, 3, "document, squeezed audio, recording helper");
  assert.match(s, /uploadWithProgress\(t\.path, t\.token, h\.blob, \{ \.\.\.h\.options, onProgress: setUploadPercent \}\)/);
  assert.match(s, /uploadWithProgress\(t\.squeezed\.path, t\.squeezed\.token, squeezed\.blob, \{[^}]*onProgress: setUploadPercent/);
  assert.match(s, /uploadWithProgress\(target\.path, target\.token, blob, \{[^}]*onProgress: setUploadPercent/);
  // The thumbnail is a few kilobytes, best effort: no bar for it.
  assert.match(s, /uploadWithProgress\(ticket\.thumbnail\.path, ticket\.thumbnail\.token, picture\.blob, \{ upsert: true, contentType: "image\/jpeg" \}\)/);
  // The screens: uploading is the number under the title; processing keeps its words and is indeterminate.
  assert.match(s, /if \(status === "uploading"\) \{\s*return <ProcessingState title=\{workingCopy\("uploading", kind\)\.title\} value=\{uploadPercent\} showPercent \/>;/);
  assert.match(s, /if \(status === "processing"\) \{\s*const copy = workingCopy\(status, kind\);[^]*?return <ProcessingState title=\{copy\.title\} status=\{copy\.line\} \/>;/);
  assert.doesNotMatch(s, /<ProcessingState[^>]*value=\{[^}]*\}[^>]*status=\{workingCopy\("uploading"/);
});

test("the squeeze keeps its own bar, so the sequence reads squeeze, upload, then the indeterminate wait", () => {
  const s = read("./DocumentUpload.tsx");
  assert.match(s, /<ProcessingState title=\{copy\.title\} status=\{copy\.line\} value=\{squeezePercent\} \/>/);
  const order = [s.indexOf('if (status === "squeezing")'), s.indexOf('if (status === "uploading") {'), s.indexOf('if (status === "processing") {')];
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2]);
});

test("the background copies upload through the same function and show nothing", () => {
  const l = read("../lib/listening-copy.ts");
  assert.match(l, /uploadWithProgress\(ticket\.path, ticket\.token, copy\.blob, \{ upsert: true, contentType: LISTEN\.mimeType \}\)/);
  assert.doesNotMatch(l, /onProgress/);
});

test("the held-file machinery is untouched: the transfer module does not know about progress", () => {
  const t = read("../lib/upload-transfer.ts");
  assert.doesNotMatch(t, /progress|uploadWithProgress|XMLHttpRequest/i);
  assert.match(t, /send: \(ticket: T\) => Promise<\{ error: unknown \}>/);
});

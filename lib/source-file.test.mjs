/** Is the file of a stuck source in storage? One question, for the one source somebody opens (23 Nov 2026, Sam). */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { jobObjectPath, sourceFileState, splitPath } from "./source-file.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const doc = { kind: "document", storage_path: "u1/s1/original.pdf", transcribe_path: null };
const audio = { kind: "audio", storage_path: "u1/s1/listen.webm", transcribe_path: "u1/s1/squeezed.ogg" };

test("the object checked is the one the job reads: the squeezed copy for timed media, the original for the rest", () => {
  assert.equal(jobObjectPath(doc), "u1/s1/original.pdf");
  assert.equal(jobObjectPath(audio), "u1/s1/squeezed.ogg");
  assert.equal(jobObjectPath({ kind: "document", storage_path: null }), null);
  assert.deepEqual(splitPath("u1/s1/squeezed.ogg"), { folder: "u1/s1", name: "squeezed.ogg" });
});

test("up when the exact name is listed, missing when it is not, even if a neighbour is", async () => {
  const calls = [];
  const lister = (objects) => async (folder, name) => (calls.push([folder, name]), { data: objects.map((n) => ({ name: n })), error: null });
  assert.equal(await sourceFileState(doc, lister(["original.pdf"])), "up");
  assert.equal(await sourceFileState(doc, lister([])), "missing");
  assert.equal(await sourceFileState(doc, lister(["original.pdf.bak", "listen.webm"])), "missing", "a search hit that is not the exact name is not the file");
  assert.equal(await sourceFileState(audio, lister(["listen.webm"])), "missing", "the listening copy is not what the job reads");
  assert.equal(await sourceFileState(audio, lister(["squeezed.ogg"])), "up");
  assert.deepEqual(calls[0], ["u1/s1", "original.pdf"]);
});

test("a check that fails claims neither: unknown, never missing and never up", async () => {
  assert.equal(await sourceFileState(doc, async () => ({ data: null, error: new Error("boom") })), "unknown");
  assert.equal(await sourceFileState(doc, async () => ({ data: [{ name: "original.pdf" }], error: new Error("boom") })), "unknown");
  assert.equal(await sourceFileState(doc, async () => { throw new Error("offline"); }), "unknown");
});

test("a link has no file to check, and a row with no path has none to find", async () => {
  let asked = 0;
  const lister = async () => (asked++, { data: [], error: null });
  assert.equal(await sourceFileState({ kind: "link", storage_path: null }, lister), "none");
  assert.equal(await sourceFileState({ kind: "document", storage_path: null }, lister), "missing");
  assert.equal(asked, 0, "no storage call for either");
});

test("only the stuck branch of the source page ever calls it", () => {
  for (const f of ["../app/(app)/library/page.tsx", "../app/(app)/home/page.tsx", "../app/(app)/layout.tsx", "../components/LibraryList.tsx", "../components/Sidebar.tsx"]) {
    assert.doesNotMatch(read(f), /sourceFileState|source-file|storage\.from\("sources"\)/, f); // the layout signs a profile picture from the `avatars` bucket (25 Nov 2026): a different bucket, and not an existence check
  }
});

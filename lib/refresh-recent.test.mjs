/** The sidebar's Recent list stays current (23 Nov 2026, Sam): created and deleted sources through the actions, a late title through the ready hand-off. */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { REFRESH_WAIT_MS, refreshThenGo } from "./refresh-then-go.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

// --- the hand-off: refresh, then go, bounded ---------------------------------------------------------------------------------------

function rig(refresh) {
  const log = [];
  let release;
  const timer = new Promise((r) => (release = r));
  return { log, release, deps: { refresh: () => (log.push("refresh"), refresh()), go: () => log.push("go"), wait: (ms) => (log.push(`wait ${ms}`), timer) } };
}

test("the refresh finishes FIRST, then the navigation: the sidebar is right when the source opens", async () => {
  const { log, deps } = rig(async () => {});
  await refreshThenGo(deps);
  assert.deepEqual(log.filter((x) => x !== `wait ${REFRESH_WAIT_MS}`), ["refresh", "go"]);
  assert.ok(log.indexOf("refresh") < log.indexOf("go"));
});

test("a refresh that hangs does not hold anyone back: go runs when the wait ends, once", async () => {
  const { log, release, deps } = rig(() => new Promise(() => {}));
  const done = refreshThenGo(deps);
  await Promise.resolve();
  assert.equal(log.includes("go"), false, "not before the bound");
  release();
  await done;
  assert.equal(log.filter((x) => x === "go").length, 1);
  assert.equal(REFRESH_WAIT_MS, 1500);
});

test("a refresh that fails, or throws at once, still lets the person through", async () => {
  for (const refresh of [async () => { throw new Error("offline"); }, () => { throw new Error("sync"); }]) {
    const { log, deps } = rig(refresh);
    await refreshThenGo(deps);
    assert.equal(log.filter((x) => x === "go").length, 1);
  }
});

test("the bound is the caller's to set", async () => {
  const waits = [];
  await refreshThenGo({ refresh: async () => {}, go() {}, wait: (ms) => (waits.push(ms), new Promise(() => {})), waitMs: 250 });
  assert.deepEqual(waits, [250]);
});

// --- the wiring ---------------------------------------------------------------------------------------------------------------------

test("every action that creates a source, and the one that removes it, revalidates the layout the Recent list is in", () => {
  const a = strip(read("../app/(app)/actions.ts"));
  assert.match(a, /function revalidateRecent\(\) \{\s*revalidatePath\("\/", "layout"\);\s*\}/);
  assert.match(a, /export async function refreshRecent\(\): Promise<void> \{\s*revalidateRecent\(\);\s*\}/, "the ready hand-off's action does the revalidation");
  for (const name of ["createUpload", "createAudioUpload", "createRecordingUpload", "createTextUpload", "createLinkSource", "deleteSource"]) {
    const start = a.indexOf(`export async function ${name}(`);
    assert.ok(start > 0, name);
    const next = a.indexOf("\nexport ", start + 10);
    const body = a.slice(start, next < 0 ? undefined : next);
    assert.equal(body.split("revalidateRecent();").length - 1, 1, `${name} revalidates once`);
  }
});

test("it revalidates only after the row exists, and on the success path, never when the insert failed", () => {
  const a = strip(read("../app/(app)/actions.ts"));
  for (const name of ["createUpload", "createAudioUpload", "createRecordingUpload", "createTextUpload", "createLinkSource"]) {
    const start = a.indexOf(`export async function ${name}(`);
    const body = a.slice(start, a.indexOf("\nexport ", start + 10));
    const at = body.indexOf("revalidateRecent();");
    assert.ok(at > body.indexOf(".insert("), `${name}: after the insert`);
    assert.ok(at > body.lastIndexOf("return { ok: false"), `${name}: after the last failure return`);
  }
  const del = a.slice(a.indexOf("export async function deleteSource("));
  assert.ok(del.indexOf("revalidateRecent();") > del.indexOf("if (!count) return"), "deleteSource: only once the row is really gone");
});

test("the ready hand-off: the refresh action, bounded, then the source, once per source", () => {
  const u = strip(read("../components/DocumentUpload.tsx"));
  assert.match(u, /import \{[^}]*\brefreshRecent\b[^}]*\} from "@\/app\/\(app\)\/actions";/);
  assert.match(u, /void refreshThenGo\(\{\s*refresh: refreshRecent,\s*go: \(\) => router\.push\(readyDestination\(sourceId\)\),\s*wait: \(ms\) => new Promise\(\(resolve\) => setTimeout\(resolve, ms\)\),\s*\}\);/);
  assert.match(u, /if \(row\.status === "ready" && sourceId && leaving\.current !== sourceId\) \{\s*leaving\.current = sourceId;/);
  assert.doesNotMatch(u, /router\.push\(readyDestination\(sourceId\)\);\s*\n\s*\}\s*\n\s*\},/, "no bare push left on ready");
  assert.equal(u.split("router.push(readyDestination(sourceId))").length - 1, 1, "the only navigation to a ready source is the one inside the hand-off (a second would navigate before the refresh)");
  assert.doesNotMatch(u, /router\.push\([^)]*\);\s*router\.refresh\(\)/, "never push-then-refresh: that fetches the source page twice");
});

test("the sidebar gets no subscription of its own (Sam: a live channel on every page is too much machinery for a label)", () => {
  for (const f of ["../components/Sidebar.tsx", "../components/AppShell.tsx", "../components/MobileNav.tsx", "../app/(app)/layout.tsx"]) {
    assert.doesNotMatch(read(f), /useWatchedRow|createRowWatcher|supabase\.channel|postgres_changes|openWatchChannel/, f);
  }
});

test("a title that lands while the source is open is covered by the refresh the page already makes: the transcript watcher re-renders the whole route, layout included", () => {
  const m = strip(read("../components/MediaReaderLive.tsx"));
  assert.match(m, /createRefreshOnce\(\(\) => router\.refresh\(\)\)/);
  assert.match(m, /table: "transcripts"/);
});

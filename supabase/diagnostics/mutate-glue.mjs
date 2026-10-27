// Proves the glue tests would notice a broken index.ts: copies supabase/functions and supabase/migrations
// ASIDE, breaks ONE thing in ONE function's index.ts, runs the glue tests there, and requires a red result.
// The working tree is never touched (CLAUDE.md: never git checkout/restore to undo a mutation).
//
//   npm run mutate:glue            all mutants, both functions
//   node supabase/diagnostics/mutate-glue.mjs <substring>   only mutants whose name contains it
//
// Exit 1 if the unmutated copy is not green, or if ANY mutant survives (the tests stayed green).
// A mutant is run against each function separately, so a rule caught for the quiz and missed for the
// flashcards (or the reverse) is a reported gap, not a pass.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DENO = process.env.DENO || `${process.env.HOME}/.deno/bin/deno`;
const FNS = ["generate-quiz", "generate-flashcards", "generate-summary", "extract-document"];
const TESTS = { "generate-quiz": "glue", "generate-flashcards": "glue", "generate-summary": "summary", "extract-document": "extract" };
const SUMMARY = ["generate-summary"];
const EXTRACT = ["extract-document"];
const ONLY = process.argv[2];

const IN = String.raw`\.in\("status", \["processing", "pending"\]\)`;
/** [name, find (string or RegExp), replace, which functions it applies to] */
/** Entries with no function list apply to the quiz and flashcards only (the pair they were written for). */
const PAIR = ["generate-quiz", "generate-flashcards"];
const M = [
  ["no authorization check", 'if (!auth) return json({ error: "Missing Authorization header" }, 401);', "", [...PAIR, ...SUMMARY, ...EXTRACT]],
  ["no ownership check (RLS result ignored)", 'if (!source) return json({ error: "Not found" }, 404);', "", [...PAIR, ...SUMMARY, ...EXTRACT]],
  ["source readiness not checked", 'if (source.status !== "ready") {', "if (false) {", [...PAIR, ...SUMMARY]],
  ["capacity is not answered early", 'if (body.action === "capacity") return json({ capacity }, 200);', ""],
  ["refusals from the decision are ignored", 'if (decision.kind === "refuse") {', "if (false) {"],
  ["a lost claim is not reported as already_running", "return alreadyRunning(claimed.activityId);", 'return json({ error: "x" }, 500);', [...PAIR, ...SUMMARY]],
  ["the claim is not released when the run row cannot be written", 'await release(runError?.message ?? "Could not record the run");', ""],
  ["the claim is not released when the set row cannot be written", /await release\((quizError|setError)\.message\);/, ""],
  ["the run id is not linked to the activity", 'await db.from("activities").update({ run_id: runRow.id }).eq("id", activityId);', ""],
  ["the worker never runs", "async function run(job: Job) {", "async function run(job: Job) {\n  if (job) return;", [...PAIR, ...SUMMARY]],
  ["a user token can pose as a continuation", /auth === `Bearer \$\{Deno\.env\.get\("SUPABASE_SERVICE_ROLE_KEY"\)\}`/, "true", [...PAIR, ...SUMMARY]],
  ["a continuation's ids are not checked", /if \(!job\.sourceId \|\| [^)]*\) (\{|return)/, "if (false) $1", [...PAIR, ...SUMMARY]],
  ["the experiment gate is open", 'if (Deno.env.get("QUIZ_THINKING_EXPERIMENT") !== "1") {', "if (false) {", ["generate-quiz"]],
  ["an invalid thinking value is accepted", 'if (body.thinking !== "disabled") return json({ error: "thinking is not valid" }, 400);', "", ["generate-quiz"]],
  ["the experiment arm is not recorded", "thinking_mode: thinking,", 'thinking_mode: "default",', ["generate-quiz"]],
  ["a missing API key is not noticed", /if \(!apiKey\) return abort\("no_api_key", "ANTHROPIC_API_KEY is not set"\);/, ""],
  ["an abort loses its error code", "stoppedCode: code,", "stoppedCode: undefined,"],
  ["liveness ignores which run this is", "data.run_id === runId &&", ""],
  ["liveness ignores the activity's status", /\(data\.status === "processing" \|\| data\.status === "pending"\)/, "true"],
  ["the prune deletes every run, the new one too", /\.neq\("run_id", (quizRunId|setRunId)\)/, '.neq("run_id", "00000000-0000-0000-0000-000000000000")'],
  ["the swap is not conditional on the run still going", new RegExp(`${IN}(\\s*)\\.select\\("id"\\);(\\s*)if \\(!swapped\\?\\.length\\) return;`), '.select("id");$2if (!swapped?.length) return;'],
  ["a failed run's restore is not conditional", new RegExp(`${IN}(\\s*)\\.select\\("id"\\);(\\s*)if \\(!restored\\?\\.length\\) return;`), '.select("id");$2if (!restored?.length) return;'],
  ["a failed run's plain failure is not conditional", new RegExp(`${IN}(\\s*)\\.select\\("id"\\);(\\s*)if \\(!flipped\\?\\.length\\) return;`), '.select("id");$2if (!flipped?.length) return;'],
  ["a cancel's flip is not conditional on the run still going", new RegExp(`${IN}(\\s*)\\.select\\("run_id"\\)`), '.select("run_id")'],
  ["a cancel deletes nothing", /if \(plan\.(deleteQuizRunIds|deleteSetRunIds)\.length > 0\) \{/, "if (false) {"],
  ["a cancel does not record itself on the run", /await db\.from\("generation_runs"\)\.update\(\{ error_code: CANCELLED_CODE \}\)\.eq\("id", cancelledRun\);/, ""],
  ["resume is not honoured", "const resume = body.resume === true;", "const resume = false;"],
  ["there is no heartbeat write before a model call", "async setPhase(phase, slots) {", "async setPhase(phase, slots) {\n      return;"],
  ["the handover is not made", /selfInvoke\("generate-(quiz|flashcards)", \{ \.\.\.job, batchSize: next\.batchSize \}\)/, "Promise.resolve()"],
  ["the time budget never runs out", "const BUDGET_MS = 90_000;", "const BUDGET_MS = 90_000_000;"],
  ["a replacement does not end the old deck's sessions", "if (swap.deleteSessions) {", "if (false) {", ["generate-flashcards"]],
  ["a resume wipes the sessions too", "if (swap.deleteSessions) {", "if (true) {", ["generate-flashcards"]],


  /* ------------------------------------------------------------------------------- extract-document only */
  ["extract: any kind of source is accepted", 'if (source.kind !== "document") {', "if (false) {", EXTRACT],
  ["extract: a source with no file is accepted", 'if (!source.storage_path) return json({ error: "Source has no file" }, 400);', "", EXTRACT],
  ["extract: the source is not marked processing", 'status: "processing", error_code: null, error_message: null', 'error_code: null, error_message: null', EXTRACT],
  ["extract: the work is never started", "EdgeRuntime.waitUntil(extract(sourceId, source.storage_path));", "", EXTRACT],
  ["extract: a missing file is not noticed", "if (dlError || !file) {", "if (false) {", EXTRACT],
  ["extract: a PDF with no text is accepted", "if (!hasText) {", "if (false) {", EXTRACT],
  ["extract: empty pages get a row", ".filter((r) => r.text.length > 0);", ";", EXTRACT],
  ["extract: page numbers are off by one", "page: i + 1,", "page: i,", EXTRACT],
  // KNOWN EQUIVALENT, not run: removing the `.trim()` on a page's text changes nothing against unpdf 0.12.1, which already returns
  // trimmed text (a test with padded and whitespace-only pages passes with or without it). The trim is belt and braces TODAY;
  // an unpdf that stops normalising would turn the trimming test red, which is the dependency warning working.
  ["extract: a retry appends instead of replacing", 'await db.from("source_pages").delete().eq("source_id", sourceId);', "", EXTRACT],
  ["extract: an insert failure is ignored", 'if (insertError) return fail("extract_failed", insertError.message);', "", EXTRACT],
  ["extract: a bookmark by bare page index is not understood", 'return typeof ref === "number" ? ref + 1 : null;', "return null;", EXTRACT],
  ["extract: a named destination is not looked up", 'typeof dest === "string" ? await pdf.getDestination(dest) : dest', "dest", EXTRACT],
  ["extract: a malformed outline fails the extraction", "      outline = [];\n    }", "      throw new Error('outline');\n    }", EXTRACT],
  ["extract: the page count is not stored", "page_count: totalPages,", "page_count: null,", EXTRACT],
  ["extract: the outline is not stored", "        outline,\n", "", EXTRACT],
  ["extract: a finished source is not marked ready", 'status: "ready",', 'status: "processing",', EXTRACT],
  ["extract: a failure is not marked failed", '.update({ status: "failed", error_code: code, error_message: message })', '.update({ status: "processing", error_code: code, error_message: message })', EXTRACT],
  ["extract: a failure loses its code", '.update({ status: "failed", error_code: code, error_message: message })', '.update({ status: "failed", error_message: message })', EXTRACT],
  /* --------------------------------------------------------------------------------- the summary only */
  ["summary: a missing API key is not noticed", 'if (!apiKey) return fail("no_api_key", "ANTHROPIC_API_KEY is not set");', "", SUMMARY],
  ["summary: the run id is not linked to the activity", 'await db.from("activities").update({ run_id: runRow.id }).eq("id", activityId);', "", SUMMARY],
  ["summary: a regenerate appends to the last summary", "if (!resuming) {", "if (false) {", SUMMARY],
  ["summary: a resume wipes what worked", "if (!resuming) {", "if (true) {", SUMMARY],
  ["summary: a partial summary is never resumed", 'prior?.status === "partial" &&', "false &&", SUMMARY],
  ["summary: a resume does not prune from the cursor", "if (job.prune && job.cursor > 0 && job.cursor < chunks.length) {", "if (false) {", SUMMARY],
  ["summary: a later batch replaces the earlier ones", "const merged = [...((existing?.sections ?? []) as Section[]), ...accepted];", "const merged = accepted;", SUMMARY],
  ["summary: progress is not recorded", "progress_done: cursor,", "progress_done: 0,", SUMMARY],
  ["summary: the smaller batch size does not stick", "workingSize = attempt.size;", "", SUMMARY],
  ["summary: a stopped run is not remembered", "stopped = attempt.error;", "stopped = null;", SUMMARY],
  ["summary: no coverage sweep", "if (!stopped && missing.length > 0) {", "if (false) {", SUMMARY],
  ["summary: a page's own text is not consulted before calling it empty", "if (length <= EMPTY_PAGE_MAX_CHARS) {", "if (true) {", SUMMARY],
  ["summary: nothing is ever called empty", "if (length <= EMPTY_PAGE_MAX_CHARS) {", "if (false) {", SUMMARY],
  ["summary: a swept page is not counted as asked", "swept.add(page);", "", SUMMARY],
  ["summary: a refused group does not stop the sweep", "sweepRefused = true;", "", SUMMARY],
  ["summary: an unreadable group is not retried page by page", "if (!outcomes) {", "if (false) {", SUMMARY],
  ["summary: a page missing from a group reply is not asked again", "for (const page of unasked) {", "for (const page of []) {", SUMMARY],
  ["summary: a truncated overview is kept", 'if (overviewTruncated) overview = "";', "", SUMMARY],
  ["summary: a truncated overview is not recorded", "update({ overview_truncated: true })", "update({ overview_truncated: false })", SUMMARY],
  ["summary: a failing overview fails the summary", "console.warn(`generate-summary overview failed: ${String(e)}`);", "throw e;", SUMMARY],
  ["summary: an incomplete summary is called ready", 'status: incomplete ? "partial" : "ready",', 'status: "ready",', SUMMARY],
  ["summary: pages with nothing on them are told apart from pages that failed", '? "pages_without_content"', '? "pages_not_summarised"', SUMMARY],
  ["summary: the resume point is not stored", "resume_cursor: resumeAt >= 0 ? resumeAt : stopped ? cursor : null,", "resume_cursor: null,", SUMMARY],
  ["summary: all-rejected reports the wrong reason", '"all_citations_rejected"', '"x"', SUMMARY],
  ["summary: the cursor is not stored before the handover", ".update({ resume_cursor: cursor })", ".update({ resume_cursor: 0 })", SUMMARY],
  ["summary: the handover is not made", 'await selfInvoke("generate-summary", { ...job, cursor, batchSize: workingSize });', "", SUMMARY],
  ["summary: the time budget never runs out", "const BUDGET_MS = 90_000;", "const BUDGET_MS = 90_000_000;", SUMMARY],
  ["summary: no liveness check before a model call", "      if (!(await isLive())) throw new RunCancelled();\n      const result = await callClaude(", "      const result = await callClaude(", SUMMARY],
  ["summary: no liveness check after a model call", "maxTokens);\n      if (!(await isLive())) throw new RunCancelled();", "maxTokens);", SUMMARY],
  ["summary: liveness ignores which run this is", "data.run_id === job.runId &&", "", SUMMARY],
  ["summary: liveness ignores the activity's status", /\(data\.status === "processing" \|\| data\.status === "pending"\)/, "true", SUMMARY],
  ["summary: a superseded run still hands over", "        if (!(await isLive())) throw new RunCancelled();\n        await db", "        await db", SUMMARY],
  ["summary: the finishing write is not conditional on the run", 'await (job.runId ? finishing.eq("run_id", job.runId) : finishing);', "await finishing;", SUMMARY],
  ["summary: a failure write is not conditional on the run", 'await (job.runId ? failing.eq("run_id", job.runId) : failing);', "await failing;", SUMMARY],
  ["summary: the claim is left processing when the run row cannot be written", 'status: "failed",\n        error_code: "generation_failed",', 'status: "processing",\n        error_code: "generation_failed",', SUMMARY],
  ["summary: a failed start carries no error code", 'error_code: "generation_failed",', 'error_code: null,', SUMMARY],
  ["summary: a run row that cannot be written is ignored", "if (runError || !runRow) {", "if (false) {", SUMMARY],
  ["summary: a failed start answers 200-ish instead of 500", 'return json({ error: "Could not start generation" }, 500);', 'return json({ status: "processing" }, 202);', SUMMARY],
  ["summary: there is no heartbeat write", /const setPhase = async \(([^)]*)\) => \{/, "const setPhase = async ($1) => {\n    return;", SUMMARY],
  ["summary: the heartbeat drops the pages it names", "update({ phase, phase_pages: phasePages })", "update({ phase })", SUMMARY],
  ["a lost claim to the attempt lock is a 500", "if (refusal) return json(refusal.body, refusal.status);", "", ["generate-quiz"]],
];

function run(dir, file = "glue") {
  const r = spawnSync(DENO, ["test", "--no-check", "--allow-all", `_testing/${file}.test.ts`], { cwd: join(dir, "supabase/functions"), encoding: "utf8", timeout: 240_000 });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  const plain = out.replace(/\x1b\[[0-9;]*m/g, "");
  const failed = [...plain.matchAll(/^(.*?) \.\.\. FAILED/gm)].map((m) => m[1]);
  return { code: r.status, failed, out };
}

function fresh() {
  const dir = mkdtempSync(join(tmpdir(), "glue-mut-"));
  cpSync(join(ROOT, "supabase/functions"), join(dir, "supabase/functions"), { recursive: true });
  cpSync(join(ROOT, "supabase/migrations"), join(dir, "supabase/migrations"), { recursive: true });
  return dir;
}

const base = fresh();
const b = run(base);
rmSync(base, { recursive: true, force: true });
if (b.code !== 0) {
  console.log("THE UNMUTATED COPY IS NOT GREEN. Nothing below would mean anything.\n" + b.out.split("\n").slice(-30).join("\n"));
  process.exit(1);
}
console.log("baseline green");

let survived = 0, caught = 0, skipped = 0;
for (const [name, find, replace, only] of M) {
  if (ONLY && !name.includes(ONLY)) continue;
  for (const fn of only ?? PAIR) {
    const dir = fresh();
    const file = join(dir, `supabase/functions/${fn}/index.ts`);
    const src = readFileSync(file, "utf8");
    const hit = typeof find === "string" ? src.split(find).length - 1 : (src.match(new RegExp(find.source, "g")) ?? []).length;
    if (hit !== 1) {
      console.log(`SKIP    ${fn}: ${name}  (found ${hit} times, need exactly 1)`);
      skipped++;
      rmSync(dir, { recursive: true, force: true });
      continue;
    }
    writeFileSync(file, typeof find === "string" ? src.replace(find, () => replace) : src.replace(find, replace));
    const r = run(dir, TESTS[fn]);
    rmSync(dir, { recursive: true, force: true });
    if (r.code !== 0 && r.failed.length === 0) {
      survived++;
      console.log(`CRASHED  ${fn}: ${name}  (exit ${r.code} but no test failed: a crash is not a catch here)`);
    } else if (r.code !== 0) {
      caught++;
      console.log(`caught  ${fn}: ${name}  (${r.failed.length} failing: ${r.failed.slice(0, 2).map((s) => s.slice(0, 60)).join(" | ")}${r.failed.length > 2 ? " | ..." : ""})`);
    } else {
      survived++;
      console.log(`SURVIVED ${fn}: ${name}`);
    }
  }
}
console.log(`\n${caught} caught, ${survived} survived, ${skipped} skipped`);
process.exit(survived || skipped ? 1 : 0);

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
const FNS = ["generate-quiz", "generate-flashcards"];
const ONLY = process.argv[2];

const IN = String.raw`\.in\("status", \["processing", "pending"\]\)`;
/** [name, find (string or RegExp), replace, which functions it applies to] */
const M = [
  ["no authorization check", 'if (!auth) return json({ error: "Missing Authorization header" }, 401);', ""],
  ["no ownership check (RLS result ignored)", 'if (!source) return json({ error: "Not found" }, 404);', ""],
  ["source readiness not checked", 'if (source.status !== "ready") {', "if (false) {"],
  ["capacity is not answered early", 'if (body.action === "capacity") return json({ capacity }, 200);', ""],
  ["refusals from the decision are ignored", 'if (decision.kind === "refuse") {', "if (false) {"],
  ["a lost claim is not reported as already_running", "return alreadyRunning(claimed.activityId);", 'return json({ error: "x" }, 500);'],
  ["the claim is not released when the run row cannot be written", 'await release(runError?.message ?? "Could not record the run");', ""],
  ["the claim is not released when the set row cannot be written", /await release\((quizError|setError)\.message\);/, ""],
  ["the run id is not linked to the activity", 'await db.from("activities").update({ run_id: runRow.id }).eq("id", activityId);', ""],
  ["the worker never runs", "async function run(job: Job) {", "async function run(job: Job) {\n  if (job) return;"],
  ["a user token can pose as a continuation", /auth === `Bearer \$\{Deno\.env\.get\("SUPABASE_SERVICE_ROLE_KEY"\)\}`/, "true"],
  ["a continuation's ids are not checked", /if \(!job\.sourceId \|\| [^)]*\) \{/, "if (false) {"],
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
  ["a lost claim to the attempt lock is a 500", "if (refusal) return json(refusal.body, refusal.status);", "", ["generate-quiz"]],
];

function run(dir) {
  const r = spawnSync(DENO, ["test", "--no-check", "--allow-all", "_testing/glue.test.ts"], { cwd: join(dir, "supabase/functions"), encoding: "utf8", timeout: 240_000 });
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
  for (const fn of only ?? FNS) {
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
    const r = run(dir);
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

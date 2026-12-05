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
const TESTS = { "generate-quiz": "glue", "generate-flashcards": "glue", "generate-summary": "summary", "extract-document": "extract", "transcribe-source": "transcribe", "ingest-text": "text", "ingest-link": "link" };
const SUMMARY = ["generate-summary"];
const EXTRACT = ["extract-document"];
const TRANSCRIBE = ["transcribe-source"];
const INGEST = ["ingest-text"];
const LINK = ["ingest-link"];
const ONLY = process.argv[2];
// SHARD=i/n runs every n-th (mutant, function) pair starting at i, so n processes together run each pair exactly once (the pass is sequential and
// slow: each pair is a full glue run). Each process copies to its own temp directory, so shards do not touch one another or the tree.
const [SHARD_I, SHARD_N] = (process.env.SHARD ?? "0/1").split("/").map(Number);
let pair = 0;

const IN = String.raw`\.in\("status", \["processing", "pending"\]\)`;
/** [name, find (string or RegExp), replace, which functions it applies to] */
/** Entries with no function list apply to the quiz and flashcards only (the pair they were written for). */
const PAIR = ["generate-quiz", "generate-flashcards"];
const M = [
  ["no authorization check", 'if (!auth) return json({ error: "Missing Authorization header" }, 401);', "", [...PAIR, ...SUMMARY, ...EXTRACT, ...TRANSCRIBE]],
  ["no ownership check (RLS result ignored)", 'if (!source) return json({ error: "Not found" }, 404);', "", [...PAIR, ...SUMMARY, ...EXTRACT, ...TRANSCRIBE]],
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
  ["extract: the source is not marked processing", 'status: "processing", error_code: null, error_message: null, extract_run_id: runId', 'error_code: null, error_message: null, extract_run_id: runId', EXTRACT],
  ["extract: the work is never started", "// Hand the work to the runtime and answer now.\n  EdgeRuntime.waitUntil(runBatch({ sourceId, runId }));", "", EXTRACT],
  ["extract: a missing file is not noticed", 'if (dlError || !file) return await failRun(job, "download_failed", dlError?.message ?? "File not found in storage.");', "", EXTRACT],
  ["extract: a PDF with no text is accepted", "if (!plain.some((t) => t.length > 0)) {", "if (false) {", EXTRACT],
  ["extract: empty pages get a row", ".filter((r) => r.text.length > 0);", ";", EXTRACT],
  ["extract: page numbers are off by one", "page: i + 1,", "page: i,", EXTRACT],
  // KNOWN EQUIVALENT, not run: removing the `.trim()` on a page's text changes nothing against unpdf 0.12.1, which already returns
  // trimmed text (a test with padded and whitespace-only pages passes with or without it). The trim is belt and braces TODAY;
  // an unpdf that stops normalising would turn the trimming test red, which is the dependency warning working.
  ["extract: a retry appends instead of replacing", 'await db.from("source_pages").delete().eq("source_id", job.sourceId);', "", EXTRACT],
  ["extract: an insert failure is ignored", 'if (error) return await failRun(job, "extract_failed", error.message);', "", EXTRACT],
  ["extract: a bookmark by bare page index is not understood", 'return typeof ref === "number" ? ref + 1 : null;', "return null;", EXTRACT],
  ["extract: a named destination is not looked up", 'typeof dest === "string" ? await pdf.getDestination(dest) : dest', "dest", EXTRACT],
  ["extract: a malformed outline fails the extraction", "    console.error(`extract-document: the outline could not be read: ${outlineNote}`);\n  }", "    throw new Error('outline');\n  }", EXTRACT],
  ["extract: the page count is not stored", "page_count: totalPages, outline,", "page_count: null, outline,", EXTRACT],
  ["extract: the outline is not stored", "page_count: totalPages, outline, error_code", "page_count: totalPages, error_code", EXTRACT],
  ["extract: a finished source is not marked ready", 'status: "ready", page_count', 'status: "processing", page_count', EXTRACT],
  ["extract: a failure is not marked failed", '.update({ status: "failed", error_code: code,', '.update({ status: "processing", error_code: code,', EXTRACT],
  ["extract: a failure loses its code", '.update({ status: "failed", error_code: code, error_message: message,', '.update({ status: "failed", error_message: message,', EXTRACT],
  ["extract: layout: the layout text is never used", "const rows = laid.texts", "const rows = plain", EXTRACT],
  ["extract: layout: the headings column is not written", "headings: laid.headings[i] }))", "headings: null }))", EXTRACT],
  ["extract: layout: the layout is not in the ready line", "outline: ${outlineNote}; ${laid.note}; finish", "outline: ${outlineNote}; finish", EXTRACT],
  ["extract: layout: bold is never looked up", "bold = f?.bold === true || BOLD_FONT.test(f?.name ?? \"\");", "bold = false;", EXTRACT],
  /* ------------------------------------------------------------------------------- extract-document across invocations (5 Dec 2026) */
  ["handover: a batch never stops (every page in one invocation)", "return pagesRead >= maxPages || elapsedMs >= budgetMs;", "return false;", EXTRACT, { file: "_shared/extract-job.ts", test: "extract-handover" }],
  ["handover: the page cap is ignored", "return pagesRead >= maxPages || elapsedMs >= budgetMs;", "return elapsedMs >= budgetMs;", EXTRACT, { file: "_shared/extract-job.ts", test: "extract-handover" }],
  ["handover: the time budget is ignored", "return pagesRead >= maxPages || elapsedMs >= budgetMs;", "return pagesRead >= maxPages;", EXTRACT, { file: "_shared/extract-job.ts", test: "node:_shared/extract-job.test.mjs" }],
  ["handover: a batch may read no page at all", "if (pagesRead < 1) return false;", "", EXTRACT, { file: "_shared/extract-job.ts", test: "node:_shared/extract-job.test.mjs" }],
  ["handover: a run alive inside the window is not refused", 'if (Number.isFinite(touched) && now - touched < windowMs) return { action: "refuse" };', "", EXTRACT, { file: "_shared/extract-job.ts", test: "extract-handover" }],
  ["handover: a dead run does not resume", "return { action: \"claim\", startAt: row.extract_cursor as number, resume: true };", "return { action: \"claim\", startAt: 1, resume: true };", EXTRACT, { file: "_shared/extract-job.ts", test: "extract-handover" }],
  ["handover: the claim filter ignores the window", "return `status.neq.processing,updated_at.lt.${cutoffIso}`;", "return `status.neq.processing,updated_at.lt.9999-01-01T00:00:00.000Z`;", EXTRACT, { file: "_shared/extract-job.ts", test: "node:_shared/extract-job.test.mjs" }],
  ["handover: the plain text drops the line ends", 'return items.map((i) => i.str + (i.hasEOL ? "\\n" : "")).join("");', 'return items.map((i) => i.str).join("");', EXTRACT, { file: "_shared/extract-job.ts", test: "extract-handover" }],
  ["handover: a request alive is not refused", 'if (plan.action === "refuse") return json({ status: "processing", already_running: true }, 202);', "", EXTRACT, { test: "extract-handover" }],
  ["handover: the claim is not conditional", ".or(claimFilter(cutoff))\n", "\n", EXTRACT, { test: "extract-handover" }],
  ["handover: a lost claim still starts a run", 'if (!claimed || claimed.length === 0) return json({ status: "processing", already_running: true }, 202);', "", EXTRACT, { test: "extract-handover" }],
  ["handover: a fresh start does not clear what was staged", "if (!plan.resume) {", "if (false) {", EXTRACT, { test: "extract-handover" }],
  ["handover: a resume clears what was staged", "if (!plan.resume) {", "if (true) {", EXTRACT, { test: "extract-handover" }],
  ["handover: a stale continuation is not noticed", 'if (row.extract_run_id !== job.runId) return console.log(`extract-document: run ${short(job.runId)} stopped, another run owns this source`);', "", EXTRACT, { test: "extract-handover" }],
  ["handover: a user token can pose as a continuation", 'body.internal === true && auth === `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`', "body.internal === true", EXTRACT, { test: "extract-handover" }],
  ["handover: the cursor does not move", "extract_cursor: n, page_count: total", "extract_cursor: from, page_count: total", EXTRACT, { test: "extract-handover" }],
  ["handover: the total is not recorded with the cursor", "extract_cursor: n, page_count: total", "extract_cursor: n", EXTRACT, { test: "extract-handover" }],
  ["handover: the cursor write is not conditional on the run", '.eq("extract_run_id", job.runId)\n      .select("id");\n    if (moveError)', '.select("id");\n    if (moveError)', EXTRACT, { test: "extract-handover" }],
  ["handover: a lost cursor write is not noticed", 'if (!moved || moved.length === 0) return console.log(`extract-document: run ${short(job.runId)} stopped, it no longer owns this source`);', "", EXTRACT, { test: "extract-handover" }],
  ["handover: staging is not an upsert (a repeated batch collides)", '.upsert(staged, { onConflict: "source_id,page" })', ".insert(staged)", EXTRACT, { test: "extract-handover" }],
  ["handover: the next invocation is never started", 'await selfInvoke("extract-document", { sourceId: job.sourceId, runId: job.runId });', "", EXTRACT, { test: "extract-handover" }],
  ["handover: a refused hand-over is ignored", 'await failRun(job, "extract_failed", `Could not continue extracting: ${e instanceof Error ? e.message : String(e)}`);', "", EXTRACT, { test: "extract-handover" }],
  ["handover: a failure is not conditional on the run", '.eq("id", job.sourceId)\n    .eq("extract_run_id", job.runId);\n  if (error) console.error(`extract-document: COULD NOT RECORD', '.eq("id", job.sourceId);\n  if (error) console.error(`extract-document: COULD NOT RECORD', EXTRACT, { test: "extract-handover" }],
  ["handover: a failure leaves the page count", "error_message: message, page_count: null,", "error_message: message,", EXTRACT, { test: "extract" }],
  ["handover: a failure leaves the run id", "page_count: null, extract_run_id: null, extract_cursor: null })", "page_count: null })", EXTRACT, { test: "extract-handover" }],
  ["handover: a failure leaves what was staged", 'const { error: stageError } = await db.from("source_page_items").delete().eq("source_id", job.sourceId);\n  if (stageError) console.error(`extract-document: could not clear the staged pages (${stageError.code ?? "error"}: ${stageError.message})`);\n}', "}", EXTRACT, { test: "extract-handover" }],
  ["handover: ready is not conditional on the run", '.eq("extract_run_id", job.runId)\n    .select("id");\n  if (readyError)', '.select("id");\n  if (readyError)', EXTRACT, { test: "extract-handover" }],
  ["handover: a lost ready write is not noticed", 'if (!ready || ready.length === 0) return console.log(`extract-document: run ${short(job.runId)} stopped at the end, it no longer owns this source`);', "", EXTRACT, { test: "extract-handover" }],
  ["handover: ready leaves the run id on the row", "error_message: null, extract_run_id: null, extract_cursor: null })\n    .eq(\"id\", job.sourceId)\n    .eq(\"extract_run_id\", job.runId)\n    .select(\"id\");\n  if (readyError)", "error_message: null })\n    .eq(\"id\", job.sourceId)\n    .eq(\"extract_run_id\", job.runId)\n    .select(\"id\");\n  if (readyError)", EXTRACT, { test: "extract-handover" }],
  ["handover: the staged pages are kept after ready", 'stopped at the end, it no longer owns this source`);\n  const { error: stageError } = await db.from("source_page_items").delete().eq("source_id", job.sourceId);', 'stopped at the end, it no longer owns this source`);\n  const stageError = null as { code?: string; message: string } | null;', EXTRACT, { test: "extract-handover" }],
  ["handover: a missing staged page is not noticed", 'for (let i = 0; i < totalPages; i++) if (!pages[i]) return await failRun(job, "extract_failed", `Staged page ${i + 1} is missing.`);', "", EXTRACT, { test: "extract-handover" }],
  ["handover: a deleted source is not noticed", "if (!row) return console.log(`extract-document: run ${short(job.runId)} stopped, the source is gone`);", "", EXTRACT, { test: "extract-handover" }],
  ["handover: the finish reads the wrong staged window", ".lt(\"page\", from + WRITE_CHUNK)", ".lt(\"page\", from + 1)", EXTRACT, { test: "extract-scale" }],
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
  /* --------------------------------------------------------------------------- transcribe-source only */
  ["transcribe: kind is not checked", "if (!isTimedMedia(source.kind)) return json(", "if (false) return json(", TRANSCRIBE],
  ["transcribe: a source with no file is accepted", "if (!source.storage_path && !source.transcribe_path) return json({ error: \"Source has no file\" }, 400);", "", TRANSCRIBE],
  ["transcribe: a ready source is transcribed again", "if (source.status === \"ready\") return json({ error: \"Source is already transcribed\" }, 409);", "", TRANSCRIBE],
  ["transcribe: the claimed size is not checked", "if (!source.transcribe_path && typeof source.size_bytes === \"number\" && source.size_bytes > MAX_AUDIO_BYTES) {", "if (false) {", TRANSCRIBE],
  ["transcribe: the cheap running check is gone", "if (prior && isRunning(prior, RUNNING_WINDOW_MS)) {", "if (false) {", TRANSCRIBE],
  ["transcribe: the claim's window is zero", "windowMs: RUNNING_WINDOW_MS,", "windowMs: 0,", TRANSCRIBE],
  ["transcribe: a refusal is not 409", "json({ error: \"already_running\", status: \"processing\", sourceId }, 409)", "json({ error: \"already_running\", status: \"processing\", sourceId }, 200)", TRANSCRIBE],
  ["transcribe: a lost insert is not reported as already running", "\"transcribe-source refused: first-run insert lost the race\",\n    );\n    return alreadyRunning();", "\"transcribe-source refused: first-run insert lost the race\",\n    );\n    return json({ error: \"x\" }, 500);", TRANSCRIBE],
  ["transcribe: the source is not marked processing", ".update({ status: \"processing\", error_code: null, error_message: null })\n    .eq(\"id\", sourceId);", ".update({ status: \"pending\", error_code: null, error_message: null })\n    .eq(\"id\", sourceId);", TRANSCRIBE],
  ["transcribe: a run row that cannot be written is ignored", "if (runError || !runRow) {", "if (false) {", TRANSCRIBE],
  ["transcribe: the claim is left processing when the run row cannot be written", ".update({ status: \"failed\", error_code: \"transcription_failed\", error_message: message, phase: null })", ".update({ status: \"processing\", error_code: \"transcription_failed\", error_message: message, phase: null })", TRANSCRIBE],
  ["transcribe: the run id is not linked to the transcript", "await db.from(\"transcripts\").update({ run_id: runRow.id }).eq(\"source_id\", sourceId);", "", TRANSCRIBE],
  ["transcribe: the pause is not cleared at the claim", "      paused_until: null,\n      model: GROQ_MODEL,", "      model: GROQ_MODEL,", TRANSCRIBE],
  ["transcribe: the start is not accepted with 202", "return json({ status: \"processing\", sourceId }, 202);", "return json({ status: \"processing\", sourceId }, 200);", TRANSCRIBE],
  ["transcribe: the worker never runs", "async function run(job: Job) {", "async function run(job: Job) {\n  if (job) return;", TRANSCRIBE],
  ["transcribe: the subject hint is not passed on", "subjectHint: source.subject_hint ?? null,", "subjectHint: null,", TRANSCRIBE],
  ["transcribe: the file-derived title is not remembered", "fileTitle: source.title,", "fileTitle: \"\",", TRANSCRIBE],
  ["transcribe: a missing Groq key is not noticed", "if (!groqKey) return fail(\"no_api_key\", \"GROQ_API_KEY is not set\");", "", TRANSCRIBE],
  ["transcribe: there is no heartbeat write", "const setPhase = async (phase: \"transcribing\" | \"titling\") => {", "const setPhase = async (phase: \"transcribing\" | \"titling\") => {\n    return;", TRANSCRIBE],
  ["transcribe: a heartbeat that landed nowhere is carried on from", ".select(\"source_id\");\n    if (!data || data.length === 0) throw new RunCancelled();\n  };", ".select(\"source_id\");\n  };", TRANSCRIBE],
  ["transcribe: a missing file is not noticed", "if (dlError || !file) return fail(", "if (false) return fail(", TRANSCRIBE],
  ["transcribe: an empty file is sent", "if (file.size === 0) return fail(\"download_failed\", \"The file is empty\");", "", TRANSCRIBE],
  ["transcribe: an unknown file type is sent", "if (!filename) return fail(\"unsupported_file\"", "if (false) return fail(\"unsupported_file\"", TRANSCRIBE],
  ["transcribe: no liveness check before the call", "if (!(await isLive())) throw new RunCancelled();\n        const form = new FormData();", "const form = new FormData();", TRANSCRIBE],
  ["transcribe: no liveness check after the call", "const bodyText = await res.text();\n        if (!(await isLive())) throw new RunCancelled();", "const bodyText = await res.text();", TRANSCRIBE],
  ["transcribe: liveness ignores which run this is", "data.run_id === job.runId &&", "", TRANSCRIBE],
  ["transcribe: liveness ignores the transcript's status", /\(data\.status === "processing" \|\| data\.status === "pending"\)/, "true", TRANSCRIBE],
  ["transcribe: the model is not Whisper turbo", "form.append(\"model\", GROQ_MODEL);", "form.append(\"model\", \"whisper-large-v3\");", TRANSCRIBE],
  ["transcribe: the format is not verbose_json", "form.append(\"response_format\", \"verbose_json\");", "form.append(\"response_format\", \"json\");", TRANSCRIBE],
  ["transcribe: segment timestamps are not asked for", "form.append(\"timestamp_granularities[]\", \"segment\");", "", TRANSCRIBE],
  ["transcribe: word timestamps are not asked for", "form.append(\"timestamp_granularities[]\", \"word\");", "", TRANSCRIBE],
  ["transcribe: the prompt is not sent", "if (prompt) form.append(\"prompt\", prompt);", "", TRANSCRIBE],
  ["transcribe: the key is not sent", "headers: { Authorization: `Bearer ${groqKey}` }", "headers: { Authorization: `Bearer x` }", TRANSCRIBE],
  ["transcribe: a short limit is never waited out", "if (decision.kind === \"pause\") return { kind: \"paused\", seconds: decision.seconds };", "return { kind: \"paused\", seconds: decision.seconds };", TRANSCRIBE],
  ["transcribe: retry-after is not read", "retryAfterS: parseRetryAfter(res.headers.get(\"retry-after\")),", "retryAfterS: null,", TRANSCRIBE],
  ["transcribe: a bad key is not told apart", "if (res.status === 401 || res.status === 403) {", "if (false) {", TRANSCRIBE],
  ["transcribe: a too-large body is not told apart", "if (res.status === 413) return", "if (false) return", TRANSCRIBE],
  ["transcribe: a rejected file is not told apart", "if (res.status === 400) return", "if (false) return", TRANSCRIBE],
  ["transcribe: an unreadable body loses its code", "code: \"transcription_unreadable\", message: \"The reply was not JSON\"", "code: \"x\", message: \"The reply was not JSON\"", TRANSCRIBE],
  ["transcribe: an unreadable transcript is accepted", "if (!transcript) return fail(\"transcription_unreadable\", \"The reply could not be read as a transcript\");", "", TRANSCRIBE],
  ["transcribe: silence is saved as a transcript", "if (!hasSpeech(transcript)) return fail(\"no_speech\", \"Grasp couldn't hear any speech in this file.\");", "", TRANSCRIBE],
  ["transcribe: a pause is not stored as paused", ".update({ status: \"paused\", phase: null, paused_until: until,", ".update({ status: \"processing\", phase: null, paused_until: until,", TRANSCRIBE],
  ["transcribe: the time to come back is not stored", "phase: null, paused_until: until,", "phase: null, paused_until: null,", TRANSCRIBE],
  ["transcribe: a pause is not conditional on the run", "error_code: \"rate_limited\", error_message: null })\n        .eq(\"source_id\", job.sourceId)\n        .eq(\"run_id\", job.runId)", "error_code: \"rate_limited\", error_message: null })\n        .eq(\"source_id\", job.sourceId)", TRANSCRIBE],
  ["transcribe: a pause is recorded on the run even when it did not land", "if (data && data.length > 0) {\n        await db.from(\"generation_runs\").update({ error_code: \"rate_limited\" })", "if (true) {\n        await db.from(\"generation_runs\").update({ error_code: \"rate_limited\" })", TRANSCRIBE],
  ["transcribe: the text is not saved", "full_text: transcript.text,", "full_text: \"\",", TRANSCRIBE],
  ["transcribe: the segments are not saved", "segments: transcript.segments,", "segments: [],", TRANSCRIBE],
  ["transcribe: the language is not saved", "language: transcript.language,", "language: null,", TRANSCRIBE],
  ["transcribe: the save is not conditional on the run", "phase: \"titling\",\n      })\n      .eq(\"source_id\", job.sourceId)\n      .eq(\"run_id\", job.runId)\n", "phase: \"titling\",\n      })\n      .eq(\"source_id\", job.sourceId)\n", TRANSCRIBE],
  ["transcribe: a save that landed nowhere is carried on from", "if (!saved || saved.length === 0) throw new RunCancelled();", "", TRANSCRIBE],
  ["transcribe: the finishing write is not conditional on the run", ".update({ status: \"ready\", phase: null, paused_until: null, error_code: null, error_message: null })\n      .eq(\"source_id\", job.sourceId)\n      .eq(\"run_id\", job.runId)", ".update({ status: \"ready\", phase: null, paused_until: null, error_code: null, error_message: null })\n      .eq(\"source_id\", job.sourceId)", TRANSCRIBE],
  ["transcribe: a finish that landed nowhere is carried on from", "if (!finished || finished.length === 0) throw new RunCancelled();", "", TRANSCRIBE],
  ["transcribe: the source is not marked ready", ".update({ status: \"ready\", duration_ms: transcript.durationMs,", ".update({ status: \"processing\", duration_ms: transcript.durationMs,", TRANSCRIBE],
  ["transcribe: the duration is not stored", "duration_ms: transcript.durationMs,", "duration_ms: null,", TRANSCRIBE],
  ["transcribe: the run's segment count is not recorded", "items_returned: transcript.segments.length,", "items_returned: 0,", TRANSCRIBE],
  ["transcribe: a failure write is not conditional on the run", "phase: null, paused_until: null })\n      .eq(\"source_id\", job.sourceId)\n      .eq(\"run_id\", job.runId)", "phase: null, paused_until: null })\n      .eq(\"source_id\", job.sourceId)", TRANSCRIBE],
  ["transcribe: a failure loses its code", "error_code: code, error_message: message.slice(0, 500), phase: null, paused_until: null })", "error_message: message.slice(0, 500), phase: null, paused_until: null })", TRANSCRIBE],
  ["transcribe: a failure is not recorded on the run", "await db.from(\"generation_runs\").update({ error_code: code }).eq(\"id\", job.runId);", "", TRANSCRIBE],
  ["transcribe: a failure does not fail the source", "    if (data && data.length > 0) {\n      await db\n        .from(\"sources\")", "    if (false) {\n      await db\n        .from(\"sources\")", TRANSCRIBE],
  ["transcribe: a failure fails the source even when it did not land", "    if (data && data.length > 0) {\n      await db\n        .from(\"sources\")", "    if (true) {\n      await db\n        .from(\"sources\")", TRANSCRIBE],
  ["transcribe: a title is asked for a short transcript", "if (!worthTitling(text)) return;", "", TRANSCRIBE],
  ["transcribe: a title is attempted without a key", "if (!anthropicKey) {\n      console.log(\"transcribe-source: no ANTHROPIC_API_KEY; the title", "if (false) {\n      console.log(\"transcribe-source: no ANTHROPIC_API_KEY; the title", TRANSCRIBE],
  ["transcribe: no heartbeat before the title", "await setPhase(\"titling\");\n      if (!(await live())) throw new RunCancelled();\n      const reply = await callClaude(anthropicKey, titleSystemPrompt()", "if (!(await live())) throw new RunCancelled();\n      const reply = await callClaude(anthropicKey, titleSystemPrompt()", TRANSCRIBE],
  ["transcribe: no liveness check before the title", "if (!(await live())) throw new RunCancelled();\n      const reply = await callClaude(anthropicKey, titleSystemPrompt()", "const reply = await callClaude(anthropicKey, titleSystemPrompt()", TRANSCRIBE],
  ["transcribe: no liveness check after the title", "MAX_TITLE_TOKENS);\n      if (!(await live())) throw new RunCancelled();", "MAX_TITLE_TOKENS);", TRANSCRIBE],
  ["transcribe: a truncated title is used", "const title = reply.truncated ? null : cleanTitle(reply.text);", "const title = cleanTitle(reply.text);", TRANSCRIBE],
  ["transcribe: a title overwrites a name someone set", ".update({ title }).eq(\"id\", j.sourceId).eq(\"title\", j.fileTitle);", ".update({ title }).eq(\"id\", j.sourceId);", TRANSCRIBE],
  ["transcribe: a title is never written", "await db.from(\"sources\").update({ title }).eq(\"id\", j.sourceId).eq(\"title\", j.fileTitle);", "", TRANSCRIBE],
  ["transcribe: chapters are asked for a short transcript", "if (!worthChaptering(segments)) return record(\"skipped_too_short\");", "", TRANSCRIBE],
  ["transcribe: chapters are attempted without a key", "if (!anthropicKey) return record(\"skipped_no_key\");", "", TRANSCRIBE],
  ["transcribe: no liveness check before chapters", "if (!(await live())) throw new RunCancelled();\n      const reply = await callClaudeDetailed(", "const reply = await callClaudeDetailed(", TRANSCRIBE],
  ["transcribe: no liveness check after chapters", "user, ceiling);\n      if (!(await live())) throw new RunCancelled();", "user, ceiling);", TRANSCRIBE],
  ["transcribe: a truncated chapters reply is used", "if (reply.truncated) return { ok: false, outcome: \"rejected_truncated\", reason: null, detail: used, text: reply.text };", "", TRANSCRIBE],
  ["transcribe: chapters are not validated against the segments", "const checked = inspectChapters(parsed, segments);", "const checked = { chapters: ((parsed as { chapters?: never[] } | null)?.chapters ?? null) as never, reason: null, detail: null };", TRANSCRIBE],
  ["transcribe: chapters are written by a run that is not the live one", ".update({ chapters: checked.chapters })\n        .eq(\"source_id\", j.sourceId)\n        .eq(\"run_id\", j.runId)", ".update({ chapters: checked.chapters })\n        .eq(\"source_id\", j.sourceId)", TRANSCRIBE],
  ["transcribe: a chapters write that landed nowhere is ignored", "if (!data || data.length === 0) throw new RunCancelled();\n      await record(", "await record(", TRANSCRIBE],
  ["transcribe: a failing chapters step fails the run", "if (e instanceof RunCancelled) throw e;\n      console.error(`transcribe-source: chapters", "throw e;\n      console.error(`transcribe-source: chapters", TRANSCRIBE],
  ["transcribe: chapters are never asked for", "    await titleStep(job, transcript.text, isLive);\n    await chaptersStep(job, transcript.segments, isLive);", "    await titleStep(job, transcript.text, isLive);", TRANSCRIBE],
  ["transcribe: a failing title fails the run", "if (e instanceof RunCancelled) throw e;\n      console.error(`transcribe-source: title step", "throw e;\n      console.error(`transcribe-source: title step", TRANSCRIBE],
  ["transcribe: a cancelled run is swallowed by the title step", "if (e instanceof RunCancelled) throw e;\n      console.error(`transcribe-source: title step", "console.error(`transcribe-source: title step", TRANSCRIBE],

  // ---- a recording's summary: the seam in index.ts, the adapter, and the units (28 Oct slice four, part one) ----
  ["recording: a recording's run is not wrapped", "const db = job.recording ? recordingDb(rawDb, await loadRecordingUnits(rawDb, job.sourceId, job.range ?? null)) : job.parts ? partsDb(rawDb) : rawDb;", "const db = job.parts ? partsDb(rawDb) : rawDb;", SUMMARY, { test: "recording" }],
  ["recording: an audio source does not start a recording's run", '...(isTimedMedia(source.kind) ? { recording: true, range } : {}),', "", SUMMARY, { test: "recording" }],
  ["recording: a document is wrapped as a recording", "const db = job.recording ?", "const db = true ?", SUMMARY, { test: "summary" }],
  ["recording: source_pages is read from the table", 'if (table === "source_pages") return unitPagesQuery(units);', "", SUMMARY, { file: "_shared/transcript-store.ts", test: "recording" }],
  ["recording: sections are stored with their unit number", "out.sections = sectionsToTimes(units, kept);", "out.sections = kept;", SUMMARY, { file: "_shared/transcript-store.ts", test: "recording" }],
  ["recording: stored times are not turned back into units for the glue", "sections: sectionsToUnits(units, (data as Row).sections)", "sections: (data as Row).sections", SUMMARY, { file: "_shared/transcript-store.ts", test: "recording" }],
  ["recording: phase_pages carries unit numbers", 'if ("phase_pages" in out && !keepPhasePages) out.phase_pages = null;', "", SUMMARY, { file: "_shared/transcript-store.ts", test: "recording" }],
  ["recording: the gap message names pages", "out.error_message = `Parts not covered: ${describeUnitTimes(units, numbers)}`;", "", SUMMARY, { file: "_shared/transcript-store.ts", test: "recording" }],
  ["recording: an unknown unit is stored as it is", "throw new Error(`A section cited unit ${String(s?.cite?.page)}, which is not a unit of this recording`);", "return s;", SUMMARY, { file: "_shared/transcript-store.ts", test: "node:_shared/transcript-units.test.mjs" }],
  ["recording: a segment can be split across units", "if (open && seg.end_ms - open.start_ms <= windowMs) {", "if (open && seg.start_ms - open.start_ms <= windowMs) {", SUMMARY, { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-units.test.mjs" }],
  ["recording: a unit is numbered from 0", "n: i + 1,", "n: i,", SUMMARY, { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-units.test.mjs" }],
  ["recording: times are not clamped to the recording's length", "end_ms: duration === null ? s.end_ms : Math.min(s.end_ms, duration),", "end_ms: s.end_ms,", SUMMARY, { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-units.test.mjs" }],
  ["recording: a segment past the end of the recording is kept", ".filter((s) => duration === null || s.start_ms < duration)", "", SUMMARY, { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-units.test.mjs" }],
  ["recording: a stub tail is left as a unit", "if (last && before && last.end_ms - last.start_ms < TRANSCRIPT_UNIT_MIN_TAIL_MS) {", "if (false) {", SUMMARY, { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-units.test.mjs" }],
  ["recording: segments are cut in the order given, not by time", ".sort((a, b) => a.s.start_ms - b.s.start_ms || a.i - b.i)", "", SUMMARY, { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-units.test.mjs" }],
  ["recording: a segment with no words becomes part of a unit", "text.trim().length > 0 &&", "", SUMMARY, { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-units.test.mjs" }],
  ["recording: a stored range is mapped back by nothing", "const holding = units.find((u) => start >= u.start_ms && start < u.end_ms);", "const holding = undefined;", SUMMARY, { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-units.test.mjs" }],

  // ---- a recording's quiz: the seam in generate-quiz/index.ts and the adapter's quiz tables (6 Nov, slice four part two) ----
  ["recording quiz: a recording's run is not wrapped", "const db = job.recording\n    ? recordingDb(rawDb, await loadRecordingUnits(rawDb, job.sourceId, job.range ?? null), { keepPhasePages: true })\n    : job.parts\n      ? partsDb(rawDb)\n      : rawDb;", "const db = job.parts ? partsDb(rawDb) : rawDb;", ["generate-quiz"], { test: "recording-quiz" }],
  ["recording quiz: an audio source does not start a recording's run", "...(recording ? { recording: true, range } : {}),", "", ["generate-quiz"], { test: "recording-quiz" }],
  ["recording quiz: capacity is counted from the table, not the units", "recording ? recordingDb(db, await loadRecordingUnits(db, sourceId, range), { keepPhasePages: true }) : db,", "db,", ["generate-quiz"], { test: "recording-quiz" }],
  ["recording quiz: a section scope is accepted for a recording", 'if (recording && scope.kind !== "document") return json({ error: "scope must be document for a recording" }, 400);', "", ["generate-quiz"], { test: "recording-quiz" }],
  ["recording quiz: a document's run is wrapped as a recording", "const db = job.recording\n", "const db = true\n", ["generate-quiz"], { test: "glue" }],
  ["recording quiz: question cites are stored as units", 'if (table === "quiz_questions" && "cite" in v) {', "if (false) {", ["generate-quiz"], { file: "_shared/transcript-store.ts", test: "recording-quiz" }],
  ["recording quiz: the quiz tables are not translated at all", "\"quiz_questions\", \"quiz_rejections\", \"flashcards\", \"flashcard_rejections\"]", "\"flashcards\", \"flashcard_rejections\"]", ["generate-quiz"], { file: "_shared/transcript-store.ts", test: "recording-quiz" }],
  ["recording quiz: a rejection keeps its unit number", "(table === \"quiz_rejections\" || table === \"flashcard_rejections\") && \"chunk_page\" in v", "table === \"flashcard_rejections\" && \"chunk_page\" in v", ["generate-quiz"], { file: "_shared/transcript-store.ts", test: "recording-quiz" }],
  ["recording quiz: a question that names a page is stored", "named a page number for a recording; not stored`);\n      return !bad;", "named a page number for a recording; not stored`);\n      return true;", ["generate-quiz"], { file: "_shared/transcript-store.ts", test: "recording-quiz" }],
  ["recording quiz: the page-number check never matches", "const PAGE_NUMBER = /\\bpages?\\b", "const PAGE_NUMBER = /(?!)\\bpages?\\b", ["generate-quiz"], { file: "_shared/transcript-store.ts", test: "recording-quiz" }],
  ["recording quiz: the quiz's question numbers are dropped as if they were units", 'if ("phase_pages" in out && !keepPhasePages) out.phase_pages = null;', 'if ("phase_pages" in out) out.phase_pages = null;', ["generate-quiz"], { file: "_shared/transcript-store.ts", test: "recording-quiz" }],
  ["recording quiz: the stored prose is not checked, only the options", "return [q.stem, q.explanation, ...options].some(", "return [...options].some(", ["generate-quiz"], { file: "_shared/transcript-store.ts", test: "recording-quiz" }],
  ["recording quiz: a write whose every row was refused is still sent", "if (Array.isArray(args[0]) && args[0].length > 0 && Array.isArray(mapped[0]) && mapped[0].length === 0) {", "if (false) {", ["generate-quiz"], { file: "_shared/transcript-store.ts", test: "recording-quiz" }],

  // ---- chapters: why it failed, snapping, the ceiling (7 Nov 2026) ----
  ["chapters: the ceiling is the old flat figure again", "const ceiling = chapterTokenCeiling(units);", "const ceiling = 4000;", TRANSCRIBE],
  ["chapters: the ceiling is counted from nothing", "const units = buildTranscriptUnits(segments).length;", "const units = 0;", TRANSCRIBE],
  ["chapters: the outcome is never recorded", "await db.from(\"generation_runs\").update({ chapters_outcome: outcome, chapters_detail: detail }).eq(\"id\", job.runId);", "", TRANSCRIBE],
  ["chapters: a recorded outcome carries the reason's words, not its code", "outcome: `rejected_${checked.reason}`", "outcome: `rejected`", TRANSCRIBE],
  ["chapters: a truncated reply is called unusable", "outcome: \"rejected_truncated\", reason: null", "outcome: \"rejected_unparseable\", reason: null", TRANSCRIBE],
  ["chapters: a failed call is not recorded", 'await record("failed_call");', "", TRANSCRIBE],
  // ---- chapters: the model names lines, the times are ours (8 Nov 2026) ----
  ["chapters: the model's line number is stored as the time", "out.push({ title, start_ms: segments[first - 1].start_ms, end_ms: segments[last - 1].end_ms, description });", "out.push({ title, start_ms: first, end_ms: last, description });", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: a chapter starts at the END of its first line", "start_ms: segments[first - 1].start_ms", "start_ms: segments[first - 1].end_ms", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: a chapter ends at the START of its last line", "end_ms: segments[last - 1].end_ms", "end_ms: segments[last - 1].start_ms", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the first line may be past the end", "first < 1 || first > lines || last < 1 || last > lines", "first < 1 || last < 1 || last > lines", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the last line may be past the end", "first < 1 || first > lines || last < 1 || last > lines", "first < 1 || first > lines || last < 1", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: line zero is a line", "first < 1 || first > lines || last < 1 || last > lines", "first < 0 || first > lines || last < 1 || last > lines", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: a last line before the first is accepted", "if (last < first) return refuse(\"first_after_last\"", "if (false) return refuse(\"first_after_last\"", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: a reversal is not noticed", "if (first < previousFirst) return refuse(\"out_of_order\"", "if (false) return refuse(\"out_of_order\"", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: sharing a line is not an overlap", "if (first <= previousLast) return refuse(\"overlapping\"", "if (first < previousLast) return refuse(\"overlapping\"", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: overlap is never noticed", "if (first <= previousLast) return refuse(\"overlapping\"", "if (false) return refuse(\"overlapping\"", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: a fractional line number is accepted", "(v: unknown): v is number => Number.isInteger(v)", "(v: unknown): v is number => typeof v === \"number\"", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: a line number as a string is accepted", "(v: unknown): v is number => Number.isInteger(v)", "(v: unknown): v is number => Number.isInteger(Number(v))", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the model is shown the times", "`[${i + 1}] ${s.text}`", "`[${i + 1}] [${(s as unknown as { start_ms: number }).start_ms}] ${s.text}`", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: lines are numbered from zero", "`[${i + 1}] ${s.text}`", "`[${i}] ${s.text}`", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the model is not told never to write a time", "- first_line and last_line are line numbers, whole numbers taken from the brackets. Never write a time.", "- first_line and last_line are line numbers, whole numbers taken from the brackets.", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the retry advice for a bad line is dropped", "Use only the numbers in the brackets.", "Try again.", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the ceiling has no cap", "return Math.min(CHAPTER_TOKENS_CAP, Math.max(", "return Math.min(Infinity, Math.max(", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: a short recording's ceiling drops below the old figure", "Math.max(MAX_CHAPTER_TOKENS, CHAPTER_TOKENS_BASE + CHAPTER_TOKENS_PER_UNIT * n)", "(CHAPTER_TOKENS_BASE + CHAPTER_TOKENS_PER_UNIT * n)", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],

  // ---- the noun sweep, a short file's counts, and the summary's page-wording guard (7 Nov 2026) ----
  ["summary guard: a section naming a page is stored", 'const bad = s && typeof s === "object" && sectionNamesAPageNumber(s);', "const bad = false;", SUMMARY, { file: "_shared/transcript-store.ts", test: "recording" }],
  ["summary guard: an overview naming a page is stored", 'if (typeof out.overview === "string" && PAGE_NUMBER.test(out.overview)) {', "if (false) {", SUMMARY, { file: "_shared/transcript-store.ts", test: "recording" }],
  ["summary guard: the heading is not checked", "return [s.heading, s.body].some(", "return [s.body].some(", SUMMARY, { file: "_shared/transcript-store.ts", test: "recording" }],
  ["summary guard: a page counts as covered whether or not its section was stored", "for (const section of accepted) if (stored.has(section.cite.page)) covered.add(section.cite.page);", "for (const section of accepted) covered.add(section.cite.page);", SUMMARY, { test: "recording" }],
  ["summary guard: nothing counts as covered after a sweep", "for (const section of accepted) if (stored.has(section.cite.page)) covered.add(section.cite.page);", "for (const section of accepted) if (false) covered.add(section.cite.page);", SUMMARY, { test: "recording" }],
  ["short count: any count below five is accepted", "count < COUNTS[0] && count === a.capacity;", "count < COUNTS[0];", ["generate-quiz"], { file: "_shared/quiz-request.ts", test: "recording-quiz" }],
  ["short count: a count of the capacity is accepted at any size", "count >= 1 && count < COUNTS[0] && count === a.capacity;", "count >= 1 && count === a.capacity;", ["generate-quiz"], { file: "_shared/quiz-request.ts", test: "recording-quiz" }],
  ["short count: none can be asked for none", "const whatItCanCarry = Number.isInteger(count) && count >= 1 &&", "const whatItCanCarry = Number.isInteger(count) && count >= 0 &&", ["generate-quiz"], { file: "_shared/quiz-request.ts", test: "recording-quiz" }],
  ["short count: the offer is never accepted", "&& !whatItCanCarry) {", "&& true) {", ["generate-quiz"], { file: "_shared/quiz-request.ts", test: "recording-quiz" }],
  ["chapters: the chapter count has no ceiling", "Math.min(CHAPTERS_CEILING, Math.max(CHAPTERS_MOST_FLOOR, Math.floor(minutes / CHAPTER_MINUTES_PER_CHAPTER_MOST)))", "Math.max(CHAPTERS_MOST_FLOOR, Math.floor(minutes / CHAPTER_MINUTES_PER_CHAPTER_MOST))", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the most chapters has no floor", "Math.min(CHAPTERS_CEILING, Math.max(CHAPTERS_MOST_FLOOR, Math.floor(minutes / CHAPTER_MINUTES_PER_CHAPTER_MOST)))", "Math.min(CHAPTERS_CEILING, Math.floor(minutes / CHAPTER_MINUTES_PER_CHAPTER_MOST))", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the fewest chapters has no floor", "Math.min(most, Math.max(CHAPTERS_FEWEST_FLOOR, Math.ceil(minutes / CHAPTER_MINUTES_PER_CHAPTER_FEWEST)))", "Math.min(most, Math.ceil(minutes / CHAPTER_MINUTES_PER_CHAPTER_FEWEST))", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: one chapter per minute is the most", "export const CHAPTER_MINUTES_PER_CHAPTER_MOST = 3;", "export const CHAPTER_MINUTES_PER_CHAPTER_MOST = 1;", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: one chapter per two minutes is the fewest", "export const CHAPTER_MINUTES_PER_CHAPTER_FEWEST = 5;", "export const CHAPTER_MINUTES_PER_CHAPTER_FEWEST = 2;", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["chapters: the model is not told how many to write", 'chaptersSystemPrompt("audio", range)', 'chaptersSystemPrompt("audio")', TRANSCRIBE],
  ["chapters: the count is asked from nothing", "first && last ? last.end_ms - first.start_ms : 0", "0", TRANSCRIBE],
  ["chapters: the ask is not recorded", "units=${units} asked=${range.fewest}-${range.most}", "units=${units}", TRANSCRIBE],
  ["retry: a wrong shape records values", "known = entries.filter(([k]) => KNOWN_FIELD_NAMES.has(k)).map(([k, v]) => `${k}:${typeOf(v)}`);", "known = entries.filter(([k]) => KNOWN_FIELD_NAMES.has(k)).map(([k, v]) => `${k}:${String(v)}`);", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["retry: a wrong shape records every field name", "const known = entries.filter(([k]) => KNOWN_FIELD_NAMES.has(k))", "const known = entries", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["retry: the echo of the model's own reply is unbounded", ".slice(0, CHAPTERS_RETRY_ECHO_MAX_CHARS)", "", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["retry: the retry does not say the rule", "Why it was refused (${reason}${detail ? `; ${detail}` : \"\"}): ${advice}", "Why it was refused: ${advice}", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["retry: the retry does not carry the model's reply", "Your previous reply:\n${previousReply", "Your previous reply:\n${\"\"", TRANSCRIBE, { file: "_shared/transcription.ts", test: "node:_shared/transcription.test.mjs" }],
  ["retry: no retry is made", "if (!result.ok && result.reason !== null) {", "if (false) {", TRANSCRIBE],
  ["retry: a cut-off reply is retried", "if (!result.ok && result.reason !== null) {", "if (!result.ok) {", TRANSCRIBE],
  ["retry: the retry is a plain re-ask", "chaptersRetryInput(input, result.text, result.reason, result.detail)", "input", TRANSCRIBE],
  ["retry: the retry is not recorded", "const prefix = first ? `retry=${retried} first=${first.outcome} [${first.detail}] ` : \"\";", "const prefix = \"\";", TRANSCRIBE],
  ["retry: the second outcome hides the first's reason", "retried === \"call_failed\" ? first!.outcome : result.outcome", "first!.outcome", TRANSCRIBE],
  ["retry: a cancelled run is swallowed by the retry", "if (e instanceof RunCancelled) throw e;\n          // The retry could not be made", "// The retry could not be made", TRANSCRIBE],
  ["retry: a failed retry call overwrites the first rejection", "record(retried === \"call_failed\" ? first!.outcome : result.outcome,", "record(retried === \"call_failed\" ? \"failed_call\" : result.outcome,", TRANSCRIBE],
  ["retry: the retry writes no heartbeat", "await setPhase(\"titling\");\n        try {\n          const second", "try {\n          const second", TRANSCRIBE],
  ["retry: the retry has its own ceiling", "callClaudeDetailed(anthropicKey, chaptersSystemPrompt(\"audio\", range), user, ceiling)", "callClaudeDetailed(anthropicKey, chaptersSystemPrompt(\"audio\", range), user, 4000)", TRANSCRIBE],
  ["flashcards recording: a timed deck's run is not wrapped", "const db = job.recording\n    ? recordingDb(rawDb, await loadRecordingUnits(rawDb, job.sourceId, job.range ?? null), { keepPhasePages: true })\n    : job.parts\n      ? partsDb(rawDb)\n      : rawDb;\n  const store = supabaseFlashcardStore(db, job);", "const db = job.parts ? partsDb(rawDb) : rawDb;\n  const store = supabaseFlashcardStore(db, job);", ["generate-flashcards"], { test: "recording-flashcards" }],
  ["flashcards recording: an audio source does not start a timed deck's run", "...(recording ? { recording: true, range } : {}),", "", ["generate-flashcards"], { test: "recording-flashcards" }],
  ["flashcards recording: capacity is counted from the table, not the units", "recording ? recordingDb(db, await loadRecordingUnits(db, sourceId, range), { keepPhasePages: true }) : db,", "db,", ["generate-flashcards"], { test: "recording-flashcards" }],
  ["flashcards recording: a section scope is accepted for timed media", "if (recording && scope.kind !== \"document\") return json({ error: \"scope must be document for timed media\" }, 400);", "", ["generate-flashcards"], { test: "recording-flashcards" }],
  ["flashcards recording: a document's deck is wrapped as timed media", "const db = job.recording\n    ? recordingDb(rawDb,", "const db = true\n    ? recordingDb(rawDb,", ["generate-flashcards"], { test: "glue" }],
  ["flashcards recording: card citations are stored as units", "if (table === \"flashcards\" && \"page\" in v) {", "if (false) {", ["generate-flashcards"], { file: "_shared/transcript-store.ts", test: "recording-flashcards" }],
  ["flashcards recording: the flashcard tables are not translated", "\"quiz_rejections\", \"flashcards\", \"flashcard_rejections\"]", "\"quiz_rejections\"]", ["generate-flashcards"], { file: "_shared/transcript-store.ts", test: "recording-flashcards" }],
  ["flashcards recording: a card keeps its page beside its times", "return { ...(v as Row), page: null, start_ms: range.start_ms, end_ms: range.end_ms };", "return { ...(v as Row), start_ms: range.start_ms, end_ms: range.end_ms };", ["generate-flashcards"], { file: "_shared/transcript-store.ts", test: "recording-flashcards" }],
  ["flashcards recording: a deck's rejection keeps its unit number", "(table === \"quiz_rejections\" || table === \"flashcard_rejections\") && \"chunk_page\" in v", "table === \"quiz_rejections\" && \"chunk_page\" in v", ["generate-flashcards"], { file: "_shared/transcript-store.ts", test: "recording-flashcards" }],
  ["flashcards recording: a card that names a page is stored", "not stored`);\n      return !bad;\n    });\n  }\n  return [rows, ...rest];", "not stored`);\n      return true;\n    });\n  }\n  return [rows, ...rest];", ["generate-flashcards"], { file: "_shared/transcript-store.ts", test: "recording-flashcards" }],
  ["flashcards recording: a card's question is not checked for a page", "return [c.question, c.answer, c.explanation].some(", "return [c.answer, c.explanation].some(", ["generate-flashcards"], { file: "_shared/transcript-store.ts", test: "recording-flashcards" }],
  ["flashcards recording: a card's explanation is not checked for a page", "return [c.question, c.answer, c.explanation].some(", "return [c.question, c.answer].some(", ["generate-flashcards"], { file: "_shared/transcript-store.ts", test: "recording-flashcards" }],
  ["flashcards recording: any count below five is accepted", "count < COUNTS[0] && count === a.capacity;", "count < COUNTS[0];", ["generate-flashcards"], { file: "_shared/flashcard-request.ts", test: "recording-flashcards" }],
  ["flashcards recording: a count of the capacity is accepted at any size", "count >= 1 && count < COUNTS[0] && count === a.capacity;", "count >= 1 && count === a.capacity;", ["generate-flashcards"], { file: "_shared/flashcard-request.ts", test: "recording-flashcards" }],
  ["flashcards recording: none can be asked for none", "const whatItCanCarry = Number.isInteger(count) && count >= 1 &&", "const whatItCanCarry = Number.isInteger(count) && count >= 0 &&", ["generate-flashcards"], { file: "_shared/flashcard-request.ts", test: "recording-flashcards" }],
  ["flashcards recording: the short-count offer is never accepted", "&& !whatItCanCarry) {", "&& true) {", ["generate-flashcards"], { file: "_shared/flashcard-request.ts", test: "recording-flashcards" }],
  // ---- trim part two: a range scopes generation (10 Nov 2026) ----
  ["range: no slack at the edges", "export const RANGE_SLACK_MS = 1500;", "export const RANGE_SLACK_MS = 0;", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-range.test.mjs" }],
  ["range: a huge slack", "export const RANGE_SLACK_MS = 1500;", "export const RANGE_SLACK_MS = 60_000;", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-range.test.mjs" }],
  ["range: the start edge is not checked", "seg.start_ms >= scope.startMs - RANGE_SLACK_MS && seg.end_ms", "seg.end_ms", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-range.test.mjs" }],
  ["range: the end edge is not checked", "&& seg.end_ms <= scope.endMs + RANGE_SLACK_MS;", ";", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-range.test.mjs" }],
  ["range: any overlap is in", "return seg.start_ms >= scope.startMs - RANGE_SLACK_MS && seg.end_ms <= scope.endMs + RANGE_SLACK_MS;", "return seg.end_ms > scope.startMs && seg.start_ms < scope.endMs;", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-range.test.mjs" }],
  ["range: the filter is never applied", "    .filter((s) => inScope(s, opts.range ?? null))\n", "", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-range.test.mjs" }],
  ["range: an inverted pair is a range", "Number.isInteger(end) && start >= 0 && end > start", "Number.isInteger(end) && start >= 0", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-range.test.mjs" }],
  ["range: no scope equals any scope", "a === null || b === null ? a === b : a.startMs", "a === null || b === null ? true : a.startMs", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "node:_shared/transcript-range.test.mjs" }],
  ["range: the loader ignores the range", "{ durationMs: source?.duration_ms, range }", "{ durationMs: source?.duration_ms }", ["generate-summary"], {'file': '_shared/transcript-store.ts', 'test': 'recording-range'}],
  ["range: summary does not read the range from the source", ".select(\"id, user_id, status, kind, has_parts, range_start_ms, range_end_ms\")", ".select(\"id, user_id, status, kind, has_parts\")", ["generate-summary"], { test: "recording-range" }],
  ["range: summary's job does not carry the range", "{ recording: true, range }", "{ recording: true }", ["generate-summary"], { test: "recording-range" }],
  ["range: summary's run ignores the job's range", "loadRecordingUnits(rawDb, job.sourceId, job.range ?? null)", "loadRecordingUnits(rawDb, job.sourceId)", ["generate-summary"], { test: "recording-range" }],
  ["range: summary's handover drops the range", "{ ...job, cursor, batchSize: workingSize }", "{ ...job, range: undefined, cursor, batchSize: workingSize }", ["generate-summary"], { test: "recording-range" }],
  ["range: summary resumes into another cut", "    prior.resume_cursor >= 0 &&\n    sameScope(scopeFromColumns(prior.scope_start_ms, prior.scope_end_ms), range);", "    prior.resume_cursor >= 0;", ["generate-summary"], { test: "recording-range" }],
  ["range: summary does not record its scope", "    scope_start_ms: range?.startMs ?? null,\n    scope_end_ms: range?.endMs ?? null,\n", "", ["generate-summary"], { test: "recording-range" }],
  ["range: summary does not read the prior scope", ".select(\"id, status, resume_cursor, progress_total, updated_at, scope_start_ms, scope_end_ms\")", ".select(\"id, status, resume_cursor, progress_total, updated_at\")", ["generate-summary"], { test: "recording-range" }],
  ["range: quiz does not read the range from the source", ".select(\"id, user_id, status, page_count, kind, has_parts, range_start_ms, range_end_ms\")", ".select(\"id, user_id, status, page_count, kind, has_parts\")", ["generate-quiz"], { test: "recording-range" }],
  ["range: quiz capacity ignores the range", "await loadRecordingUnits(db, sourceId, range)", "await loadRecordingUnits(db, sourceId)", ["generate-quiz"], { test: "recording-range" }],
  ["range: quiz's run ignores the job's range", "loadRecordingUnits(rawDb, job.sourceId, job.range ?? null)", "loadRecordingUnits(rawDb, job.sourceId)", ["generate-quiz"], { test: "recording-range" }],
  ["range: quiz's job does not carry the range", "{ recording: true, range }", "{ recording: true }", ["generate-quiz"], { test: "recording-range" }],
  ["range: quiz resumes into another cut", "    if (!sameScope(scopeFromColumns(prior?.scope_start_ms, prior?.scope_end_ms), range)) return json({ error: \"range_changed\" }, 409);\n", "", ["generate-quiz"], { test: "recording-range" }],
  ["range: quiz does not record its scope", "      scope_start_ms: range?.startMs ?? null,\n      scope_end_ms: range?.endMs ?? null,\n", "", ["generate-quiz"], { test: "recording-range" }],
  ["range: flashcards does not read the range from the source", ".select(\"id, user_id, status, page_count, kind, has_parts, range_start_ms, range_end_ms\")", ".select(\"id, user_id, status, page_count, kind, has_parts\")", ["generate-flashcards"], { test: "recording-range" }],
  ["range: flashcards capacity ignores the range", "await loadRecordingUnits(db, sourceId, range)", "await loadRecordingUnits(db, sourceId)", ["generate-flashcards"], { test: "recording-range" }],
  ["range: flashcards's run ignores the job's range", "loadRecordingUnits(rawDb, job.sourceId, job.range ?? null)", "loadRecordingUnits(rawDb, job.sourceId)", ["generate-flashcards"], { test: "recording-range" }],
  ["range: flashcards's job does not carry the range", "{ recording: true, range }", "{ recording: true }", ["generate-flashcards"], { test: "recording-range" }],
  ["range: flashcards resumes into another cut", "    if (!sameScope(scopeFromColumns(prior?.scope_start_ms, prior?.scope_end_ms), range)) return json({ error: \"range_changed\" }, 409);\n", "", ["generate-flashcards"], { test: "recording-range" }],
  ["range: flashcards does not record its scope", "      scope_start_ms: range?.startMs ?? null,\n      scope_end_ms: range?.endMs ?? null,\n", "", ["generate-flashcards"], { test: "recording-range" }],
  ["two files: the squeezed copy is ignored and the original transcribed", "(source.transcribe_path ?? source.storage_path) as string", "source.storage_path as string", TRANSCRIBE],
  ["two files: a squeezed copy over the cap says the file is too big", "job.squeezed ? \"This audio is longer than two hours. Try a shorter one.\" : \"The file is over 25MB\"", "\"The file is over 25MB\"", TRANSCRIBE],
  ["two files: the squeezed flag is not carried", "...(source.transcribe_path ? { squeezed: true } : {}),", "", TRANSCRIBE],
  ["two files: the original's size still blocks a squeezed source", "if (!source.transcribe_path && typeof source.size_bytes === \"number\"", "if (typeof source.size_bytes === \"number\"", TRANSCRIBE],
  ["two files: a source with neither file is accepted", "if (!source.storage_path && !source.transcribe_path) return", "if (false) return", TRANSCRIBE],
  ["two files: the cap on the downloaded file is gone", "if (file.size > MAX_AUDIO_BYTES) {", "if (false) {", TRANSCRIBE],
  // Video (10 Nov 2026): the one gate that asks "does this source have a transcript and times?" used to say `=== "audio"` in five places.
  // Each is broken back to that, and the video scenarios must go red; and the predicate is broken both ways (too narrow, too wide).
  ["video: quiz refuses a video (the old audio-only gate)", "const recording = isTimedMedia(source.kind);", 'const recording = source.kind === "audio";', ["generate-quiz"], { test: "video" }],
  ["video: flashcards refuse a video (the old audio-only gate)", "const recording = isTimedMedia(source.kind);", 'const recording = source.kind === "audio";', ["generate-flashcards"], { test: "video" }],
  ["video: summary does not start a video's run as timed media", "...(isTimedMedia(source.kind) ? { recording: true, range } : {}),", '...(source.kind === "audio" ? { recording: true, range } : {}),', SUMMARY, { test: "video" }],
  ["video: summary does not read a video's range", "isTimedMedia(source.kind) ? scopeFromColumns", 'source.kind === "audio" ? scopeFromColumns', SUMMARY, { test: "video" }],
  ["video: transcription refuses a video (the old audio-only gate)", "if (!isTimedMedia(source.kind)) return json(", 'if (source.kind !== "audio") return json(', TRANSCRIBE, { test: "video" }],
  ["video: the predicate forgets video", 'kind === "audio" || kind === "video" || kind === "recording"; // one place', 'kind === "audio" || kind === "recording"; // one place', ["generate-summary"], { file: "_shared/transcript-units.ts", test: "video" }],
  ["video: the predicate accepts a document", 'kind === "audio" || kind === "video" || kind === "recording"; // one place', "true; // one place", ["generate-summary"], { file: "_shared/transcript-units.ts", test: "video" }],
  // Record (11 Nov 2026): "recording" joined the one predicate that asks "does this source have a transcript and times?", and nothing else; the subject field
  // reaches Groq as its prompt, for the first time. Each is broken and the record scenarios must go red.
  ["record: the predicate forgets a recording", 'kind === "audio" || kind === "video" || kind === "recording"; // one place', 'kind === "audio" || kind === "video"; // one place', ["generate-summary"], { file: "_shared/transcript-units.ts", test: "record" }],
  ["record: transcription refuses a recording", "if (!isTimedMedia(source.kind)) return json(", 'if (source.kind !== "audio" && source.kind !== "video") return json(', TRANSCRIBE, { test: "record" }],
  ["record: the subject does not reach Groq", "subjectHint: source.subject_hint ?? null,", "subjectHint: null,", TRANSCRIBE, { test: "record" }],
  ["record: transcription reads the listening copy instead of the transcription copy", "(source.transcribe_path ?? source.storage_path) as string", "(source.storage_path ?? source.transcribe_path) as string", TRANSCRIBE, { test: "record" }],
  // ---- pasted text (13 Nov 2026): ingest-text, its parts, and the prose guard the three generators are handed ----
  // KNOWN EQUIVALENT, not run: removing `source.kind !== "document" ||` from ingest-text. `sources_has_parts_is_document` (a check constraint) makes a pasted source of another kind
  // impossible, so `!source.has_parts` already refuses audio. The check stays as belt and braces; an unpasted audio source is refused (and tested) either way.
  ["pasted: no authorization check", 'if (!auth) return json({ error: "Missing Authorization header" }, 401);', "", INGEST],
  ["pasted: no ownership check (RLS result ignored)", 'if (!source) return json({ error: "Not found" }, 404);', "", INGEST],
  ["pasted: a file document is ingested as text", 'if (source.kind !== "document" || !source.has_parts) {', "if (false) {", INGEST],
  ["pasted: a source with no text is accepted", 'if (!source.storage_path) return json({ error: "Source has no text" }, 400);', "", INGEST],
  ["pasted: the text is not checked", "if (!checked.ok) {", "if (false) {", INGEST],
  ["pasted: a refusal has no code of its own", "return fail(`text_${checked.reason}`, refusalFor(checked.reason, via));", 'return fail("extract_failed", "x");', INGEST],
  ["pasted: a missing object is not noticed", "if (dlError || !file) return fail(", "if (false) return fail(", INGEST],
  ["pasted: old parts are not replaced on a retry", 'await db.from("source_pages").delete().eq("source_id", sourceId);', "", INGEST],
  ["pasted: a failed write of the parts is ignored", 'if (insertError) return fail("extract_failed", insertError.message);', "", INGEST],
  ["pasted: the part count is not recorded", "page_count: parts.length,", "", INGEST],
  ["pasted: the source is never marked ready", 'status: "ready", page_count: parts.length', 'status: "processing", page_count: parts.length', INGEST],
  ["pasted: the parts are not what the shared cutter makes", "const parts = cutParts(checked.text);", "const parts = cutParts(checked.text).slice(0, 1);", INGEST],
  ["pasted: a title overwrites a name someone set", '.update({ title: name }).eq("id", sourceId).eq("title", fallback);', '.update({ title: name }).eq("id", sourceId);', INGEST],
  ["pasted: a title is never written", 'await db.from("sources").update({ title: name }).eq("id", sourceId).eq("title", fallback);', "", INGEST],
  ["pasted: a text with no subject is titled anyway", "if (!worthTitling(text)) return; // a handful of words has no subject", "", INGEST],
  ["pasted: a missing key still asks the model", "if (!key) {", "if (false) {", INGEST],
  ["pasted: the model's reply is used without the title rules", "const name = reply.truncated ? null : cleanTitle(reply.text);", "const name = reply.truncated ? null : reply.text;", INGEST],
  ["pasted: a model that fails fails the source", "console.error(`ingest-text: title step failed, fallback kept:", "throw new Error(`ingest-text: title step failed, fallback kept:", INGEST],
  ["pasted: the run does not start the work", 'EdgeRuntime.waitUntil(ingest(sourceId, source.storage_path, source.title, source.original_name ? "file" : "paste"));', "", INGEST],
  ["pasted: the source is not flagged processing", '.update({ status: "processing", error_code: null, error_message: null })', '.update({ error_code: null, error_message: null })', INGEST],
  ["pasted summary: a pasted run is not guarded", ": job.parts ? partsDb(rawDb) : rawDb;", ": rawDb;", SUMMARY, { test: "text" }],
  ["pasted summary: the flag is not carried on the job", "...(source.has_parts ? { parts: true } : {}),", "", SUMMARY, { test: "text" }],
  ["pasted summary: a document's run is guarded as pasted text", ": job.parts ? partsDb(rawDb) : rawDb;", ": true ? partsDb(rawDb) : rawDb;", SUMMARY, { test: "text" }],
  ["pasted quiz: a pasted run is not guarded", "    : job.parts\n      ? partsDb(rawDb)\n      : rawDb;", "    : rawDb;", ["generate-quiz"], { test: "text" }],
  ["pasted quiz: the flag is not carried on the job", "...(source.has_parts ? { parts: true } : {}),", "", ["generate-quiz"], { test: "text" }],
  ["pasted quiz: a document's run is guarded as pasted text", "    : job.parts\n", "    : true\n", ["generate-quiz"], { test: "text" }],
  ["pasted flashcards: a pasted run is not guarded", "    : job.parts\n      ? partsDb(rawDb)\n      : rawDb;", "    : rawDb;", ["generate-flashcards"], { test: "text" }],
  ["pasted flashcards: the flag is not carried on the job", "...(source.has_parts ? { parts: true } : {}),", "", ["generate-flashcards"], { test: "text" }],
  ["pasted flashcards: a document's run is guarded as pasted text", "    : job.parts\n", "    : true\n", ["generate-flashcards"], { test: "text" }],
  ["pasted guard: a section naming a page is stored", 'const bad = s && typeof s === "object" && sectionNamesAPageNumber(s);', "const bad = false;", SUMMARY, { file: "_shared/text-store.ts", test: "text" }],
  ["pasted guard: an overview naming a page is kept", '        out.overview = "";', "", SUMMARY, { file: "_shared/text-store.ts", test: "text" }],
  ["pasted guard: the summary tables are not guarded", 'const GUARDED = new Set(["summaries", "activities", "quiz_questions", "flashcards"]);', 'const GUARDED = new Set(["activities", "quiz_questions", "flashcards"]);', SUMMARY, { file: "_shared/text-store.ts", test: "text" }],
  ["pasted guard: the gap sentence still names pages", "if (m) out.error_message = `Parts not covered: ${m[1]}`;", "", SUMMARY, { file: "_shared/text-store.ts", test: "text" }],
  ["pasted guard: a question naming a page is stored", "const bad = r && typeof r === \"object\" && namesAPageNumber(r as Row);", "const bad = false;", ["generate-quiz"], { file: "_shared/text-store.ts", test: "text" }],
  ["pasted guard: the question table is not guarded", 'const GUARDED = new Set(["summaries", "activities", "quiz_questions", "flashcards"]);', 'const GUARDED = new Set(["summaries", "activities", "flashcards"]);', ["generate-quiz"], { file: "_shared/text-store.ts", test: "text" }],
  ["pasted guard: a card naming a page is stored", "const bad = r && typeof r === \"object\" && cardNamesAPageNumber(r as Row);", "const bad = false;", ["generate-flashcards"], { file: "_shared/text-store.ts", test: "text" }],
  ["pasted guard: the card table is not guarded", 'const GUARDED = new Set(["summaries", "activities", "quiz_questions", "flashcards"]);', 'const GUARDED = new Set(["summaries", "activities", "quiz_questions"]);', ["generate-flashcards"], { file: "_shared/text-store.ts", test: "text" }],
  ["pasted guard: a write whose every row was refused is still sent", "if (Array.isArray(args[0]) && args[0].length > 0 && Array.isArray(mapped[0]) && mapped[0].length === 0) {", "if (false) {", ["generate-quiz"], { file: "_shared/text-store.ts", test: "text" }],
  ["pasted parts: a paragraph is split on every line break", ".split(/\\n{2,}/)", ".split(/\\n/)", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: a part closes after every paragraph", "if (current.length > 0 && size >= PART_TARGET_CHARS) {", "if (current.length > 0) {", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: a stub tail is left alone", "if (lastSize < PART_MIN_TAIL_CHARS) {", "if (false) {", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: parts are numbered from 0", "part: i + 1,", "part: i,", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: paragraphs in a part are joined by a single line break", "groups.map((g, i) => ({ part: i + 1, text: g.join(PART_JOINER) }))", "groups.map((g, i) => ({ part: i + 1, text: g.join(\"\\n\") }))", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: a block with no blank lines stays one paragraph", 'if (b.length > BLOCK_SPLIT_CHARS && b.includes("\\n")) {', "if (false) {", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: a short text is accepted", "if (text.length < MIN_TEXT_CHARS) return", "if (text.length < 1) return", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: the floor is one too low", "if (text.length < MIN_TEXT_CHARS) return", "if (text.length < MIN_TEXT_CHARS - 1) return", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: the cap is one too high", "if (text.length > max) return", "if (text.length > max + 1) return", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: text with no words is accepted", "if (!/\\p{L}/u.test(text) || text.length === 0) return", "if (text.length === 0) return", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: the cap is measured before tidying", "const text = normaliseText(typeof raw === \"string\" ? raw : \"\");", "const text = typeof raw === \"string\" ? raw : \"\";", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["pasted parts: line endings are not tidied", '.replace(/\\r\\n?/g, "\\n")', "", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  // ---- Word and text FILES (13 Nov 2026): ingest-text's file reading, the Word reader and its size guard, and the text decoder ----
  // KNOWN EQUIVALENTS, not run (each is a guard whose outcome a later step reproduces exactly, recorded rather than hidden): in `docx-text.ts`, removing
  // `if (container !== "zip") return not_docx` (fflate then throws on the same bytes and lands on the same reason), and removing `if (mainSize === null)`
  // (mammoth then throws "Could not find main document part" and lands on the same reason). `Buffer.from(bytes.buffer, bytes.byteOffset, ...)` is
  // equivalent here because every buffer the function reads has offset 0. In `text-decode.ts`: removing the `subarray(3)` of a UTF-8 mark (TextDecoder itself
  // drops a leading mark), and removing the UTF-32 refusals (the NUL-ratio check refuses every UTF-32 text: three bytes in four are NUL for ASCII, and half for any
  // BMP character). The txt byte guard is a pre-read saving: a text over 1 MB is over the character cap too and gets the same code and sentence either way, so
  // swapping the two guards is only observable on the WORD side. (Since the cap ruling both byte guards were 20 MB, so swapping them was equivalent and is no longer run; since 14 Nov the text guard is 5 MB and the Word one 20 MB, so they differ again and a swap IS observable: "file: the byte guards are swapped" below.)
  ["file: a .docx is read as text", 'const isWord = storagePath.toLowerCase().endsWith(".docx");', "const isWord = false;", INGEST, { test: "file-parts" }],
  ["file: a text file is read as Word", 'const isWord = storagePath.toLowerCase().endsWith(".docx");', "const isWord = true;", INGEST, { test: "file-parts" }],
  ["file: the byte guard is gone", "if (file.size > (isWord ? MAX_DOCX_BYTES : MAX_TXT_BYTES)) {", "if (false) {", INGEST, { test: "file-parts" }],
  ["file: the byte guards are swapped", "(isWord ? MAX_DOCX_BYTES : MAX_TXT_BYTES)", "(isWord ? MAX_TXT_BYTES : MAX_DOCX_BYTES)", INGEST, { test: "file-parts" }],
  ["file: an over-size Word file gets the character sentence", 'return isWord ? fail("docx_too_big", FILE_REFUSALS.too_big) :', 'return isWord ? fail("text_too_long", refusalFor("too_long", via)) :', INGEST, { test: "file-parts" }],
  ["file: an over-size text file gets the memory sentence", ': fail("text_too_long", refusalFor("too_long", via));\n    }', ': fail("docx_too_big", FILE_REFUSALS.too_big);\n    }', INGEST, { test: "file-parts" }],
  ["file: a file is held to the paste cap", 'via === "file" ? MAX_FILE_TEXT_CHARS : MAX_TEXT_CHARS', "MAX_TEXT_CHARS", INGEST, { test: "file-parts" }],
  ["file: pasted text is held to the file cap", 'via === "file" ? MAX_FILE_TEXT_CHARS : MAX_TEXT_CHARS', "MAX_FILE_TEXT_CHARS", INGEST, { test: "file-parts" }],
  ["file: a body too big for memory is let through", 'if (word.reason === "too_big") return fail("docx_too_big", FILE_REFUSALS.too_big);', "", INGEST, { test: "file-parts" }],
  ["file: a body too big for memory gets the character sentence", 'if (word.reason === "too_big") return fail("docx_too_big", FILE_REFUSALS.too_big);', 'if (word.reason === "too_big") return fail("text_too_long", refusalFor("too_long", via));', INGEST, { test: "file-parts" }],
  ["file: every Word refusal has one code", 'word.reason === "docx_empty" ? "docx_no_text" : word.reason === "old_word" ? "docx_old_format" : "not_docx"', '"not_docx"', INGEST, { test: "file-parts" }],
  ["file: every Word refusal has one sentence", "FILE_REFUSALS[word.reason]", "FILE_REFUSALS.not_docx", INGEST, { test: "file-parts" }],
  ["file: a text file that is not text is read anyway", 'if (!text.ok) return fail("text_not_text", FILE_REFUSALS.not_text);', "", INGEST, { test: "file-parts" }],
  ["file: a text file is decoded as plain UTF-8", "raw = text.text;", "raw = new TextDecoder().decode(bytes);", INGEST, { test: "file-parts" }],
  ["file: a file is told the paste box's words", 'source.original_name ? "file" : "paste"', '"paste"', INGEST, { test: "file-parts" }],
  ["file: pasted text is told a file's words", 'source.original_name ? "file" : "paste"', '"file"', INGEST, { test: "file-parts" }],
  ["file: the source is not ready after a Word file", "raw = word.text;", "raw = word.text;\n      void 0;\n      return fail(\"extract_failed\", \"x\");", INGEST, { test: "file-parts" }],
  ["docx: an older Word file is called not Word", 'if (container === "ole") return { ok: false, reason: "old_word" };', "", INGEST, { file: "_shared/docx-text.ts", test: "file-parts" }],
  ["docx: the guard reads the packed size", "mainSize = f.originalSize;", "mainSize = f.size;", INGEST, { file: "_shared/docx-text.ts", test: "file-parts" }],
  ["docx: the guard is one byte too lenient", "if (mainSize > MAX_DOCUMENT_XML_BYTES)", "if (mainSize > MAX_DOCUMENT_XML_BYTES + 1)", INGEST, { file: "_shared/docx-text.ts", test: "file-parts" }],
  ["docx: the guard is one byte too strict", "if (mainSize > MAX_DOCUMENT_XML_BYTES)", "if (mainSize >= MAX_DOCUMENT_XML_BYTES)", INGEST, { file: "_shared/docx-text.ts", test: "file-parts" }],
  ["docx: the guard never refuses", "if (mainSize > MAX_DOCUMENT_XML_BYTES) return", "if (false) return", INGEST, { file: "_shared/docx-text.ts", test: "file-parts" }],
  ["docx: a Word file with no words is not told so", "if (!/\\p{L}|\\p{N}/u.test(raw)) return", "if (false) return", INGEST, { file: "_shared/docx-text.ts", test: "file-parts" }],
  ["docx: a reader failure is thrown, not reported", '// A zip that is not a Word file ("Could not find main document part"), or one the reader cannot open.\n    return { ok: false, reason: "not_docx" };', 'throw new Error("reader failed");', INGEST, { file: "_shared/docx-text.ts", test: "file-parts" }],
  ["docx: a corrupt zip is thrown, not reported", '  } catch {\n    return { ok: false, reason: "not_docx" };\n  }\n  if (mainSize === null)', '  } catch {\n    throw new Error("zip failed");\n  }\n  if (mainSize === null)', INGEST, { file: "_shared/docx-text.ts", test: "file-parts" }],
  ["decode: UTF-16 little- and big-endian are swapped", 'encoding = "utf-16le";\n    body = bytes.subarray(2);', 'encoding = "utf-16be";\n    body = bytes.subarray(2);', INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: UTF-8 is not strict", 'new TextDecoder("utf-8", { fatal: true }).decode(bytes)', 'new TextDecoder("utf-8", { fatal: false }).decode(bytes)', INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: Windows-1252 is not the fallback", 'encoding = "windows-1252";\n    }\n  }', 'return { ok: false, reason: "not_text" };\n    }\n  }', INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a NUL byte is text", "if (bytes.indexOf(0) !== -1) return", "if (false) return", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: the control tolerance is one byte too strict", "if (controlRatio(text) > MAX_CONTROL_RATIO)", "if (controlRatio(text) >= MAX_CONTROL_RATIO)", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: the control tolerance is gone", "if (controlRatio(text) > MAX_CONTROL_RATIO)", "if (false)", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a tab is a control character", "c !== 0x09 && ", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: UTF-16 may be invalid", "fatal: encoding !== \"windows-1252\"", "fatal: false", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a PDF named .txt is text", "{ name: \"pdf\", bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a zip named .txt is text", "{ name: \"zip\", bytes: [0x50, 0x4b, 0x03, 0x04] },", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: an empty zip named .txt is text", "{ name: \"zip-empty\", bytes: [0x50, 0x4b, 0x05, 0x06] },", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: an old Word file named .txt is text", "{ name: \"ole\", bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] },", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a PNG named .txt is text", "{ name: \"png\", bytes: [0x89, 0x50, 0x4e, 0x47] },", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a JPEG named .txt is text", "{ name: \"jpeg\", bytes: [0xff, 0xd8, 0xff] },", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a GIF named .txt is text", "{ name: \"gif\", bytes: [0x47, 0x49, 0x46, 0x38] },", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a gzip named .txt is text", "{ name: \"gzip\", bytes: [0x1f, 0x8b] },", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["decode: a zip is not told from an old Word file", "if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return \"ole\";", "", INGEST, { file: "_shared/text-decode.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["parts: a file is told the paste box's words", 'return via === "file" ? FILE_REFUSALS[reason] : TEXT_REFUSALS[reason];', "return TEXT_REFUSALS[reason];", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["parts: pasted text is told a file's words", 'return via === "file" ? FILE_REFUSALS[reason] : TEXT_REFUSALS[reason];', "return FILE_REFUSALS[reason];", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["parts: the text-file byte guard moves", "export const MAX_TXT_BYTES = 5 * 1024 * 1024;", "export const MAX_TXT_BYTES = 5 * 1024 * 1024 + 1;", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["parts: the file text cap moves", "export const MAX_FILE_TEXT_CHARS = 1_000_000;", "export const MAX_FILE_TEXT_CHARS = 1_000_001;", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["parts: the cap argument is ignored", "if (text.length > max)", "if (text.length > MAX_TEXT_CHARS)", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-parts.test.mjs" }],
  ["parts: a paste is told to upload a PDF", "Upload it as a file instead.`,", "Upload it as a PDF instead.`,", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-decode.test.mjs" }],
  ["parts: the Word byte guard moves", "export const MAX_DOCX_BYTES = 20 * 1024 * 1024;", "export const MAX_DOCX_BYTES = 20 * 1024 * 1024 + 1;", INGEST, { file: "_shared/text-parts.ts", test: "node:_shared/text-decode.test.mjs" }],
  // ---- LINKS (14 Nov 2026): the SSRF guard, the fetcher, the function, the enough-text rule, the copy and the extractor ----
  // KNOWN EQUIVALENTS, not run: in `link-guard.ts`, removing the `::1` and `::` rules: the IPv4-compatible rule below them reads both as 0.0.0.1 and 0.0.0.0, which are blocked (a guard behind a guard; the addresses are still refused and tested).
  ["guard: 10/8 is public", "if (a === 10) return true; // private", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: loopback is public", "if (a === 127) return true; // loopback", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: link-local (the metadata address) is public", "if (a === 169 && b === 254) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: 172.16/12 is open at the top", "b >= 16 && b <= 31) return true; // private", "b >= 16 && b <= 30) return true; // private", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: 172.16/12 is open at the bottom", "b >= 16 && b <= 31) return true; // private", "b >= 17 && b <= 31) return true; // private", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: 172 is blocked wholesale", "a === 172 && b >= 16 && b <= 31", "a === 172", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: 192.168/16 is public", "if (a === 192 && b === 168) return true; // private", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: carrier-grade NAT is public", "if (a === 100 && b >= 64 && b <= 127) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: 100.64/10 stops one short", "b >= 64 && b <= 127", "b >= 64 && b <= 126", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: this-network 0/8 is public", "if (a === 0) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: multicast and reserved are public", "if (a >= 224) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: 224/4 starts one high", "if (a >= 224) return true;", "if (a >= 225) return true;", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: benchmarking range is public", "if (a === 198 && (b === 18 || b === 19)) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: IETF 192.0.0/24 is public", "if (a === 192 && b === 0 && c === 0) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: unique-local (the AWS IPv6 metadata address) is public", "if ((g0 & 0xfe00) === 0xfc00) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: IPv6 link-local is public", "if ((g0 & 0xffc0) === 0xfe80) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: IPv6 multicast is public", "if ((g0 & 0xff00) === 0xff00) return true;", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: IPv4-mapped IPv6 is judged as public", "if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) return blockedV4(embedded);", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: NAT64 carries any IPv4 through", "g5 === 0) return blockedV4(embedded); // 64:ff9b::/96 NAT64", "g5 === 0) return false; // 64:ff9b::/96 NAT64", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: 6to4 carries any IPv4 through", "if (g0 === 0x2002) return blockedV4([g1 >> 8, g1 & 255, g2 >> 8, g2 & 255]);", "if (g0 === 0x2002) return false;", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: a string that is not an address is allowed", "if (!g) return true;\n  const [g0", "if (!g) return false;\n  const [g0", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: credentials in the address are allowed", "if (url.username || url.password) return { ok: false, reason: \"not_public\" };", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: any port is allowed", "if (port !== 80 && port !== 443) return { ok: false, reason: \"not_public\" };", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: a single-label name is allowed", "if (!host.includes(\".\")) return { ok: false, reason: \"not_public\" };", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: .local and .internal names are allowed", "if (host === \"localhost\" || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return { ok: false, reason: \"not_public\" };", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: other schemes are allowed", "if (url.protocol !== \"http:\" && url.protocol !== \"https:\") return { ok: false, reason: \"invalid\" };", "", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["guard: an IP literal is not checked", "return isBlockedAddress(host.replace(/^\\[|\\]$/g, \"\")) ? { ok: false, reason: \"not_public\" } : { ok: true, url };", "return { ok: true, url };", LINK, { file: "_shared/link-guard.ts", test: "node:_shared/link-guard.test.mjs" }],
  ["fetch: redirects are followed by the runtime, unchecked", "redirect: \"manual\",", "redirect: \"follow\",", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: only one resolved address needs to be public", "if (addresses.some(isBlockedAddress))", "if (addresses.every(isBlockedAddress))", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: the address is not checked after resolving", "if (addresses.some(isBlockedAddress)) return { ok: false, why: \"not_public\", detail: hop === 0 ? \"resolves to a non-public address\" : \"a redirect resolves to a non-public address\" };", "", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: a name that does not resolve is tried anyway", "if (addresses.length === 0) return { ok: false, why: \"unreachable\", detail: \"the name did not resolve\" };", "", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: the redirect limit is one too many", "const maxRedirects = limits.redirects ?? MAX_REDIRECTS;", "const maxRedirects = (limits.redirects ?? MAX_REDIRECTS) + 1;", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: the redirect limit is one too few", "const maxRedirects = limits.redirects ?? MAX_REDIRECTS;", "const maxRedirects = (limits.redirects ?? MAX_REDIRECTS) - 1;", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: a redirect target is not parsed again", "const parsed = parseLinkUrl(current);\n    if (!parsed.ok) return", "const parsed = hop === 0 ? parseLinkUrl(current) : { ok: true as const, url: new URL(current) };\n    if (!parsed.ok) return", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: a non-HTML answer is read", "if (!HTML_TYPES.test(type)) {", "if (false) {", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: a declared size over the cap is read anyway", "if (Number.isFinite(declared) && declared > maxBytes) {", "if (false) {", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: the body is read without a cap", "if (total > cap) {", "if (false) {", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: the cap is one too many", "const maxBytes = limits.bytes ?? MAX_BYTES;", "const maxBytes = (limits.bytes ?? MAX_BYTES) * 2;", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: a server error is read as a page", "if (!res.ok) {", "if (false) {", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: Grasp pretends to be a browser", "\"User-Agent\": USER_AGENT,", "\"User-Agent\": \"Mozilla/5.0 (Macintosh) AppleWebKit/605 Safari/605\",", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["fetch: the name is resolved only for the first hop", "addresses = /^[\\d.]+$/.test(host) || host.includes(\":\") ? [host] : await deps.resolve(host);", "addresses = hop > 0 || /^[\\d.]+$/.test(host) || host.includes(\":\") ? [host] : await deps.resolve(host);", LINK, { file: "_shared/link-fetch.ts", test: "link" }],
  ["link: preview needs no signed-in user", "if (!me || me.length === 0) return json({ error: \"Not signed in\" }, 401);", "", LINK, { test: "link" }],
  ["link: preview writes a source", "return json({ ok: false, reason: read.reason }, 200);", "await serviceClient().from(\"sources\").insert({ user_id: \"00000000-0000-0000-0000-0000000000a1\", kind: \"link\", title: \"x\" }); return json({ ok: false, reason: read.reason }, 200);", LINK, { test: "link" }],
  ["link: a refusal is an error status", "return json({ ok: false, reason: read.reason }, 200);", "return json({ ok: false, reason: read.reason }, 422);", LINK, { test: "link" }],
  ["link: any kind of source is read", "if (source.kind !== \"link\" || !source.has_parts || !source.source_url) return json({ error: \"ingest-link only handles links\" }, 400);", "if (!source.source_url) return json({ error: \"ingest-link only handles links\" }, 400);", LINK, { test: "link" }],
  ["link: a source with no address is read", "|| !source.has_parts || !source.source_url) return", "|| !source.has_parts) return", LINK, { test: "link" }],
  ["link: the run does not start the work", "EdgeRuntime.waitUntil(ingest(sourceId, source.source_url));", "", LINK, { test: "link" }],
  ["link: the source is not flagged processing", "await serviceClient().from(\"sources\").update({ status: \"processing\", error_code: null, error_message: null }).eq(\"id\", sourceId);", "", LINK, { test: "link" }],
  ["link: a refusal at add time is not recorded", "return fail(`link_${read.reason}`, LINK_REASON_COPY[read.reason].body);", "return fail(\"extract_failed\", \"x\");", LINK, { test: "link" }],
  ["link: old parts are not replaced", "await db.from(\"source_pages\").delete().eq(\"source_id\", sourceId);", "", LINK, { test: "link" }],
  ["link: the source is not named from the page", "        title: read.title,\n", "", LINK, { test: "link" }],
  ["link: the address kept is the typed one, not the final", "        source_url: read.finalUrl,\n", "", LINK, { test: "link" }],
  ["link: the host is not kept", "        original_name: read.host,\n", "", LINK, { test: "link" }],
  ["link: the page is not checked for enough text", "if (!verdict.enough) return", "if (false) return", LINK, { test: "link" }],
  ["text: five askable chunks becomes four", "export const MIN_LINK_CHUNKS = 5;", "export const MIN_LINK_CHUNKS = 4;", LINK, { file: "_shared/link-text.ts", test: "link" }],
  ["text: five askable chunks becomes six", "export const MIN_LINK_CHUNKS = 5;", "export const MIN_LINK_CHUNKS = 6;", LINK, { file: "_shared/link-text.ts", test: "link" }],
  ["text: stub chunks count as askable", ".filter((c) => c.text.length > EMPTY_PAGE_MAX_CHARS).length", ".length", LINK, { file: "_shared/link-text.ts", test: "node:_shared/link-text.test.mjs" }],
  ["text: more chunks than five is not enough", "enough: chunks >= MIN_LINK_CHUNKS", "enough: chunks === MIN_LINK_CHUNKS", LINK, { file: "_shared/link-text.ts", test: "link" }],
  ["copy: a file or a big page is called unreachable", "case \"not_a_page\":\n    case \"too_big\":\n      return \"unreadable\";", "case \"not_a_page\":\n    case \"too_big\":\n      return \"unreachable\";", LINK, { file: "_shared/link-copy.ts", test: "link" }],
  ["copy: a private address is called unreachable", "case \"not_public\":\n      return \"not_public\";", "case \"not_public\":\n      return \"unreachable\";", LINK, { file: "_shared/link-copy.ts", test: "link" }],
  ["extract: an http picture is shown", "if (abs.protocol === \"https:\") image = abs.href;", "image = abs.href;", LINK, { file: "_shared/link-extract.ts", test: "link" }],
  ["extract: any page is called an article", "metaContent(doc, \"og:type\")?.toLowerCase() === \"article\" ? \"article\" : \"web page\"", "\"article\"", LINK, { file: "_shared/link-extract.ts", test: "link" }],
  ["extract: paragraph breaks are lost", "el.append(root.createTextNode(\"\\n\\n\"))", "el.append(root.createTextNode(\"\"))", LINK, { file: "_shared/link-extract.ts", test: "link" }],
];

function run(dir, file = "glue") {
  // "node:<path under supabase/functions>" runs a pure node test file against the mutated copy instead of a glue file.
  if (file.startsWith("node:")) {
    // Some of these tests import from ../../../lib, so the copy carries lib too (it is never mutated).
    cpSync(join(ROOT, "lib"), join(dir, "lib"), { recursive: true });
    const test = join(dir, "supabase/functions", file.slice(5));
    const r = spawnSync(process.execPath, ["--import", join(ROOT, "scripts/tsx-loader.mjs"), "--test", test], { cwd: ROOT, encoding: "utf8", timeout: 120_000 });
    const plain = ((r.stdout ?? "") + (r.stderr ?? "")).replace(/\x1b\[[0-9;]*m/g, "");
    const failed = [...plain.matchAll(/^✖ (.*?) \(/gm)].map((m) => m[1]).filter((n) => !n.endsWith(".mjs"));
    return { code: r.status, failed, out: plain };
  }
  const r = spawnSync(DENO, ["test", "--no-check", "--allow-all", `_testing/${file}.test.ts`], { cwd: join(dir, "supabase/functions"), encoding: "utf8", timeout: 600_000 });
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
for (const [name, find, replace, only, extra] of M) {
  if (ONLY && !name.includes(ONLY)) continue;
  for (const fn of only ?? PAIR) {
    if (pair++ % SHARD_N !== SHARD_I) continue;
    const dir = fresh();
    // `extra` points a mutant at a shared file and names the test file that must go red for it.
    const file = join(dir, `supabase/functions/${extra?.file ?? `${fn}/index.ts`}`);
    const src = readFileSync(file, "utf8");
    const hit = typeof find === "string" ? src.split(find).length - 1 : (src.match(new RegExp(find.source, "g")) ?? []).length;
    if (hit !== 1) {
      console.log(`SKIP    ${fn}: ${name}  (found ${hit} times, need exactly 1)`);
      skipped++;
      rmSync(dir, { recursive: true, force: true });
      continue;
    }
    writeFileSync(file, typeof find === "string" ? src.replace(find, () => replace) : src.replace(find, replace));
    const r = run(dir, extra?.test ?? TESTS[fn]);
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

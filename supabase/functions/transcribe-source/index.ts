/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * transcribe-source
 *
 * Turns an uploaded audio file into a transcript with Groq's Whisper, then names the source from what was said.
 *
 * SLICE ONE: one small file (under Groq's 25 MB free-tier cap), one request. No chunking, no stitching, no handover; a
 * long file is the next slice and adds them. Everything else is generate-summary's pattern, unchanged in shape:
 * answer 202 and keep working; one claim, one conditional statement; a mandatory run row; a heartbeat that is also the
 * liveness check; `isLive` asked before and after every provider call; finishing and failure writes that are conditional
 * on `run_id`, so a worker that has been claimed over cannot write over the run that replaced it.
 *
 * The state lives on the source's `transcripts` row, NOT on `sources.status` (Sam, 28 Oct 2026): a paused
 * transcription must not redefine what a source is to the Library, the upload watcher and the source page. The source is
 * `processing` from the upload until the transcript is saved and the title step has run, and `ready` after.
 *
 * A long 429 stops the run cleanly and sets `paused`; a person restarts it. There is no scheduler.
 */
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { claimActivity, isRunning, RUNNING_WINDOW_MS } from "../_shared/claim.ts";
import { transcriptClaimStore } from "../_shared/transcript-claim-store.ts";
import { callClaude, callClaudeDetailed, GenerationError, MODEL, parseJsonObject } from "../_shared/generation.ts";
import { buildTranscriptUnits } from "../_shared/transcript-units.ts";
import { RunCancelled } from "../_shared/run-core.ts";
import {
  audioFilename,
  cleanTitle,
  decideRateLimit,
  GROQ_MODEL,
  GROQ_URL,
  groqPrompt,
  hasSpeech,
  MAX_AUDIO_BYTES,
  MAX_TITLE_TOKENS,
  CHAPTERS_INPUT_MAX_CHARS,
  chaptersSystemPrompt,
  chaptersInput,
  worthChaptering,
  inspectChapters,
  type Chapter,
  type ChapterInspection,
  chapterTokenCeiling,
  chapterCountRange,
  chaptersRetryInput,
  parseRetryAfter,
  readTranscription,
  titleInput,
  titleSystemPrompt,
  TRANSCRIBE_VERSION,
  worthTitling,
  type Transcription,
} from "../_shared/transcription.ts";

/** Wait out no more than this inside one worker. A worker is killed at 150s. */
const BUDGET_MS = 90_000;

type Job = {
  sourceId: string;
  userId: string;
  runId: string;
  /** The file that is transcribed: the squeezed copy when there is one, else the original. */
  storagePath: string;
  /** The squeezed copy is what `storagePath` names, so a file over the cap means the AUDIO is too long, not the file too big. */
  squeezed?: boolean;
  /** The title the source had when the run started: the one a generated title may replace, and no other. */
  fileTitle: string;
  subjectHint: string | null;
};

type GroqResult =
  | { kind: "ok"; body: unknown }
  | { kind: "paused"; seconds: number }
  | { kind: "failed"; code: string; message: string };

async function run(job: Job) {
  const db = serviceClient();
  const started = Date.now();

  /** Compare-and-set on the transcript row: only this run's own writes land. A worker claimed over writes nothing. */
  const mine = () => db.from("transcripts");

  const fail = async (code: string, message: string) => {
    const { data } = await mine()
      .update({ status: "failed", error_code: code, error_message: message.slice(0, 500), phase: null, paused_until: null })
      .eq("source_id", job.sourceId)
      .eq("run_id", job.runId)
      .select("source_id");
    await db.from("generation_runs").update({ error_code: code }).eq("id", job.runId);
    // The source goes failed only when this run's own failure landed: the upload watcher reads sources.
    if (data && data.length > 0) {
      await db
        .from("sources")
        .update({ status: "failed", error_code: code, error_message: message.slice(0, 500) })
        .eq("id", job.sourceId);
    }
    console.error(`transcribe-source ${code}: ${message}`);
  };

  /** The heartbeat. The write bumps updated_at, and being conditional on run_id it doubles as the liveness check. */
  const setPhase = async (phase: "transcribing" | "titling") => {
    const { data } = await mine()
      .update({ phase })
      .eq("source_id", job.sourceId)
      .eq("run_id", job.runId)
      .select("source_id");
    if (!data || data.length === 0) throw new RunCancelled();
  };

  const isLive = async () => {
    const { data } = await mine().select("status, run_id").eq("source_id", job.sourceId).maybeSingle();
    return !!data && data.run_id === job.runId && (data.status === "processing" || data.status === "pending");
  };

  try {
    const groqKey = Deno.env.get("GROQ_API_KEY");
    if (!groqKey) return fail("no_api_key", "GROQ_API_KEY is not set");

    await setPhase("transcribing");

    const { data: file, error: dlError } = await db.storage.from("sources").download(job.storagePath);
    if (dlError || !file) return fail("download_failed", dlError?.message ?? "Could not read the file");
    if (file.size === 0) return fail("download_failed", "The file is empty");
    if (file.size > MAX_AUDIO_BYTES) {
      // A squeezed copy is three kilobytes a second, so over the cap means over two hours: the length is what the reader can change.
      return fail("file_too_large", job.squeezed ? "This audio is longer than two hours. Try a shorter one." : "The file is over 25MB");
    }
    const filename = audioFilename(job.storagePath);
    if (!filename) return fail("unsupported_file", "This kind of audio file is not supported");

    const prompt = groqPrompt(job.subjectHint);

    /** One provider call, asked before and after. A reply for a run that is no longer ours is thrown away unread. */
    const askGroq = async (): Promise<GroqResult> => {
      let shortWaits = 0;
      for (;;) {
        if (!(await isLive())) throw new RunCancelled();
        const form = new FormData();
        form.append("file", file, filename);
        form.append("model", GROQ_MODEL);
        form.append("response_format", "verbose_json");
        form.append("timestamp_granularities[]", "segment");
        form.append("timestamp_granularities[]", "word");
        if (prompt) form.append("prompt", prompt);

        let res: Response;
        try {
          res = await fetch(GROQ_URL, { method: "POST", headers: { Authorization: `Bearer ${groqKey}` }, body: form });
        } catch (e) {
          return { kind: "failed", code: "transcription_unavailable", message: e instanceof Error ? e.message : String(e) };
        }
        const bodyText = await res.text();
        if (!(await isLive())) throw new RunCancelled();

        if (res.ok) {
          try {
            return { kind: "ok", body: JSON.parse(bodyText) };
          } catch {
            return { kind: "failed", code: "transcription_unreadable", message: "The reply was not JSON" };
          }
        }
        if (res.status === 429) {
          const decision = decideRateLimit({
            retryAfterS: parseRetryAfter(res.headers.get("retry-after")),
            shortWaits,
            elapsedMs: Date.now() - started,
            budgetMs: BUDGET_MS,
          });
          if (decision.kind === "pause") return { kind: "paused", seconds: decision.seconds };
          shortWaits++;
          console.log(`transcribe-source: rate limited, waiting ${decision.ms}ms (wait ${shortWaits})`);
          await new Promise((r) => setTimeout(r, decision.ms));
          await setPhase("transcribing");
          continue;
        }
        const detail = bodyText.slice(0, 300);
        if (res.status === 401 || res.status === 403) {
          return { kind: "failed", code: "transcription_auth_failed", message: detail };
        }
        if (res.status === 413) return { kind: "failed", code: "file_too_large", message: detail };
        if (res.status === 400) return { kind: "failed", code: "transcription_rejected", message: detail };
        return { kind: "failed", code: "transcription_unavailable", message: `HTTP ${res.status}: ${detail}` };
      }
    };

    const result = await askGroq();

    if (result.kind === "paused") {
      const until = new Date(Date.now() + result.seconds * 1000).toISOString();
      const { data } = await mine()
        .update({ status: "paused", phase: null, paused_until: until, error_code: "rate_limited", error_message: null })
        .eq("source_id", job.sourceId)
        .eq("run_id", job.runId)
        .select("source_id");
      // The source stays `processing`: a pause is the transcript's state, not the source's.
      if (data && data.length > 0) {
        await db.from("generation_runs").update({ error_code: "rate_limited" }).eq("id", job.runId);
      }
      console.log(`transcribe-source: paused until ${until}`);
      return;
    }
    if (result.kind === "failed") return fail(result.code, result.message);

    const transcript: Transcription | null = readTranscription(result.body);
    if (!transcript) return fail("transcription_unreadable", "The reply could not be read as a transcript");
    if (!hasSpeech(transcript)) return fail("no_speech", "Grasp couldn't hear any speech in this file.");

    // Saved before the title is attempted: a title failure must never cost the transcript.
    const { data: saved } = await mine()
      .update({
        full_text: transcript.text,
        segments: transcript.segments,
        language: transcript.language,
        model: GROQ_MODEL,
        phase: "titling",
      })
      .eq("source_id", job.sourceId)
      .eq("run_id", job.runId)
      .select("source_id");
    if (!saved || saved.length === 0) throw new RunCancelled();

    await titleStep(job, transcript.text, isLive);
    await chaptersStep(job, transcript.segments, isLive);

    const { data: finished } = await mine()
      .update({ status: "ready", phase: null, paused_until: null, error_code: null, error_message: null })
      .eq("source_id", job.sourceId)
      .eq("run_id", job.runId)
      .select("source_id");
    // Compare-and-set: a worker claimed over while it finished must not mark the source ready under the new run.
    if (!finished || finished.length === 0) throw new RunCancelled();

    await db
      .from("sources")
      .update({ status: "ready", duration_ms: transcript.durationMs, error_code: null, error_message: null })
      .eq("id", job.sourceId);
    await db
      .from("generation_runs")
      .update({ items_returned: transcript.segments.length, duration_ms: Date.now() - started })
      .eq("id", job.runId);
  } catch (e) {
    if (e instanceof RunCancelled) {
      console.log(`transcribe-source: run ${job.runId} is no longer the live run; stopped without writing`);
      return;
    }
    if (e instanceof GenerationError) return fail(e.code, e.message);
    await fail("transcription_failed", e instanceof Error ? e.message : String(e));
  }

  async function chaptersStep(
    j: Job,
    segments: { text: string; start_ms: number; end_ms: number }[],
    live: () => Promise<boolean>,
  ) {
    /* After the transcript is saved, so nothing here can cost it. Every way this goes wrong leaves `chapters` null, which
       the Chapters tab reports honestly; `[]` is written only when the model was reached and found nothing to divide.
       Phase "titling" is reused as the heartbeat: a new phase value would need its own migration for a few seconds. */
    /* What became of this step is recorded on the run, and logged, with the reason: `chapters` null reads the same for
       "never asked", "refused" and "cut off", and a failure on a real file could only be guessed at. Numbers only. */
    const record = async (outcome: string, detail: string | null = null) => {
      console.log(`transcribe-source: chapters ${outcome}${detail ? ` (${detail})` : ""}`);
      try {
        await db.from("generation_runs").update({ chapters_outcome: outcome, chapters_detail: detail }).eq("id", job.runId);
      } catch (e) {
        console.error(`transcribe-source: could not record the chapters outcome: ${e instanceof Error ? e.message : String(e)}`);
      }
    };
    if (!worthChaptering(segments)) return record("skipped_too_short");
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) return record("skipped_no_key");
    const input = chaptersInput(segments);
    if (input.length > CHAPTERS_INPUT_MAX_CHARS) return record("skipped_too_long", `chars=${input.length}`);
    // The ceiling follows how long the recording is, in the two-minute units the summary and quiz already use.
    const units = buildTranscriptUnits(segments).length;
    const ceiling = chapterTokenCeiling(units);
    // And how many chapters to ask for, from how long the transcript runs (`chapterCountRange`).
    const first = segments[0];
    const last = segments[segments.length - 1];
    const range = chapterCountRange(first && last ? last.end_ms - first.start_ms : 0);
    /** One ask of the model, liveness checked around it, and what became of the reply. The ceiling applies to every ask. */
    type Asked =
      | { ok: true; checked: ChapterInspection & { chapters: Chapter[] }; used: string }
      | { ok: false; outcome: string; reason: string | null; detail: string; text: string };
    const attempt = async (user: string): Promise<Asked> => {
      if (!(await live())) throw new RunCancelled();
      const reply = await callClaudeDetailed(anthropicKey, chaptersSystemPrompt("audio", range), user, ceiling);
      if (!(await live())) throw new RunCancelled();
      const used = `out_tokens=${reply.usage.outputTokens} ceiling=${ceiling} units=${units} asked=${range.fewest}-${range.most}`;
      // Cut off at the ceiling: asking again for the same thing at the same ceiling cannot help, so this is never retried.
      if (reply.truncated) return { ok: false, outcome: "rejected_truncated", reason: null, detail: used, text: reply.text };
      let parsed: unknown = null;
      try {
        parsed = parseJsonObject(reply.text);
      } catch {
        return { ok: false, outcome: "rejected_unparseable", reason: "unparseable", detail: `${used} reply_chars=${reply.text.length}`, text: reply.text };
      }
      const checked = inspectChapters(parsed, segments);
      if (!checked.chapters) {
        return { ok: false, outcome: `rejected_${checked.reason}`, reason: checked.reason, detail: `${checked.detail ?? ""} ${used}`.trim(), text: reply.text };
      }
      return { ok: true, checked: { ...checked, chapters: checked.chapters }, used };
    };

    try {
      await setPhase("titling");
      let result = await attempt(input);
      let retried: "none" | "rescued" | "failed" | "call_failed" = "none";
      let first: { outcome: string; detail: string } | null = null;

      /* ONE retry, with the reason (a rejection that is the model's phrasing is worth one more ask; the failure ledger is
         three rounds of one deploy and one 37-minute re-upload each). The model is sent its own refused reply and the rule that
         bit with the offending numbers: the same numbers-only text that is recorded. Exactly one: if the second reply also fails,
         it is rejected as before and BOTH outcomes are recorded. A cut-off reply is not retried. */
      if (!result.ok && result.reason !== null) {
        first = { outcome: result.outcome, detail: result.detail };
        await setPhase("titling");
        try {
          const second = await attempt(chaptersRetryInput(input, result.text, result.reason, result.detail));
          retried = second.ok ? "rescued" : "failed";
          result = second;
        } catch (e) {
          if (e instanceof RunCancelled) throw e;
          // The retry could not be made: the first rejection stands, and the record says the retry never produced a reply.
          console.error(`transcribe-source: chapters retry failed: ${e instanceof Error ? e.message : String(e)}`);
          retried = "call_failed";
        }
      }
      const prefix = first ? `retry=${retried} first=${first.outcome} [${first.detail}] ` : "";

      if (!result.ok) return record(retried === "call_failed" ? first!.outcome : result.outcome, `${prefix}${retried === "call_failed" ? first!.detail : result.detail}`.trim());
      const checked = result.checked;
      const { data } = await mine()
        .update({ chapters: checked.chapters })
        .eq("source_id", j.sourceId)
        .eq("run_id", j.runId)
        .select("source_id");
      if (!data || data.length === 0) throw new RunCancelled();
      await record(
        checked.chapters.length === 0 ? "nothing_to_divide" : "written",
        `${prefix}chapters=${checked.chapters.length} snapped=${checked.snapped} max_snap_ms=${checked.maxSnapMs} other_side=${checked.otherSide} ${result.used}`,
      );
    } catch (e) {
      if (e instanceof RunCancelled) throw e;
      console.error(`transcribe-source: chapters step failed: ${e instanceof Error ? e.message : String(e)}`);
      await record("failed_call");
    }
  }

  async function titleStep(j: Job, text: string, live: () => Promise<boolean>) {
    // A title is a nicety. Every way it can go wrong ends with the file name staying, and nothing else is touched.
    if (!worthTitling(text)) return;
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) {
      console.log("transcribe-source: no ANTHROPIC_API_KEY; the title stays the file name");
      return;
    }
    try {
      await setPhase("titling");
      if (!(await live())) throw new RunCancelled();
      const reply = await callClaude(anthropicKey, titleSystemPrompt(), titleInput(text), MAX_TITLE_TOKENS);
      if (!(await live())) throw new RunCancelled();
      const title = reply.truncated ? null : cleanTitle(reply.text);
      if (!title) {
        console.log("transcribe-source: no usable title; the file name stays");
        return;
      }
      // Conditional on the title still being the file-derived one: a title someone has set since is theirs.
      await db.from("sources").update({ title }).eq("id", j.sourceId).eq("title", j.fileTitle);
    } catch (e) {
      if (e instanceof RunCancelled) throw e;
      console.error(`transcribe-source: title step failed, file name kept: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Missing Authorization header" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Expected a JSON body" }, 400);
  }

  const sourceId = typeof body.sourceId === "string" ? body.sourceId : "";
  if (!sourceId) return json({ error: "Missing sourceId" }, 400);

  // RLS is the ownership check.
  const caller = callerClient(auth);
  const { data: source } = await caller
    .from("sources")
    .select("id, user_id, kind, status, title, storage_path, transcribe_path, subject_hint, size_bytes")
    .eq("id", sourceId)
    .single();

  if (!source) return json({ error: "Not found" }, 404);
  if (source.kind !== "audio") return json({ error: `transcribe-source does not handle ${source.kind}` }, 400);
  if (!source.storage_path && !source.transcribe_path) return json({ error: "Source has no file" }, 400);
  if (source.status === "ready") return json({ error: "Source is already transcribed" }, 409);
  // size_bytes is the ORIGINAL's size. When a squeezed copy exists the original may be any size (the length is the limit, and the
  // squeezed file is checked once it is downloaded); only a source with no squeezed copy is held to the cap up front.
  if (!source.transcribe_path && typeof source.size_bytes === "number" && source.size_bytes > MAX_AUDIO_BYTES) {
    return json({ error: "file_too_large" }, 400);
  }

  const db = serviceClient();

  const { data: prior } = await db
    .from("transcripts")
    .select("source_id, status, updated_at")
    .eq("source_id", sourceId)
    .maybeSingle();

  /* One transcription per source at a time. A run that is alive touches its row (setPhase), so a row touched inside the
     window is somebody's work in progress; the client attaches to it instead of paying for the audio twice. */
  const alreadyRunning = () => json({ error: "already_running", status: "processing", sourceId }, 409);
  if (prior && isRunning(prior, RUNNING_WINDOW_MS)) {
    console.log(`transcribe-source refused: ${sourceId} already running`);
    return alreadyRunning();
  }

  const claimed = await claimActivity({
    store: transcriptClaimStore(db, { sourceId }),
    prior: prior ? { id: prior.source_id } : null,
    values: {
      status: "processing",
      phase: "transcribing",
      error_code: null,
      error_message: null,
      paused_until: null,
      model: GROQ_MODEL,
    },
    windowMs: RUNNING_WINDOW_MS,
  });
  if (!claimed.ok) {
    if (claimed.reason === "error") return json({ error: claimed.message }, 500);
    console.log(
      claimed.via === "update"
        ? `transcribe-source refused: ${sourceId} claimed by another request`
        : "transcribe-source refused: first-run insert lost the race",
    );
    return alreadyRunning();
  }

  await db
    .from("sources")
    .update({ status: "processing", error_code: null, error_message: null })
    .eq("id", sourceId);

  // The run row is written only once the claim has been won, so a refused request leaves no phantom run behind.
  const { data: runRow, error: runError } = await db
    .from("generation_runs")
    .insert({
      source_id: sourceId,
      user_id: source.user_id,
      kind: "transcription",
      model: GROQ_MODEL,
      prompt_version: TRANSCRIBE_VERSION,
    })
    .select("id")
    .single();

  /* A run that cannot be recorded does not run (the summary's rule, Sam, 27 Oct 2026). The claim is won, so it is
     released: left as `processing` it would refuse every retry for the next four minutes. No recovery. */
  if (runError || !runRow) {
    const message = (runError?.message ?? "Could not record the run").slice(0, 500);
    await db
      .from("transcripts")
      .update({ status: "failed", error_code: "transcription_failed", error_message: message, phase: null })
      .eq("source_id", sourceId);
    await db
      .from("sources")
      .update({ status: "failed", error_code: "transcription_failed", error_message: message })
      .eq("id", sourceId);
    return json({ error: "Could not start transcription" }, 500);
  }

  await db.from("transcripts").update({ run_id: runRow.id }).eq("source_id", sourceId);

  console.log(`transcribe-source start: source=${sourceId} run=${runRow.id} model=${MODEL}`);

  EdgeRuntime.waitUntil(
    run({
      sourceId,
      userId: source.user_id,
      runId: runRow.id,
      storagePath: (source.transcribe_path ?? source.storage_path) as string,
      ...(source.transcribe_path ? { squeezed: true } : {}),
      fileTitle: source.title,
      subjectHint: source.subject_hint ?? null,
    }),
  );

  return json({ status: "processing", sourceId }, 202);
});

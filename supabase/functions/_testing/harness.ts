/**
 * The glue harness: runs the REAL `generate-quiz/index.ts` and `generate-flashcards/index.ts`, unmodified,
 * with the outside world replaced at the HTTP boundary.
 *
 *   Anthropic            -> a scripted fake (`world.claude`)
 *   Supabase PostgREST   -> `postgrest.ts` over PGlite loaded with the REAL migrations, as the role the
 *                           request's JWT names (anon / authenticated / service_role), so row-level security
 *                           applies to the caller client exactly as it does in production
 *   Supabase functions   -> the captured `Deno.serve` handler of the named function (the self-invoke handover)
 *   anything else        -> recorded as a violation and refused. There is NO real network.
 *
 * `Deno.serve` is captured at import (the files call it at module level), `EdgeRuntime.waitUntil` collects the
 * background work so a test can `settle()` it, and the environment is set per test.
 *
 * WHAT THIS PROVES: `index.ts`, through supabase-js, through postgrest.ts's reading of the request, into real
 * SQL. WHAT IT DOES NOT: PostgREST itself, the real model, or the edge runtime (CLAUDE.md, "The Edge Function
 * glue comes under test").
 */
import { PGlite } from "npm:@electric-sql/pglite@0.5.8";
import { errorResponse, translate, Unsupported } from "./postgrest.ts";
import { CARDS, QUIZ } from "../_shared/run-rig.mjs";
import { GROQ_URL } from "../_shared/transcription.ts";

export const SUPABASE_URL = "http://supabase.test";
export const FUNCTIONS = ["generate-quiz", "generate-flashcards", "generate-summary", "extract-document", "transcribe-source", "ingest-text", "ingest-link", "delete-account"] as const;
export type FnName = (typeof FUNCTIONS)[number];

/* --------------------------------------------------------------------------------------- tokens */

const b64 = (o: unknown) =>
  btoa(JSON.stringify(o)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
/** An unsigned JWT. The emulator reads the claims; it does not verify a signature (the gateway does that). */
export const jwt = (claims: Record<string, unknown>) => `${b64({ alg: "none", typ: "JWT" })}.${b64(claims)}.x`;
export const ANON_KEY = jwt({ role: "anon" });
export const SERVICE_KEY = jwt({ role: "service_role" });
export const userToken = (sub: string) => jwt({ role: "authenticated", sub });

/* ----------------------------------------------------------------------------------------- the db */

const MIGRATIONS = new URL("../../migrations/", import.meta.url);

export async function bootDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, encrypted_password text);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
    create function storage.foldername(n text) returns text[] language sql as $$ select string_to_array(n,'/') $$;
    create publication supabase_realtime;`);
  const files: string[] = [];
  for await (const e of Deno.readDir(MIGRATIONS)) if (e.name.endsWith(".sql")) files.push(e.name);
  for (const f of files.sort()) await db.exec(await Deno.readTextFile(new URL(f, MIGRATIONS)));
  // What Supabase grants by default: the three API roles may touch public; row-level security does the filtering.
  await db.exec(`
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant all on all tables in schema public to anon, authenticated, service_role;
    grant all on all sequences in schema public to anon, authenticated, service_role;
    grant execute on all functions in schema public to anon, authenticated, service_role;
    grant select on auth.users to authenticated, service_role;`);
  return db;
}

/** Empties every table the glue writes, as the superuser, so each test starts clean. */
export async function resetDb(db: PGlite) {
  await db.exec(`truncate table public.sources, auth.users restart identity cascade;
    truncate table public.generation_runs restart identity cascade;`);
}

/* ------------------------------------------------------------------------------------ the world */

export type ClaudeCall = {
  /** 1-based, across the test. */
  n: number;
  system: string;
  user: string;
  maxTokens: number;
  body: Record<string, unknown>;
};
export type ClaudeReply =
  | { text: string; stop?: "end_turn" | "max_tokens"; inTokens?: number; outTokens?: number }
  | { status: number; body?: string };

/** Every slot answered well, for whichever tool the prompt belongs to. */
export function goodReply(call: ClaudeCall): ClaudeReply {
  const quiz = QUIZ.parse(call.user);
  if (quiz.length) return { text: QUIZ.reply(quiz, () => "good") };
  const cards = CARDS.parse(call.user);
  if (cards.length) return { text: CARDS.reply(cards, () => "good") };
  return { text: "{}" };
}

/* ------------------------------------------------------------------------------ the summary's fake model */

/**
 * What the fake model does with each of the summary's four prompts. The prompts are told apart by their own
 * opening words, and the pages come from the fixture text ("Page N explains…"), so a scenario says only WHICH
 * pages the model fails to write about, never what the JSON looks like.
 */
export type SummaryPlan = {
  /** Pages the main pass writes nothing about (the model consolidated them away). */
  skipInBatch?: (page: number) => boolean;
  /** What a one-page sweep answers: a section, `{"sections": []}`, text that is not JSON, or a status. */
  sweepOne?: (page: number) => "answer" | "nothing" | "garbage" | "truncated" | number;
  /** What a grouped sweep answers for the page named: a section, null, or no entry at all. */
  sweepMany?: (page: number) => "answer" | "null" | "omit";
  /** The whole grouped reply: normally built from sweepMany; "garbage" is unparseable; a number is a refusal status. */
  groupReply?: "garbage" | "truncated" | number;
  /** The overview call: its text, a truncation, or a status. */
  overview?: "ok" | "truncated" | number;
  /** The main pass cites a chunk id it was never shown. */
  invalidCitations?: boolean;
};

const section = (page: number, chunk: string) => ({ heading: `Page ${page}`, body: `Page ${page} is summarised here in plain words.`, chunk_id: chunk });

export function summaryResponder(plan: SummaryPlan = {}): (call: ClaudeCall) => ClaudeReply {
  return (call) => {
    const sys = call.system;
    // The overview, from the section texts.
    if (sys.includes('"overview" is 2 to 3 sentences')) {
      const o = plan.overview ?? "ok";
      if (typeof o === "number") return { status: o, body: "scripted" };
      return { text: JSON.stringify({ overview: "A plain overview of the whole document." }), stop: o === "truncated" ? "max_tokens" : "end_turn" };
    }
    // The grouped sweep: "=== Page N ===" headings, each followed by that page's chunks.
    if (sys.includes("grouped under page headings")) {
      if (typeof plan.groupReply === "number") return { status: plan.groupReply, body: "scripted" };
      if (plan.groupReply === "garbage") return { text: "I could not do that." };
      if (plan.groupReply === "truncated") return { text: "{", stop: "max_tokens" };
      const groups = [...call.user.matchAll(/=== Page (\d+) ===\n\[(c\d+)\]/g)].map((m) => ({ page: Number(m[1]), chunk: m[2] }));
      const entries = groups.flatMap(({ page, chunk }) => {
        const how = plan.sweepMany?.(page) ?? "answer";
        if (how === "omit") return [];
        return [{ page, section: how === "null" ? null : section(page, chunk) }];
      });
      return { text: JSON.stringify({ pages: entries }) };
    }
    // The one-page sweep.
    const one = sys.match(/chunks that make up page (\d+) of a document/);
    if (one) {
      const page = Number(one[1]);
      const how = plan.sweepOne?.(page) ?? "answer";
      if (typeof how === "number") return { status: how, body: "scripted" };
      if (how === "garbage") return { text: "I could not do that." };
      if (how === "truncated") return { text: "{", stop: "max_tokens" };
      if (how === "nothing") return { text: JSON.stringify({ sections: [] }) };
      const chunk = call.user.match(/\[(c\d+)\]/)![1];
      return { text: JSON.stringify({ sections: [section(page, chunk)] }) };
    }
    // The main pass: chunks "[cNNN]\nPage N explains…".
    const chunks = [...call.user.matchAll(/\[(c\d+)\]\nPage (\d+) explains/g)].map((m) => ({ chunk: m[1], page: Number(m[2]) }));
    if (plan.invalidCitations) return { text: JSON.stringify({ sections: chunks.map((c) => section(c.page, "c999")) }) };
    return { text: JSON.stringify({ sections: chunks.filter((c) => !plan.skipInBatch?.(c.page)).map((c) => section(c.page, c.chunk)) }) };
  };
}

type Handler = (req: Request) => Promise<Response>;

/** A module is imported once per process, so its captured handler is too. */
const HANDLERS = new Map<FnName | string, (req: Request) => Promise<Response>>();
const pending: Promise<unknown>[] = [];
// deno-lint-ignore no-explicit-any
(globalThis as any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => void pending.push(p) };

/** Waits for every piece of background work, including work that background work starts (a handover). */
export async function settle() {
  while (pending.length) await Promise.allSettled(pending.splice(0));
}

/* ------------------------------------------------------------------------------- the fake speech-to-text */

/** One request to Groq, as the function sent it (the multipart form read back). Never the audio itself, only its size. */
export type GroqCall = {
  n: number;
  model: string;
  responseFormat: string;
  granularities: string[];
  prompt: string | null;
  filename: string;
  bytes: number;
  authorization: string;
};
export type GroqReply = { status: number; body?: unknown; headers?: Record<string, string> };

/** A transcript Groq would plausibly return: three segments, some of their words, a duration. */
export function goodTranscript(over: Record<string, unknown> = {}): unknown {
  return {
    text: " Today we look at how a venture shows that the change it claims is real. First, outputs and outcomes. Then impact.",
    language: "en",
    duration: 42.5,
    segments: [
      { id: 0, start: 0, end: 6.2, text: " Today we look at how a venture shows that the change it claims is real.", avg_logprob: -0.12, compression_ratio: 1.4, no_speech_prob: 0.01 },
      { id: 1, start: 6.2, end: 9.8, text: " First, outputs and outcomes.", avg_logprob: -0.2, compression_ratio: 1.2, no_speech_prob: 0.02 },
      { id: 2, start: 9.8, end: 12, text: " Then impact.", avg_logprob: -0.6, compression_ratio: 1.0, no_speech_prob: 0.03 },
    ],
    words: [
      { word: "Today", start: 0, end: 0.4 }, { word: "we", start: 0.4, end: 0.5 }, { word: "First,", start: 6.3, end: 6.7 },
      { word: "Then", start: 9.9, end: 10.2 }, { word: "impact.", start: 10.2, end: 10.8 },
    ],
    ...over,
  };
}

/** A page on the scripted web. */
export type WebReply = { status?: number; type?: string; body?: string | Uint8Array | ReadableStream<Uint8Array>; headers?: Record<string, string> };

export class World {
  /** The speech-to-text, scripted. */
  groq: (call: GroqCall) => GroqReply | Promise<GroqReply> = () => ({ status: 200, body: goodTranscript() });
  groqCalls: GroqCall[] = [];
  claude: (call: ClaudeCall) => ClaudeReply | Promise<ClaudeReply> = goodReply;
  claudeCalls: ClaudeCall[] = [];
  /** Things the harness refused or could not read. Every test asserts this is empty. */
  violations: string[] = [];
  /** Every Supabase REST request, as "METHOD table?query", in order. */
  requests: string[] = [];
  /** A hook run before the nth REST request that matches; used to inject the loser of a race. */
  beforeRequest: ((r: { method: string; table: string; query: string; body: string }) => Promise<void> | void) | null = null;
  /** Make the next matching write fail with this error (SQLSTATE and message). */
  failNext: { method: string; table: string; code: string; message: string } | null = null;
  /** Files in Storage, keyed "bucket/path". The glue downloads them, and (delete-account) lists and removes them. */
  files = new Map<string, Uint8Array>();
  /** What the delete-account function did, in order: "storage-list:<bucket>", "storage-remove:<bucket>:<n>", "auth-delete:<id>". */
  events: string[] = [];
  /** Lets a test make a Storage call fail or misbehave. Return a Response to answer instead; return null to let the call through. */
  storageHook: ((op: "list" | "remove", bucket: string, detail: { prefix?: string; paths?: string[] }) => Response | null | Promise<Response | null>) | null = null;
  /** Lets a test make the Auth user delete fail, or do something at that moment (a late upload). */
  authDeleteHook: ((id: string) => Response | null | Promise<Response | null>) | null = null;
  /**
   * The open web, scripted (links, 14 Nov 2026): a page by its exact URL, or a function of the request. Anything not listed is a harness violation, so a function that
   * fetched somewhere it should not have is caught by every scenario. `outbound` records every page request actually made, in order, which is how a test proves a
   * refused address was never contacted.
   */
  web = new Map<string, WebReply | ((req: Request) => WebReply | Promise<WebReply>)>();
  outbound: string[] = [];
  /** What a name resolves to. A name not listed resolves to one public address, so a test says only what is unusual. */
  dns = new Map<string, string[]>();
  /** Held until opened: lets a test look at the world while a download is in flight. */
  downloadGate: Promise<void> | null = null;
  /** Every write the functions sent, with how many model calls had been made when it was sent. */
  writes: Array<{ method: string; table: string; body: string; modelCallsSoFar: number }> = [];
  /** Runs at the moment a function hands over, before the fresh worker starts: lets a test read the state the handover left. */
  onHandover: (() => Promise<void> | void) | null = null;
  /** Every self-invoke the functions made, in order. */
  /** When true a hand-over is answered 202 and never run: the next invocation "dies" before it starts. */
  dropHandovers = false;
  handovers: Array<{ fn: string; authorization: string; body: Record<string, unknown> }> = [];
  get handlers() { return HANDLERS; }
  private realFetch = globalThis.fetch;

  constructor(public db: PGlite) {}

  /** Sets the environment the functions read, installs the fetch router, and returns an uninstaller. */
  install(env: Record<string, string | undefined> = {}) {
    const vars: Record<string, string | undefined> = {
      SUPABASE_URL,
      SUPABASE_ANON_KEY: ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
      ANTHROPIC_API_KEY: "sk-test",
      GROQ_API_KEY: "gsk-test",
      QUIZ_THINKING_EXPERIMENT: undefined,
      ...env,
    };
    const before: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(vars)) {
      before[k] = Deno.env.get(k);
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
      this.route(new Request(input, init))) as typeof fetch;
    const realResolve = Deno.resolveDns;
    // deno-lint-ignore no-explicit-any
    (Deno as any).resolveDns = async (host: string, type: string) => {
      const listed = this.dns.get(host);
      const all = listed ?? ["93.184.216.34"];
      if (type === "AAAA") return all.filter((a) => a.includes(":"));
      return all.filter((a) => !a.includes(":"));
    };
    return () => {
      globalThis.fetch = this.realFetch;
      // deno-lint-ignore no-explicit-any
      (Deno as any).resolveDns = realResolve;
      for (const [k, v] of Object.entries(before)) {
        if (v === undefined) Deno.env.delete(k);
        else Deno.env.set(k, v);
      }
    };
  }

  /** Loads the real index.ts and captures the handler it registers with `Deno.serve`. */
  async load(fn: FnName): Promise<Handler> {
    const have = this.handlers.get(fn);
    if (have) return have;
    const original = Deno.serve;
    let captured: Handler | undefined;
    // deno-lint-ignore no-explicit-any
    (Deno as any).serve = (h: Handler) => { captured = h; return {}; };
    try {
      await import(new URL(`../${fn}/index.ts`, import.meta.url).href);
    } finally {
      // deno-lint-ignore no-explicit-any
      (Deno as any).serve = original;
    }
    if (!captured) throw new Error(`${fn}/index.ts did not register a handler with Deno.serve`);
    this.handlers.set(fn, captured);
    return captured;
  }

  private async route(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.origin === new URL(SUPABASE_URL).origin) {
      if (url.pathname.startsWith("/rest/v1/")) return await this.rest(req, url);
      if (url.pathname.startsWith("/storage/v1/object/")) return await this.storage(req, url);
      if (url.pathname.startsWith("/auth/v1/")) return await this.auth(req, url);
      const m = url.pathname.match(/^\/functions\/v1\/([a-z-]+)$/);
      if (m) {
        const h = this.handlers.get(m[1]);
        if (!h) return this.refuse(`no handler loaded for function ${m[1]}`);
        const text = await req.text();
        // A hand-over loop that never ends (a cursor that does not move) must fail a test, not hang it.
        if (this.handovers.length >= 200) return this.refuse("runaway hand-over: more than 200 invocations in one test");
        this.handovers.push({ fn: m[1], authorization: req.headers.get("authorization") ?? "", body: JSON.parse(text) });
        if (this.onHandover) await this.onHandover();
        // A worker that died before it could start: the hand-over is accepted by nobody (a test of what a retry then does).
        if (this.dropHandovers) return new Response(JSON.stringify({ status: "dropped" }), { status: 202, headers: { "Content-Type": "application/json" } });
        return await h(new Request(`http://function.test/${m[1]}`, { method: req.method, headers: req.headers, body: text }));
      }
      return this.refuse(`unrouted Supabase path ${url.pathname}`);
    }
    const web = this.web.get(url.href);
    if (web) {
      this.outbound.push(url.href);
      const r = typeof web === "function" ? await web(req) : web;
      const headers = new Headers(r.headers ?? {});
      if (r.type && !headers.has("content-type")) headers.set("content-type", r.type);
      return new Response((r.body ?? "") as BodyInit, { status: r.status ?? 200, headers });
    }
    if (url.href === "https://api.anthropic.com/v1/messages") return await this.anthropic(req);
    if (url.href === GROQ_URL) return await this.groqRoute(req);
    return this.refuse(`outbound request to ${url.href}`);
  }

  private refuse(why: string): Response {
    this.violations.push(why);
    return new Response(JSON.stringify({ message: `harness: ${why}` }), { status: 501 });
  }

  /** A download, as supabase-js's storage.download sends it: GET /storage/v1/object/<bucket>/<path>. */
  private async storage(req: Request, url: URL): Promise<Response> {
    const rest = url.pathname.slice("/storage/v1/object/".length);
    // List, as storage-js sends it: POST /object/list/<bucket> { prefix, limit, offset }. Storage lists ONE level: a name with more path under it is a folder (no id).
    if (req.method === "POST" && rest.startsWith("list/")) {
      const bucket = decodeURIComponent(rest.slice("list/".length));
      const body = JSON.parse(await req.text()) as { prefix?: string; limit?: number; offset?: number };
      const prefix = body.prefix ?? "";
      this.events.push(`storage-list:${bucket}`);
      const hooked = this.storageHook ? await this.storageHook("list", bucket, { prefix }) : null;
      if (hooked) return hooked;
      const base = `${bucket}/${prefix ? prefix + "/" : ""}`;
      const seen = new Map<string, string | null>();
      for (const key of this.files.keys()) {
        if (!key.startsWith(base)) continue;
        const [first, ...more] = key.slice(base.length).split("/");
        if (more.length) seen.set(first, null);
        else seen.set(first, crypto.randomUUID());
      }
      const names = [...seen.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, id]) => ({ name, id }));
      const page = names.slice(body.offset ?? 0, (body.offset ?? 0) + (body.limit ?? 100));
      return new Response(JSON.stringify(page), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    // Remove, as storage-js sends it: DELETE /object/<bucket> { prefixes: [paths] }.
    if (req.method === "DELETE") {
      const bucket = decodeURIComponent(rest);
      const body = JSON.parse(await req.text()) as { prefixes?: string[] };
      const paths = body.prefixes ?? [];
      this.events.push(`storage-remove:${bucket}:${paths.length}`);
      const hooked = this.storageHook ? await this.storageHook("remove", bucket, { paths }) : null;
      if (hooked) return hooked;
      const gone: Array<{ name: string }> = [];
      for (const p of paths) if (this.files.delete(`${bucket}/${p}`)) gone.push({ name: p });
      return new Response(JSON.stringify(gone), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (req.method !== "GET") return this.refuse(`storage ${req.method} ${url.pathname}`);
    if (this.downloadGate) await this.downloadGate;
    const key = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length));
    this.events.push(`storage-download:${key}`);
    const bytes = this.files.get(key);
    if (!bytes) {
      return new Response(JSON.stringify({ statusCode: "404", error: "not_found", message: "Object not found" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(bytes as unknown as BodyInit, { status: 200, headers: { "Content-Type": "application/pdf" } });
  }

  /** Auth: who a token belongs to (GET /user), and an admin deleting a user (DELETE /admin/users/<id>, service role only). */
  private async auth(req: Request, url: URL): Promise<Response> {
    const token = req.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "";
    let claims: { role?: string; sub?: string } = {};
    try {
      claims = JSON.parse(atob(token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")));
    } catch {
      return new Response(JSON.stringify({ code: 401, msg: "invalid JWT" }), { status: 401 });
    }
    if (req.method === "GET" && url.pathname === "/auth/v1/user") {
      if (claims.role !== "authenticated" || !claims.sub) return new Response(JSON.stringify({ code: 403, error_code: "bad_jwt", msg: "missing sub claim" }), { status: 403 });
      const { rows } = await this.db.query<{ id: string; email: string }>(`select id, email from auth.users where id = $1`, [claims.sub]);
      if (rows.length === 0) return new Response(JSON.stringify({ code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" }), { status: 403 });
      return new Response(JSON.stringify({ id: rows[0].id, email: rows[0].email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    const m = url.pathname.match(/^\/auth\/v1\/admin\/users\/([0-9a-f-]+)$/);
    if (req.method === "DELETE" && m) {
      if (claims.role !== "service_role") return new Response(JSON.stringify({ code: 403, msg: "User not allowed" }), { status: 403 });
      this.events.push(`auth-delete:${m[1]}`);
      const hooked = this.authDeleteHook ? await this.authDeleteHook(m[1]) : null;
      if (hooked) return hooked;
      await this.db.query(`delete from auth.users where id = $1`, [m[1]]);
      return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return this.refuse(`auth ${req.method} ${url.pathname}`);
  }

  private async groqRoute(req: Request): Promise<Response> {
    const form = await req.formData();
    const file = form.get("file");
    const call: GroqCall = {
      n: this.groqCalls.length + 1,
      model: String(form.get("model") ?? ""),
      responseFormat: String(form.get("response_format") ?? ""),
      granularities: form.getAll("timestamp_granularities[]").map(String),
      prompt: form.get("prompt") === null ? null : String(form.get("prompt")),
      filename: file instanceof File ? file.name : "",
      bytes: file instanceof File ? file.size : 0,
      authorization: req.headers.get("authorization") ?? "",
    };
    this.groqCalls.push(call);
    const r = await this.groq(call);
    const headers: Record<string, string> = { "Content-Type": "application/json", ...(r.headers ?? {}) };
    return new Response(typeof r.body === "string" ? r.body : JSON.stringify(r.body ?? { error: { message: "scripted", type: "error" } }), {
      status: r.status,
      headers,
    });
  }

  private async anthropic(req: Request): Promise<Response> {
    const body = JSON.parse(await req.text());
    const call: ClaudeCall = {
      n: this.claudeCalls.length + 1,
      system: String(body.system ?? ""),
      user: String(body.messages?.[0]?.content ?? ""),
      maxTokens: Number(body.max_tokens),
      body,
    };
    this.claudeCalls.push(call);
    const r = await this.claude(call);
    if ("status" in r) return new Response(r.body ?? JSON.stringify({ error: { type: "error", message: "scripted" } }), { status: r.status });
    return new Response(JSON.stringify({
      content: [{ type: "thinking", thinking: "" }, { type: "text", text: r.text }],
      stop_reason: r.stop ?? "end_turn",
      usage: { input_tokens: r.inTokens ?? 1000, output_tokens: r.outTokens ?? 500 },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  }

  private async rest(req: Request, url: URL): Promise<Response> {
    const table = url.pathname.slice("/rest/v1/".length);
    const auth = req.headers.get("authorization")?.replace(/^Bearer /i, "");
    if (!auth) return new Response(JSON.stringify({ message: "No API key found in request" }), { status: 401 });
    let claims: { role?: string; sub?: string };
    try {
      claims = JSON.parse(atob(auth.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")));
    } catch {
      return new Response(JSON.stringify({ message: "JWT could not be read" }), { status: 401 });
    }
    const role = claims.role;
    if (role !== "anon" && role !== "authenticated" && role !== "service_role") {
      return new Response(JSON.stringify({ message: `unknown role ${role}` }), { status: 401 });
    }

    this.requests.push(`${req.method} ${table}?${url.searchParams.toString()}`);
    const text = req.method === "GET" || req.method === "HEAD" || req.method === "DELETE" ? "" : await req.text();
    if (req.method !== "GET" && req.method !== "HEAD") this.writes.push({ method: req.method, table, body: text, modelCallsSoFar: this.claudeCalls.length });
    if (this.beforeRequest) await this.beforeRequest({ method: req.method, table, query: url.searchParams.toString(), body: text });
    const injected = this.failNext;
    if (injected && injected.method === req.method && injected.table === table) {
      this.failNext = null;
      return jsonResponse(errorResponse({ code: injected.code, message: injected.message }));
    }

    let plan;
    try {
      plan = translate({
        method: req.method,
        table,
        query: url.searchParams,
        headers: Object.fromEntries(req.headers.entries()),
        body: text ? JSON.parse(text) : undefined,
      });
    } catch (e) {
      if (e instanceof Unsupported) {
        this.violations.push(e.message);
        return new Response(JSON.stringify({ message: e.message }), { status: 501 });
      }
      throw e;
    }

    try {
      return await this.db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        await tx.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`, [
          claims.sub ?? "",
          JSON.stringify(claims),
        ]);
        let count: number | undefined;
        if (plan.countSql) count = (await tx.query<{ n: number }>(plan.countSql, plan.countParams)).rows[0].n;
        const headers: Record<string, string> = { "Content-Type": "application/json; charset=utf-8" };
        if (plan.head) {
          headers["Content-Range"] = `*/${count ?? 0}`;
          return new Response(null, { status: 200, headers });
        }
        const res = await tx.query<{ j: unknown }>(plan.sql, plan.params);
        const rows = res.rows.map((r) => r.j);
        if (count !== undefined) headers["Content-Range"] = rows.length ? `0-${rows.length - 1}/${count}` : `*/${count}`;
        if (plan.minimal) return new Response(null, { status: plan.status === 200 ? 204 : plan.status, headers });
        if (plan.single) {
          if (rows.length !== 1) {
            return new Response(JSON.stringify({
              code: "PGRST116",
              details: `The result contains ${rows.length} rows`,
              hint: null,
              message: "JSON object requested, multiple (or no) rows returned",
            }), { status: 406, headers });
          }
          return new Response(JSON.stringify(rows[0]), { status: plan.status, headers });
        }
        return new Response(JSON.stringify(rows), { status: plan.status, headers });
      });
    } catch (e) {
      return jsonResponse(errorResponse(e as { code?: string; message?: string }));
    }
  }
}

const jsonResponse = (r: { status: number; body: unknown }) =>
  new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });

/* -------------------------------------------------------------------------------------- fixtures */

export const USER_A = "00000000-0000-0000-0000-0000000000a1";
export const USER_B = "00000000-0000-0000-0000-0000000000b2";

const FILLER =
  " This passage goes on to describe how a venture can show that the change it claims to create is really happening for the people it serves, and what it would take to be believed by a funder who has read a hundred such claims and learned which ones to trust.";

export async function seedUser(db: PGlite, id: string) {
  await db.query(`insert into auth.users (id, email) values ($1, $2) on conflict do nothing`, [id, `${id}@x.test`]);
}

/** A ready document of `pages` pages, each with enough text to be askable. */
export async function seedSource(
  db: PGlite,
  userId: string,
  pages = 12,
  status = "ready",
  /** Page text overrides, for a cover page that really is nearly empty. */
  texts: Record<number, string> = {},
): Promise<string> {
  await seedUser(db, userId);
  const id = (await db.query<{ id: string }>(
    `insert into public.sources (user_id, kind, title, status, page_count) values ($1,'document','Source',$2,$3) returning id`,
    [userId, status, pages],
  )).rows[0].id;
  for (let p = 1; p <= pages; p++) {
    await db.query(`insert into public.source_pages (source_id, page, text) values ($1,$2,$3)`, [
      id,
      p,
      texts[p] ?? `Page ${p} explains that an output is what you produce and an outcome is what changes for people.${FILLER}`,
    ]);
  }
  return id;
}

/** Calls the real handler as a signed-in user (or with a raw Authorization value). */
export async function call(
  world: World,
  fn: FnName,
  body: Record<string, unknown>,
  as: string | null = USER_A,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const handler = await world.load(fn);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (as) headers["Authorization"] = as.startsWith("Bearer ") ? as : `Bearer ${userToken(as)}`;
  const res = await handler(new Request("http://function.test/", { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

/** Like `call` but with a body and headers exactly as given. */
export async function callRaw(
  world: World,
  fn: FnName,
  rawBody: string,
  headers: Record<string, string> = {},
  method = "POST",
): Promise<{ status: number; text: string; headers: Headers }> {
  const handler = await world.load(fn);
  const res = await handler(new Request("http://function.test/", { method, headers, body: method === "POST" ? rawBody : undefined }));
  return { status: res.status, text: await res.text(), headers: res.headers };
}

/** Polls until `cond` is true. The background work is real async work; this is how a test waits for a moment in it. */
export async function until(cond: () => boolean | Promise<boolean>, what: string, ms = 5000) {
  const stop = Date.now() + ms;
  while (!(await cond())) {
    if (Date.now() > stop) throw new Error(`timed out waiting for: ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** A promise a test resolves by hand. */
export function gate() {
  let open!: () => void;
  const opened = new Promise<void>((r) => (open = r));
  return { opened, open };
}

/** A document source that still needs extracting: a file in Storage, no pages yet. */
export async function seedDocument(
  db: PGlite,
  userId: string,
  over: { kind?: string; storagePath?: string | null; status?: string } = {},
): Promise<string> {
  await seedUser(db, userId);
  return (await db.query<{ id: string }>(
    `insert into public.sources (user_id, kind, title, status, storage_path) values ($1,$2,'Doc',$3,$4) returning id`,
    [userId, over.kind ?? "document", over.status ?? "pending", over.storagePath === undefined ? `${userId}/doc.pdf` : over.storagePath],
  )).rows[0].id;
}

/** An audio source that still needs transcribing: a small file in Storage, no transcript yet. */
export async function seedAudio(
  db: PGlite,
  userId: string,
  over: { kind?: string; storagePath?: string | null; status?: string; title?: string; size?: number | null; subjectHint?: string | null } = {},
): Promise<string> {
  await seedUser(db, userId);
  return (await db.query<{ id: string }>(
    `insert into public.sources (user_id, kind, title, status, storage_path, size_bytes, subject_hint)
     values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [
      userId,
      over.kind ?? "audio",
      over.title ?? "interview-2",
      over.status ?? "pending",
      over.storagePath === undefined ? `${userId}/audio/original.m4a` : over.storagePath,
      over.size === undefined ? 1_000_000 : over.size,
      over.subjectHint ?? null,
    ],
  )).rows[0].id;
}

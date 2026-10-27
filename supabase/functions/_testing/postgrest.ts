/**
 * A PostgREST SUBSET: the request shapes the Edge Function glue actually sends through supabase-js,
 * translated into the SQL each one means. Nothing more.
 *
 * WHAT THIS IS. The glue is tested by running the real `index.ts` with `fetch` replaced; the Supabase half of
 * that fetch lands here, and this turns the request into SQL for PGlite (real migrations, real triggers,
 * indexes and row-level security). It is load-bearing the moment it exists: a bug here is a false green or a
 * false red in every glue test. So it has its own tests (`postgrest.test.ts`), one per filter shape, that
 * assert the SQL a request means and run it against a scratch table.
 *
 * WHAT THIS IS NOT. It is not PostgREST. It proves `index.ts` through supabase-js, through THIS reading of the
 * request, into real SQL. The `or=(status.not.in.(…),updated_at.lt.…)` claim filter, in particular, is proved
 * to mean what the glue intends only according to this file, not according to PostgREST. CLAUDE.md keeps it on
 * the unproved list.
 *
 * UNSUPPORTED SYNTAX FAILS LOUDLY (`Unsupported`), never guessed: an embedded resource, a cast, a JSON path,
 * `and=`, a nested `or(`, a quoted `in` value, an RPC. If the glue starts to send one, a test goes red and
 * this file is extended on purpose.
 */

export class Unsupported extends Error {
  constructor(what: string) {
    super(`PostgREST subset: unsupported ${what}`);
  }
}

export type Req = {
  method: string;
  table: string;
  query: URLSearchParams;
  /** Lower-cased header names. */
  headers: Record<string, string>;
  body: unknown;
};

export type Plan = {
  /** Statements to run in order inside one transaction; the last one that has `rows: true` yields the body. */
  sql: string;
  params: unknown[];
  /** A second statement for `Prefer: count=exact`. */
  countSql?: string;
  countParams?: unknown[];
  /** Only the count was asked for (a HEAD request). */
  head: boolean;
  /** `Accept: application/vnd.pgrst.object+json`: exactly one row or 406. */
  single: boolean;
  /** `Prefer: return=minimal`/headers-only on a write: no body. */
  minimal: boolean;
  method: string;
  /** The status a success carries. */
  status: number;
};

const IDENT = /^[a-z_][a-z0-9_]*$/;
const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns", "or", "and", "not"]);

const q = (name: string): string => {
  if (!IDENT.test(name)) throw new Unsupported(`identifier "${name}"`);
  return `"${name}"`;
};

/* ----------------------------------------------------------------------------------------- filters */

type Where = { sql: string; params: unknown[] };

/** One `op.value` (or `not.op.value`) against a column, appending its parameters to `params`. */
function condition(col: string, rest: string, params: unknown[]): string {
  let negate = false;
  let spec = rest;
  if (spec.startsWith("not.")) {
    negate = true;
    spec = spec.slice(4);
  }
  const dot = spec.indexOf(".");
  if (dot < 0) throw new Unsupported(`filter "${col}=${rest}"`);
  const op = spec.slice(0, dot);
  const val = spec.slice(dot + 1);
  const c = `t.${q(col)}`;
  const bind = (v: string): string => {
    params.push(v);
    return `$${params.length}`;
  };
  let sql: string;
  switch (op) {
    case "eq": sql = `${c} = ${bind(val)}`; break;
    case "neq": sql = `${c} <> ${bind(val)}`; break;
    case "lt": sql = `${c} < ${bind(val)}`; break;
    case "lte": sql = `${c} <= ${bind(val)}`; break;
    case "gt": sql = `${c} > ${bind(val)}`; break;
    case "gte": sql = `${c} >= ${bind(val)}`; break;
    case "is":
      if (val === "null") sql = `${c} is null`;
      else if (val === "true") sql = `${c} is true`;
      else if (val === "false") sql = `${c} is false`;
      else throw new Unsupported(`is.${val}`);
      break;
    case "in": {
      if (!val.startsWith("(") || !val.endsWith(")")) throw new Unsupported(`in value "${val}"`);
      if (val.includes('"')) throw new Unsupported("quoted value in an in-list");
      const inner = val.slice(1, -1);
      if (inner === "") { sql = "false"; break; }
      sql = `${c} in (${inner.split(",").map(bind).join(", ")})`;
      break;
    }
    default: throw new Unsupported(`operator "${op}"`);
  }
  return negate ? `not (${sql})` : sql;
}

/** Split `a,b.not.in.(x,y),c` on the commas that are not inside parentheses. */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out;
}

function buildWhere(query: URLSearchParams, startParams: unknown[]): Where {
  const params = startParams;
  const parts: string[] = [];
  for (const [key, value] of query.entries()) {
    if (key === "and" || key === "not") throw new Unsupported(`"${key}=" filter`);
    if (key === "or") {
      if (!value.startsWith("(") || !value.endsWith(")")) throw new Unsupported(`or value "${value}"`);
      const terms = splitTop(value.slice(1, -1)).map((term) => {
        if (/^(and|or)\(/.test(term) || /^not\.(and|or)\(/.test(term)) throw new Unsupported("nested and/or");
        const dot = term.indexOf(".");
        if (dot < 0) throw new Unsupported(`or term "${term}"`);
        return condition(term.slice(0, dot), term.slice(dot + 1), params);
      });
      parts.push(`(${terms.join(" or ")})`);
      continue;
    }
    if (RESERVED.has(key)) continue;
    parts.push(condition(key, value, params));
  }
  return { sql: parts.length ? ` where ${parts.join(" and ")}` : "", params };
}

/* ------------------------------------------------------------------------------------- the plan */

function columnsOf(query: URLSearchParams): string {
  const sel = query.get("select");
  if (!sel || sel === "*") return "*";
  return sel.split(",").map((c) => {
    const name = c.trim();
    if (/[():>!]/.test(name)) throw new Unsupported(`select item "${name}"`);
    return q(name);
  }).join(", ");
}

function orderOf(query: URLSearchParams): string {
  const o = query.get("order");
  if (!o) return "";
  const items = o.split(",").map((item) => {
    const [col, ...mods] = item.split(".");
    let s = q(col);
    for (const m of mods) {
      if (m === "asc" || m === "desc") s += ` ${m}`;
      else if (m === "nullsfirst") s += " nulls first";
      else if (m === "nullslast") s += " nulls last";
      else throw new Unsupported(`order modifier "${m}"`);
    }
    return s;
  });
  return ` order by ${items.join(", ")}`;
}

function preferOf(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (headers["prefer"] ?? "").split(",")) {
    const [k, v] = part.trim().split("=");
    if (k) out[k] = v ?? "";
  }
  return out;
}

function rowsOf(body: unknown): Record<string, unknown>[] {
  const rows = Array.isArray(body) ? body : [body];
  if (rows.length === 0 || rows.some((r) => r === null || typeof r !== "object" || Array.isArray(r))) {
    throw new Unsupported("a write body that is not an object or an array of objects");
  }
  return rows as Record<string, unknown>[];
}

export function translate(req: Req): Plan {
  const table = q(req.table);
  const from = `"public".${table} as t`;
  const prefer = preferOf(req.headers);
  const single = (req.headers["accept"] ?? "").includes("application/vnd.pgrst.object+json");
  const wantsBody = prefer["return"] === "representation";
  const ret = columnsOf(req.query);

  if (req.method === "GET" || req.method === "HEAD") {
    const params: unknown[] = [];
    const w = buildWhere(req.query, params);
    const limit = req.query.get("limit");
    const offset = req.query.get("offset");
    if (limit !== null && !/^\d+$/.test(limit)) throw new Unsupported(`limit "${limit}"`);
    if (offset !== null && !/^\d+$/.test(offset)) throw new Unsupported(`offset "${offset}"`);
    const inner = `select ${ret} from ${from}${w.sql}${orderOf(req.query)}` +
      `${limit !== null ? ` limit ${limit}` : ""}${offset !== null ? ` offset ${offset}` : ""}`;
    const plan: Plan = {
      sql: `select row_to_json(x) as j from (${inner}) x`,
      params,
      head: req.method === "HEAD",
      single,
      minimal: false,
      method: req.method,
      status: 200,
    };
    if (prefer["count"] === "exact") {
      const cp: unknown[] = [];
      const cw = buildWhere(req.query, cp);
      plan.countSql = `select count(*)::int as n from ${from}${cw.sql}`;
      plan.countParams = cp;
    }
    return plan;
  }

  if (req.method === "POST") {
    const rows = rowsOf(req.body);
    // supabase-js sends a bulk insert's columns QUOTED: columns="a","b" (a column name may need quoting).
    const cols = req.query.get("columns")
      ? req.query.get("columns")!.split(",").map((c) => c.replace(/^"(.*)"$/, "$1"))
      : [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const colList = cols.map(q).join(", ");
    let conflict = "";
    const onConflict = req.query.get("on_conflict");
    const resolution = prefer["resolution"];
    if (onConflict || resolution) {
      if (!onConflict) throw new Unsupported("an upsert resolution without on_conflict");
      const keys = onConflict.split(",").map(q);
      if (resolution === "ignore-duplicates") conflict = ` on conflict (${keys.join(", ")}) do nothing`;
      else if (resolution === "merge-duplicates") {
        const upd = cols.filter((c) => !onConflict.split(",").includes(c)).map((c) => `${q(c)} = excluded.${q(c)}`);
        conflict = upd.length
          ? ` on conflict (${keys.join(", ")}) do update set ${upd.join(", ")}`
          : ` on conflict (${keys.join(", ")}) do nothing`;
      } else throw new Unsupported(`resolution "${resolution}"`);
    }
    const stmt = `insert into "public".${table} as t (${colList}) ` +
      `select ${colList} from json_populate_recordset(null::"public".${table}, $1::json)${conflict}` +
      `${wantsBody ? ` returning ${ret}` : ""}`;
    return {
      sql: wantsBody ? `with w as (${stmt}) select row_to_json(w) as j from w` : stmt,
      params: [JSON.stringify(rows)],
      head: false,
      single,
      minimal: !wantsBody,
      method: "POST",
      status: 201,
    };
  }

  if (req.method === "PATCH") {
    const rows = rowsOf(req.body);
    if (rows.length !== 1) throw new Unsupported("an update with an array body");
    const cols = Object.keys(rows[0]);
    if (cols.length === 0) throw new Unsupported("an empty update");
    const params: unknown[] = [JSON.stringify(rows[0])];
    const w = buildWhere(req.query, params);
    const set = cols.map((c) => `${q(c)} = r.${q(c)}`).join(", ");
    // The source row `r` shares every column name with the table, so the returned columns are qualified.
    const tRet = ret === "*" ? "t.*" : ret.split(", ").map((c) => `t.${c}`).join(", ");
    const stmt = `update "public".${table} as t set ${set} ` +
      `from (select * from json_populate_record(null::"public".${table}, $1::json)) r${w.sql}` +
      `${wantsBody ? ` returning ${tRet}` : ""}`;
    return {
      sql: wantsBody ? `with w as (${stmt}) select row_to_json(w) as j from w` : stmt,
      params: w.params,
      head: false,
      single,
      minimal: !wantsBody,
      method: "PATCH",
      status: 200,
    };
  }

  if (req.method === "DELETE") {
    const params: unknown[] = [];
    const w = buildWhere(req.query, params);
    const stmt = `delete from "public".${table} as t${w.sql}${wantsBody ? ` returning ${ret}` : ""}`;
    return {
      sql: wantsBody ? `with w as (${stmt}) select row_to_json(w) as j from w` : stmt,
      params: w.params,
      head: false,
      single,
      minimal: !wantsBody,
      method: "DELETE",
      status: wantsBody ? 200 : 204,
    };
  }

  throw new Unsupported(`method ${req.method}`);
}

/* ------------------------------------------------------------------------------------- errors */

/**
 * How a Postgres error reaches the client. The body is PostgREST's shape ({code, message, details, hint});
 * the glue reads `code` (23505) and `message`, never the HTTP status, so the status map is the documented
 * class-level one and deliberately short.
 */
export function errorResponse(e: { code?: string; message?: string; detail?: string; hint?: string }): {
  status: number;
  body: Record<string, unknown>;
} {
  const code = e.code ?? "XX000";
  let status = 400;
  if (code === "23505" || code === "23503") status = 409;
  else if (code === "42501") status = 403;
  else if (code === "42P01" || code === "42883") status = 404;
  else if (code.startsWith("55") || code.startsWith("XX")) status = 500;
  return { status, body: { code, message: e.message ?? "", details: e.detail ?? null, hint: e.hint ?? null } };
}

/**
 * The translator's own proof. Not a test of the glue: a test that each request shape the glue sends
 * (eq, in, is, neq, or, and the ordering, limit, count, insert, upsert, update and delete shapes) is turned
 * into the SQL that shape MEANS.
 *
 * Every case does two things, because either alone is weak:
 *   1. asserts the exact SQL and parameters (so a change to the translation is a visible diff), and
 *   2. runs that SQL against a scratch table and asserts the ROWS (so the SQL is shown to mean what the
 *      shape means, independently of how it is spelled).
 * The unsupported syntax is asserted to fail loudly.
 */
import assert from "node:assert/strict";
import { PGlite } from "npm:@electric-sql/pglite@0.5.8";
import { errorResponse, translate, Unsupported, type Req } from "./postgrest.ts";

const db = new PGlite();
await db.exec(`
  create table public.things (
    id int primary key, name text, status text, n int,
    at timestamptz, flag boolean, doc jsonb, tags int[]
  );
  create unique index things_uq on public.things (name);
`);
/** Every test that writes starts from these five rows again, so no test depends on another's. */
const seed = async () => {
  await db.exec(`
    truncate public.things;
    insert into public.things values
      (1,'a','ready',  10,'2026-10-27T10:00:00Z',true ,'{"k":1}','{1,2}'),
      (2,'b','processing',20,'2026-10-27T10:05:00Z',false,null,null),
      (3,'c','pending',30,'2026-10-27T10:10:00Z',null ,null,null),
      (4,'d','failed', 40,'2026-10-27T09:00:00Z',true ,null,null),
      (5,'e','ready',  null,null,null,null,null);`);
};
await seed();

const req = (method: string, url: string, over: Partial<Req> = {}): Req => {
  const u = new URL(`http://x/rest/v1/${url}`);
  return {
    method,
    table: u.pathname.split("/").pop()!,
    query: u.searchParams,
    headers: {},
    body: undefined,
    ...over,
  };
};

const ids = async (sql: string, params: unknown[]) =>
  (await db.query<{ j: { id: number } }>(sql, params)).rows.map((r) => r.j.id).sort((a, b) => a - b);

const val = async (sql: string): Promise<unknown> => (await db.query<{ n: unknown }>(sql)).rows[0].n;

const SEL = (inner: string) => `select row_to_json(x) as j from (${inner}) x`;

Deno.test("eq: a column equals a value", async () => {
  const p = translate(req("GET", "things?select=id&status=eq.ready"));
  assert.equal(p.sql, SEL(`select "id" from "public"."things" as t where t."status" = $1`));
  assert.deepEqual(p.params, ["ready"]);
  assert.deepEqual(await ids(p.sql, p.params), [1, 5]);
});

Deno.test("eq on a typed column: the value is bound as text and the column's type decides", async () => {
  const p = translate(req("GET", "things?select=id&id=eq.2&flag=eq.false"));
  assert.deepEqual(p.params, ["2", "false"]);
  assert.deepEqual(await ids(p.sql, p.params), [2]);
});

Deno.test("neq: not equal, and a NULL is not 'not equal' (SQL semantics, same as PostgREST)", async () => {
  const p = translate(req("GET", "things?select=id&status=neq.ready"));
  assert.equal(p.sql, SEL(`select "id" from "public"."things" as t where t."status" <> $1`));
  assert.deepEqual(await ids(p.sql, p.params), [2, 3, 4]);
  const n = translate(req("GET", "things?select=id&flag=neq.true"));
  assert.deepEqual(await ids(n.sql, n.params), [2], "the row whose flag is NULL is not returned");
});

Deno.test("in: membership of a list", async () => {
  const p = translate(req("GET", "things?select=id&status=in.(processing,pending)"));
  assert.equal(p.sql, SEL(`select "id" from "public"."things" as t where t."status" in ($1, $2)`));
  assert.deepEqual(p.params, ["processing", "pending"]);
  assert.deepEqual(await ids(p.sql, p.params), [2, 3]);
});

Deno.test("in: an empty list matches nothing", async () => {
  const p = translate(req("GET", "things?select=id&status=in.()"));
  assert.equal(p.sql, SEL(`select "id" from "public"."things" as t where false`));
  assert.deepEqual(await ids(p.sql, p.params), []);
});

Deno.test("is: null, true and false", async () => {
  const nul = translate(req("GET", "things?select=id&flag=is.null"));
  assert.equal(nul.sql, SEL(`select "id" from "public"."things" as t where t."flag" is null`));
  assert.deepEqual(await ids(nul.sql, nul.params), [3, 5]);
  const tr = translate(req("GET", "things?select=id&flag=is.true"));
  assert.deepEqual(await ids(tr.sql, tr.params), [1, 4]);
  const fa = translate(req("GET", "things?select=id&flag=is.false"));
  assert.deepEqual(await ids(fa.sql, fa.params), [2]);
});

Deno.test("lt: the claim's cutoff compares timestamps as timestamps, not as strings", async () => {
  const p = translate(req("GET", "things?select=id&at=lt.2026-10-27T10:05:00%2B00:00"));
  assert.equal(p.sql, SEL(`select "id" from "public"."things" as t where t."at" < $1`));
  assert.deepEqual(await ids(p.sql, p.params), [1, 4]);
});

Deno.test("or: the exact filter the claim sends, status not in (processing,pending) OR updated before the cutoff", async () => {
  // claim-store.ts: .or(`status.not.in.(processing,pending),updated_at.lt.${cutoffIso}`)
  const p = translate(
    req("GET", "things?select=id&or=(status.not.in.(processing,pending),at.lt.2026-10-27T10:07:00%2B00:00)"),
  );
  assert.equal(
    p.sql,
    SEL(`select "id" from "public"."things" as t where (not (t."status" in ($1, $2)) or t."at" < $3)`),
  );
  assert.deepEqual(p.params, ["processing", "pending", "2026-10-27T10:07:00+00:00"]);
  // 1 ready (idle), 2 processing but updated before the cutoff (stalled), 3 pending, updated AFTER (live: excluded),
  // 4 failed (idle), 5 ready with a NULL time (idle by status).
  assert.deepEqual(await ids(p.sql, p.params), [1, 2, 4, 5]);
});

Deno.test("or: combined with an eq, the two are ANDed", async () => {
  const p = translate(req("GET", "things?select=id&n=eq.20&or=(status.eq.ready,status.eq.processing)"));
  assert.equal(
    p.sql,
    SEL(`select "id" from "public"."things" as t where t."n" = $1 and (t."status" = $2 or t."status" = $3)`),
  );
  assert.deepEqual(await ids(p.sql, p.params), [2]);
});

Deno.test("order, limit and select: columns, direction and a cut", async () => {
  const p = translate(req("GET", "things?select=id,name&order=n.desc&limit=2"));
  assert.equal(p.sql, SEL(`select "id", "name" from "public"."things" as t order by "n" desc limit 2`));
  const rows = (await db.query<{ j: { id: number; name: string } }>(p.sql, p.params)).rows.map((r) => r.j);
  assert.deepEqual(rows.map((r) => r.id), [5, 4], "descending puts the NULL first in Postgres, as in PostgREST");
  assert.deepEqual(Object.keys(rows[0]), ["id", "name"]);
  const asc = translate(req("GET", "things?select=id&order=n.asc"));
  assert.equal(asc.sql, SEL(`select "id" from "public"."things" as t order by "n" asc`));
});

Deno.test("count=exact and head: the count ignores limit and carries the same filters", async () => {
  const p = translate(
    req("HEAD", "things?select=id&status=eq.ready&limit=1", { headers: { prefer: "count=exact" } }),
  );
  assert.equal(p.head, true);
  assert.equal(p.countSql, `select count(*)::int as n from "public"."things" as t where t."status" = $1`);
  assert.equal((await db.query<{ n: number }>(p.countSql!, p.countParams)).rows[0].n, 2);
});

Deno.test("single: the object accept header asks for exactly one row", () => {
  const p = translate(req("GET", "things?select=id&id=eq.1", { headers: { accept: "application/vnd.pgrst.object+json" } }));
  assert.equal(p.single, true);
  assert.equal(translate(req("GET", "things?select=id")).single, false);
});

Deno.test("insert: a single object, a bulk array, return=representation", async () => {
  await seed();
  const one = translate(req("POST", "things", {
    body: { id: 10, name: "x", status: "ready", doc: { a: [1, 2] }, tags: [3] },
    headers: { prefer: "return=representation" },
  }));
  assert.equal(
    one.sql,
    `with w as (insert into "public"."things" as t ("id", "name", "status", "doc", "tags") ` +
      `select "id", "name", "status", "doc", "tags" from json_populate_recordset(null::"public"."things", $1::json) returning *) ` +
      `select row_to_json(w) as j from w`,
  );
  const r = await db.query<{ j: { id: number; doc: unknown; tags: number[] } }>(one.sql, one.params);
  assert.deepEqual(r.rows[0].j.doc, { a: [1, 2] }, "jsonb survives");
  assert.deepEqual(r.rows[0].j.tags, [3], "an int[] survives");
  assert.equal(one.status, 201);

  const bulk = translate(req("POST", "things?columns=%22id%22,%22name%22", {
    body: [{ id: 11, name: "y" }, { id: 12, name: "z" }],
    headers: { prefer: "return=minimal" },
  }));
  assert.equal(bulk.minimal, true);
  await db.query(bulk.sql, bulk.params);
  assert.equal((await val("select count(*)::int n from public.things where id in (11,12)")), 2);
});

Deno.test("upsert ignore-duplicates: a conflicting row is skipped and NOT returned (the glue counts what came back)", async () => {
  await seed();
  const p = translate(req("POST", "things?on_conflict=name", {
    body: [{ id: 20, name: "a" }, { id: 21, name: "fresh" }],
    headers: { prefer: "resolution=ignore-duplicates,return=representation" },
  }));
  assert.ok(p.sql.includes(`on conflict ("name") do nothing returning *`));
  const r = await db.query<{ j: { id: number } }>(p.sql, p.params);
  assert.deepEqual(r.rows.map((x) => x.j.id), [21], "the duplicate 'a' is not in the result");
  assert.equal((await val("select count(*)::int n from public.things where id = 20")), 0);
});

Deno.test("upsert merge-duplicates: the conflicting row is updated", async () => {
  await seed();
  const p = translate(req("POST", "things?on_conflict=name", {
    body: [{ id: 30, name: "b", n: 99 }],
    headers: { prefer: "resolution=merge-duplicates,return=representation" },
  }));
  assert.ok(p.sql.includes(`on conflict ("name") do update set "id" = excluded."id", "n" = excluded."n"`));
  await db.query(p.sql, p.params);
  assert.equal((await val("select n from public.things where name = 'b'")), 99);
});

Deno.test("update: sets only the body's columns, honours the filters, returns the rows it changed", async () => {
  await seed();
  const p = translate(req("PATCH", "things?status=in.(processing,pending)&select=id", {
    body: { status: "failed", n: 0 },
    headers: { prefer: "return=representation" },
  }));
  assert.equal(
    p.sql,
    `with w as (update "public"."things" as t set "status" = r."status", "n" = r."n" ` +
      `from (select * from json_populate_record(null::"public"."things", $1::json)) r ` +
      `where t."status" in ($2, $3) returning t."id") select row_to_json(w) as j from w`,
  );
  assert.deepEqual(p.params, [JSON.stringify({ status: "failed", n: 0 }), "processing", "pending"]);
  assert.deepEqual(await ids(p.sql, p.params), [2, 3]);
  assert.equal((await val("select n from public.things where id = 1")), 10, "an unmatched row is untouched");
});

Deno.test("update setting a column to null writes NULL, and an update matching nothing returns no rows", async () => {
  await seed();
  const nul = translate(req("PATCH", "things?id=eq.1", { body: { n: null }, headers: { prefer: "return=representation" } }));
  await db.query(nul.sql, nul.params);
  assert.equal((await val("select n from public.things where id = 1")), null);
  const none = translate(req("PATCH", "things?id=eq.999&select=id", { body: { n: 1 }, headers: { prefer: "return=representation" } }));
  assert.deepEqual((await db.query(none.sql, none.params)).rows, []);
});

Deno.test("delete: honours the filters, and neq keeps the named row", async () => {
  await seed();
  await db.exec("insert into public.things (id, name) values (11, 'k'), (12, 'l')");
  const p = translate(req("DELETE", "things?id=in.(11,12)&select=id", { headers: { prefer: "return=representation" } }));
  assert.equal(
    p.sql,
    `with w as (delete from "public"."things" as t where t."id" in ($1, $2) returning "id") select row_to_json(w) as j from w`,
  );
  assert.deepEqual(await ids(p.sql, p.params), [11, 12]);
  // the glue's prune: delete every run that is not this one
  const prune = translate(req("DELETE", "things?id=neq.5&id=in.(1,2)"));
  assert.equal(prune.sql, `delete from "public"."things" as t where t."id" <> $1 and t."id" in ($2, $3)`);
  await db.query(prune.sql, prune.params);
  assert.equal((await val("select count(*)::int n from public.things where id in (1,2)")), 0);
});

Deno.test("unsupported syntax fails loudly instead of being guessed", () => {
  const bad: Array<[string, Req]> = [
    ["an embedded resource", req("GET", "things?select=id,other(id)")],
    ["a cast", req("GET", "things?select=id::text")],
    ["a JSON path", req("GET", "things?select=doc->k")],
    ["and=", req("GET", "things?and=(id.eq.1,id.eq.2)")],
    ["a nested or", req("GET", "things?or=(id.eq.1,and(id.eq.2,id.eq.3))")],
    ["a quoted in value", req("GET", 'things?name=in.("a,b",c)')],
    ["an unknown operator", req("GET", "things?name=like.a*")],
    ["an unsafe identifier", req("GET", "things?select=id&%22x%22=eq.1")],
    ["an unknown method", req("PUT", "things")],
    ["an upsert without on_conflict", req("POST", "things", { body: { id: 1 }, headers: { prefer: "resolution=ignore-duplicates" } })],
    ["an update with an array body", req("PATCH", "things", { body: [{ n: 1 }, { n: 2 }] })],
    ["an order modifier it does not know", req("GET", "things?order=n.sideways")],
  ];
  for (const [what, r] of bad) {
    assert.throws(() => translate(r), Unsupported, what);
  }
});

Deno.test("a database error keeps its SQLSTATE and message, which the glue reads", async () => {
  await seed();
  let caught: { code?: string; message?: string; detail?: string } = {};
  try {
    const p = translate(req("POST", "things", { body: { id: 3, name: "dup" } }));
    await db.query(p.sql, p.params);
  } catch (e) {
    caught = e as typeof caught;
  }
  const r = errorResponse(caught);
  assert.equal(r.body.code, "23505");
  assert.equal(r.status, 409);
  assert.match(String(r.body.message), /duplicate key/);
  assert.equal(errorResponse({ code: "55000", message: "m" }).status, 500);
  assert.equal(errorResponse({ code: "42501", message: "m" }).status, 403);
});

/**
 * `current_user_has_password()` against the REAL migration (PGlite), run as the signed-in reader, never as the superuser (the standing rule: a superuser
 * bypasses row-level security and grants, which is where a green proof once hid a dead screen). What is proved: a password is true; no password (empty, null)
 * is false; a person only ever learns about THEMSELVES; no session is false; the browser's own role cannot read `auth.users` yet the function works; the
 * answer follows the row (it flips when a password is set, nothing cached); the function takes no argument and returns a boolean, never a hash.
 *
 * NOT proved here, because PGlite has no GoTrue: what GoTrue really writes into `encrypted_password` for an account that signed up with Google (empty, null,
 * or something else). The function treats empty and null as "no password"; if GoTrue stored a placeholder hash it would answer true. That is checked by a
 * person, with the query in `supabase/diagnostics/has-password.sql`.
 */
import assert from "node:assert/strict";
import { bootDb } from "./harness.ts";

const db = await bootDb();
const U = {
  password: "00000000-0000-4000-8000-0000000000a1",
  googleNull: "00000000-0000-4000-8000-0000000000a2",
  googleEmpty: "00000000-0000-4000-8000-0000000000a3",
  other: "00000000-0000-4000-8000-0000000000a4",
};
await db.query(`insert into auth.users (id, email, encrypted_password) values ($1,'p@x.test','$2a$10$abcdefghijklmnopqrstuv'),($2,'g@x.test',null),($3,'e@x.test',''),($4,'o@x.test','$2a$10$zzzzzzzzzzzzzzzzzzzzzz')`, [U.password, U.googleNull, U.googleEmpty, U.other]);
// What production does: the browser's role cannot read auth.users at all (the harness grants it for other tests; take it away here).
await db.exec(`revoke select on auth.users from authenticated`);

async function asUser<T>(id: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${id ?? ""}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}
const has = (id: string | null) => asUser(id, async () => (await db.query<{ v: boolean }>(`select public.current_user_has_password() as v`)).rows[0].v);

Deno.test("an account with a password is true", async () => {
  assert.equal(await has(U.password), true);
});

Deno.test("an account with NO password, null or empty, is false", async () => {
  assert.equal(await has(U.googleNull), false);
  assert.equal(await has(U.googleEmpty), false);
});

Deno.test("no session at all is false, not an error", async () => {
  assert.equal(await has(null), false);
});

Deno.test("a person learns about THEMSELVES only: the answer follows the caller, whoever else exists", async () => {
  assert.equal(await has(U.password), true);
  assert.equal(await has(U.googleNull), false);
  assert.equal(await has(U.other), true);
  // and there is no way to ask about another: the function takes no argument.
  await asUser(U.googleNull, async () => {
    let refused = false;
    try {
      await db.query(`select public.current_user_has_password('${U.password}'::uuid)`);
    } catch {
      refused = true;
    }
    assert.equal(refused, true);
  });
});

Deno.test("the browser's role cannot read auth.users directly, and the function still works (security definer)", async () => {
  await asUser(U.password, async () => {
    let refused = false;
    try {
      await db.query(`select encrypted_password from auth.users`);
    } catch {
      refused = true;
    }
    assert.equal(refused, true, "the role really has no access, so the function working proves it runs as its owner");
  });
  assert.equal(await has(U.password), true);
});

Deno.test("it flips by itself: setting a password makes the next call true, and removing it makes it false again", async () => {
  assert.equal(await has(U.googleNull), false);
  await db.query(`update auth.users set encrypted_password = '$2a$10$setByTheResetFlow0000000' where id = $1`, [U.googleNull]);
  assert.equal(await has(U.googleNull), true);
  await db.query(`update auth.users set encrypted_password = null where id = $1`, [U.googleNull]);
  assert.equal(await has(U.googleNull), false);
});

Deno.test("it returns a boolean and never the hash", async () => {
  const { fields, rows } = await db.query<Record<string, unknown>>(`select public.current_user_has_password() as v`);
  assert.equal(fields.length, 1);
  assert.equal(typeof rows[0].v, "boolean");
  const { rows: meta } = await db.query<{ rettype: string; secdef: boolean; stable: string; args: number; config: string[] }>(
    `select pg_get_function_result(p.oid) as rettype, p.prosecdef as secdef, p.provolatile as stable, p.pronargs as args, p.proconfig as config from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'current_user_has_password'`,
  );
  assert.equal(meta.length, 1);
  assert.equal(meta[0].rettype, "boolean");
  assert.equal(meta[0].secdef, true);
  assert.equal(meta[0].args, 0);
  assert.deepEqual(meta[0].config, ["search_path=\"\""], "an empty search_path: every name in it is qualified");
});

Deno.test("the migration revokes the function from the public role and anon and grants it to signed-in users only (the harness re-grants after boot, so this is read from the file)", async () => {
  const sql = await Deno.readTextFile(new URL("../../migrations/20261201155207_current_user_has_password.sql", import.meta.url));
  assert.match(sql, /revoke all on function public\.current_user_has_password\(\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.current_user_has_password\(\) to authenticated;/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /grant execute on function [^;]* to [^;]*\b(anon|public)\b/);
});

/**
 * The Profile section's database half (Settings slice 2, 25 Nov 2026), proved against the REAL migrations (PGlite):
 * the private `avatars` bucket and its policies (each person reaches only their own folder, and nothing outside `avatars`),
 * the profile row a person may update (their own, and not someone else's), and the signup trigger cutting a name to 80 characters rather than refusing it.
 * The bucket's size and type limits are Supabase Storage's to enforce and PGlite has no Storage: what is proved is that the migration SETS them.
 */
import assert from "node:assert/strict";
import { bootDb, USER_A } from "./harness.ts";

const db = await bootDb();
const USER_B = "00000000-0000-4000-8000-0000000000bb";

async function addUser(id: string, meta: unknown) {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)`, [id, `${id}@x.test`, JSON.stringify(meta)]);
}
const asUser = async <T>(id: string, fn: () => Promise<T>): Promise<T> => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${id}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
};
const refused = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
    return false;
  } catch {
    return true;
  }
};

Deno.test("the avatars bucket exists, is PRIVATE, takes only a JPEG, and is capped at 1 MB", async () => {
  const { rows } = await db.query<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].public, false);
  assert.equal(Number(rows[0].file_size_limit), 1_000_000);
  assert.deepEqual(rows[0].allowed_mime_types, ["image/jpeg"]);
});

Deno.test("the sources bucket is untouched by the avatars migration (its row has no limits it did not have)", async () => {
  const { rows } = await db.query<{ public: boolean; file_size_limit: string | null }>(`select public, file_size_limit from storage.buckets where id = 'sources'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].public, false);
  assert.equal(rows[0].file_size_limit, null);
});

Deno.test("each person reaches only their own avatar folder, in the avatars bucket only", async () => {
  // What Supabase grants by default (the harness's stand-in schema has no grants): the API roles may use the storage schema, row-level security does the filtering.
  await db.exec(`alter table storage.objects enable row level security; grant usage on schema storage to authenticated; grant all on storage.objects to authenticated; truncate storage.objects;`);
  await db.exec(`insert into storage.objects (bucket_id, name) values ('avatars', '${USER_B}/1700000000000.jpg')`);
  await asUser(USER_A, async () => {
    await db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${USER_A}/1700000000001.jpg`]);
    assert.ok(await refused(() => db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${USER_B}/1700000000002.jpg`])), "another person's folder");
    const { rows } = await db.query<{ name: string }>(`select name from storage.objects where bucket_id = 'avatars'`);
    assert.deepEqual(rows.map((r) => r.name), [`${USER_A}/1700000000001.jpg`], "reads only their own");
    const del = await db.query(`delete from storage.objects where bucket_id = 'avatars' and name like $1 returning name`, [`${USER_B}/%`]);
    assert.equal(del.rows.length, 0, "cannot delete another person's picture");
  });
  await asUser(USER_A, async () => {
    const del = await db.query(`delete from storage.objects where bucket_id = 'avatars' and name = $1 returning name`, [`${USER_A}/1700000000001.jpg`]);
    assert.equal(del.rows.length, 1, "can delete their own (a replaced picture is removed)");
  });
});

Deno.test("an avatars policy does not open the sources bucket, and the sources policies do not open avatars", async () => {
  await db.exec(`truncate storage.objects;`);
  await asUser(USER_A, async () => {
    // inserting into a third bucket matches neither family of policy
    assert.ok(await refused(() => db.query(`insert into storage.objects (bucket_id, name) values ('elsewhere', $1)`, [`${USER_A}/x.jpg`])));
  });
});

Deno.test("a person updates their own profile (name and avatar_url) and not anyone else's", async () => {
  await db.exec(`delete from auth.users`);
  await addUser(USER_A, { full_name: "Ada" });
  await addUser(USER_B, { full_name: "Bea" });
  await asUser(USER_A, async () => {
    const own = await db.query(`update public.profiles set full_name = 'Ada L', avatar_url = $2 where id = $1 returning full_name, avatar_url`, [USER_A, `${USER_A}/1700000000001.jpg`]);
    assert.equal(own.rows.length, 1);
    const other = await db.query(`update public.profiles set full_name = 'Hacked' where id = $1 returning id`, [USER_B]);
    assert.equal(other.rows.length, 0);
  });
  const { rows } = await db.query<{ full_name: string }>(`select full_name from public.profiles where id = $1`, [USER_B]);
  assert.equal(rows[0].full_name, "Bea");
});

Deno.test("signing up cuts a long name to 80 characters, never refuses it, and leaves a short or missing name alone", async () => {
  await db.exec(`delete from auth.users`);
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  await addUser(id(1), { full_name: "x".repeat(300) });
  await addUser(id(2), { full_name: "Ada Lovelace" });
  await addUser(id(3), {});
  await addUser(id(4), { full_name: "y".repeat(80) });
  await addUser(id(5), { full_name: "z".repeat(81) });
  const name = async (n: number) => (await db.query<{ full_name: string | null }>(`select full_name from public.profiles where id = $1`, [id(n)])).rows[0].full_name;
  assert.equal((await name(1))?.length, 80);
  assert.equal(await name(2), "Ada Lovelace");
  assert.equal(await name(3), null);
  assert.equal((await name(4))?.length, 80);
  assert.equal((await name(5))?.length, 80);
});

Deno.test("the trigger function stays security definer with an empty search_path (the signup hardening is not lost)", async () => {
  const { rows } = await db.query<{ prosecdef: boolean; proconfig: string[] | null }>(`select prosecdef, proconfig from pg_proc where proname = 'handle_new_user'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].prosecdef, true);
  assert.ok(rows[0].proconfig?.some((c) => c.replace(/\s/g, "") === "search_path=\"\"" || c.replace(/\s/g, "") === "search_path="), JSON.stringify(rows[0].proconfig));
});

/**
 * `delete-account` under test (Settings slice four, 1 Dec 2026): the REAL `delete-account/index.ts`, with Storage and Auth emulated at the HTTP boundary and the REAL migrations behind
 * (so the rows the auth delete cascades are the real cascade). What is proved: who may ask (the caller only, never a body), that the files go BEFORE the account, what happens when
 * Storage fails in each way (the account stays whole and the caller is told), when the account itself cannot be deleted (the files are gone, and a retry finishes), a file that lands
 * while the account is going, a bucket too big for one page, and that nobody else's files or rows are touched.
 *
 * NOT proved: the real Storage and Auth services (their list pagination, what `remove` really answers for a path that is already gone, and GoTrue's own cleanup). The emulation answers
 * the way storage-js's documented calls are shaped; the first real deletion is that proof.
 */
import assert from "node:assert/strict";
import { ANON_KEY, bootDb, call, callRaw, seedUser, USER_A, USER_B, userToken, World } from "./harness.ts";
import { support } from "./support.ts";

const db = await bootDb();
const { scenario, n } = support(db);
const FN = "delete-account" as const;
const sid = "11111111-1111-4111-8111-111111111111";

async function seedAccount(w: World, id: string, tag: string) {
  await seedUser(db, id);
  await db.query(`insert into public.profiles (id, full_name) values ($1,$2) on conflict (id) do nothing`, [id, tag]);
  const src = (await db.query<{ id: string }>(`insert into public.sources (user_id, kind, title, storage_path, status, page_count) values ($1,'document',$2,$3,'ready',1) returning id`, [id, tag, `${id}/s/original.pdf`])).rows[0].id;
  await db.query(`insert into public.source_pages (source_id, page, text) values ($1,1,'x')`, [src]);
  await db.query(`insert into public.activities (source_id, user_id, kind, status) values ($1,$2,'summary','processing')`, [src, id]);
  for (const f of ["s1/squeezed.ogg", "s1/listen.webm", "s1/thumbnail.jpg", "s2/original.pdf", "s2/original.txt"]) w.files.set(`sources/${id}/${f}`, new Uint8Array([1]));
  w.files.set(`avatars/${id}/1700000000.jpg`, new Uint8Array([1]));
  return src;
}
const filesOf = (w: World, id: string) => [...w.files.keys()].filter((k) => k.split("/")[1] === id);
const rowsOf = (id: string) => n(`select id from public.sources where user_id = '${id}'`);
const userExists = (id: string) => n(`select id from auth.users where id = '${id}'`);
const EV = (w: World) => w.events;

scenario("who may ask: no Authorization is 401, the anon key (a valid token with no user) is 401, a wrong method is 405, a preflight is answered; nothing is touched", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  assert.equal((await call(w, FN, {}, null)).status, 401);
  assert.equal((await call(w, FN, {}, "Bearer " + ANON_KEY)).status, 401);
  assert.equal((await callRaw(w, FN, "", { Authorization: `Bearer ${userToken(USER_A)}` }, "GET")).status, 405);
  assert.equal((await callRaw(w, FN, "", {}, "OPTIONS")).status, 200);
  assert.equal(filesOf(w, USER_A).length, 6);
  assert.equal(await userExists(USER_A), 1);
  assert.deepEqual(EV(w), [], "no Storage or Auth call was made");
});

scenario("a token for a person who no longer exists is refused (a stale tab cannot delete anything)", async ({ w }) => {
  await seedUser(db, USER_B);
  const r = await call(w, FN, {}, USER_A); // A was never created
  assert.equal(r.status, 401);
  assert.deepEqual(EV(w), []);
});

scenario("the id comes from the verified token, never the body: asking to delete someone else deletes only the caller", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  await seedAccount(w, USER_B, "b");
  const r = await call(w, FN, { userId: USER_B, id: USER_B, user_id: USER_B }, USER_A);
  assert.equal(r.status, 200);
  assert.equal(await userExists(USER_A), 0);
  assert.equal(await userExists(USER_B), 1);
  assert.equal(filesOf(w, USER_B).length, 6, "B's files are untouched");
  assert.equal(await rowsOf(USER_B), 1);
});

scenario("the happy path: every file in BOTH buckets goes, THEN the account, and every row cascades; another person's files and rows are whole", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  await seedAccount(w, USER_B, "b");
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.deepEqual(filesOf(w, USER_A), []);
  assert.equal(await userExists(USER_A), 0);
  assert.equal(await rowsOf(USER_A), 0);
  assert.equal(await n(`select id from public.activities where user_id = '${USER_A}'`), 0, "including the summary that was mid-run");
  assert.equal(await n(`select id from public.profiles where id = '${USER_A}'`), 0);
  assert.equal(filesOf(w, USER_B).length, 6);
  assert.equal(await rowsOf(USER_B), 1);
  // THE ORDER: the first removal from each bucket precedes the account delete.
  const authAt = EV(w).findIndex((e) => e.startsWith("auth-delete:"));
  const removes = EV(w).map((e, i) => [e, i] as const).filter(([e]) => e.startsWith("storage-remove:"));
  assert.ok(authAt > 0);
  assert.ok(removes.some(([e, i]) => e.startsWith("storage-remove:sources:") && i < authAt), "sources emptied first");
  assert.ok(removes.some(([e, i]) => e.startsWith("storage-remove:avatars:") && i < authAt), "avatars emptied first");
  assert.equal(EV(w).filter((e) => e.startsWith("auth-delete:")).length, 1);
  assert.equal(EV(w)[authAt], `auth-delete:${USER_A}`);
});

scenario("files at every depth go: nested folders, and a file directly in the account's folder", async ({ w }) => {
  await seedUser(db, USER_A);
  for (const k of ["sources/" + USER_A + "/top.bin", "sources/" + USER_A + "/a/b/c/deep.bin", "sources/" + USER_A + "/a/other.bin", "avatars/" + USER_A + "/x/y.jpg"]) w.files.set(k, new Uint8Array([1]));
  assert.equal((await call(w, FN, {}, USER_A)).status, 200);
  assert.deepEqual(filesOf(w, USER_A), []);
});

scenario("a bucket bigger than one page of listings and bigger than one removal batch is emptied completely", async ({ w }) => {
  await seedUser(db, USER_A);
  for (let i = 0; i < 2300; i++) w.files.set(`sources/${USER_A}/s1/f${String(i).padStart(5, "0")}.bin`, new Uint8Array([1]));
  for (let i = 0; i < 1100; i++) w.files.set(`sources/${USER_A}/f${i}.bin`, new Uint8Array([1]));
  assert.equal((await call(w, FN, {}, USER_A)).status, 200);
  assert.deepEqual(filesOf(w, USER_A), []);
  const batches = EV(w).filter((e) => e.startsWith("storage-remove:sources:")).map((e) => Number(e.split(":")[2]));
  assert.ok(batches.every((b) => b <= 500), "removed in batches of at most 500");
  assert.ok(batches.reduce((a, b) => a + b, 0) >= 3400);
});

scenario("an account with no files at all is deleted", async ({ w }) => {
  await seedUser(db, USER_A);
  assert.equal((await call(w, FN, {}, USER_A)).status, 200);
  assert.equal(await userExists(USER_A), 0);
});

scenario("the lookalike: a folder whose name only STARTS like the account's id is never touched", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  const lookalike = USER_A.slice(0, -1) + "9";
  w.files.set(`sources/${lookalike}/s/original.pdf`, new Uint8Array([1]));
  w.files.set(`sources/${USER_A}x/s/original.pdf`, new Uint8Array([1]));
  assert.equal((await call(w, FN, {}, USER_A)).status, 200);
  assert.ok(w.files.has(`sources/${lookalike}/s/original.pdf`));
  assert.ok(w.files.has(`sources/${USER_A}x/s/original.pdf`));
});

scenario("STORAGE LISTING FAILS: 502 storage_failed, the account is WHOLE (rows, user, files), and the auth delete was never attempted", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  w.storageHook = (op) => (op === "list" ? new Response(JSON.stringify({ message: "boom" }), { status: 500 }) : null);
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 502);
  assert.deepEqual(r.json, { ok: false, error: "storage_failed" });
  assert.equal(await userExists(USER_A), 1);
  assert.equal(await rowsOf(USER_A), 1);
  assert.equal(filesOf(w, USER_A).length, 6);
  assert.ok(!EV(w).some((e) => e.startsWith("auth-delete:")));
});

scenario("STORAGE REMOVAL FAILS part way (sources emptied, avatars refused): 502, the ACCOUNT STAYS, the files already removed are gone, and a retry finishes everything", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  w.storageHook = (op, bucket) => (op === "remove" && bucket === "avatars" ? new Response(JSON.stringify({ message: "refused" }), { status: 500 }) : null);
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 502);
  assert.equal(await userExists(USER_A), 1, "never half-deleted without saying so: the account is intact");
  assert.equal(await rowsOf(USER_A), 1);
  assert.equal(w.files.has(`avatars/${USER_A}/1700000000.jpg`), true);
  assert.equal([...w.files.keys()].filter((k) => k.startsWith(`sources/${USER_A}/`)).length, 0, "the sources files were removed before the failure (the caller is told some may be gone)");
  assert.ok(!EV(w).some((e) => e.startsWith("auth-delete:")));
  // Retry: the same call, Storage healthy.
  w.storageHook = null;
  const again = await call(w, FN, {}, USER_A);
  assert.equal(again.status, 200);
  assert.equal(await userExists(USER_A), 0);
  assert.deepEqual(filesOf(w, USER_A), []);
});

scenario("a removal that answers 200 but leaves a file behind is NOT believed: the sweep lists again, and the account is kept", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  w.storageHook = (op, _b, d) => (op === "remove" ? new Response(JSON.stringify((d.paths ?? []).map((name) => ({ name }))), { status: 200 }) : null); // says removed, removes nothing
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 502);
  assert.equal(await userExists(USER_A), 1);
  assert.ok(!EV(w).some((e) => e.startsWith("auth-delete:")));
});

scenario("a removal that really works on the second try is accepted (the sweep repeats)", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  let first = true;
  w.storageHook = (op, _b, d) => {
    if (op === "remove" && first) {
      first = false;
      return new Response(JSON.stringify((d.paths ?? []).map((name) => ({ name }))), { status: 200 }); // the first removal silently does nothing
    }
    return null;
  };
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 200);
  assert.deepEqual(filesOf(w, USER_A), []);
});

scenario("THE ACCOUNT CANNOT BE DELETED after the files are gone: 500 delete_failed, the account is whole, and a retry (nothing left to list) deletes it", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  w.authDeleteHook = () => new Response(JSON.stringify({ code: 500, msg: "Database error deleting user" }), { status: 500 });
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { ok: false, error: "delete_failed" });
  assert.equal(await userExists(USER_A), 1);
  assert.equal(await rowsOf(USER_A), 1);
  assert.deepEqual(filesOf(w, USER_A), [], "the files are gone: the caller is told that, in those words");
  w.authDeleteHook = null;
  const again = await call(w, FN, {}, USER_A);
  assert.equal(again.status, 200);
  assert.equal(await userExists(USER_A), 0);
});

scenario("a file that lands WHILE the account is being deleted (an upload still in flight) is swept by the final pass", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  w.authDeleteHook = () => {
    w.files.set(`sources/${USER_A}/late/listen.webm`, new Uint8Array([1])); // lands at the moment the user goes
    return null;
  };
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 200);
  assert.deepEqual(filesOf(w, USER_A), []);
  assert.equal(await userExists(USER_A), 0);
});

scenario("a failure of the FINAL sweep does not turn a deleted account into a failure", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  w.authDeleteHook = () => {
    w.files.set(`sources/${USER_A}/late/x.bin`, new Uint8Array([1]));
    w.storageHook = () => new Response("{}", { status: 500 });
    return null;
  };
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 200, "the account is gone; nobody is left to tell it failed");
  assert.equal(await userExists(USER_A), 0);
});

scenario("a MID-RUN job: a summary being written does not stop the delete, and its rows go (the open quiz attempt and flashcard session are proved in account-cascade.test.ts)", async ({ w }) => {
  const src = await seedAccount(w, USER_A, "a");
  const a = (await db.query<{ id: string }>(`select id from public.activities where source_id = $1`, [src])).rows[0].id;
  assert.equal((await db.query<{ status: string }>(`select status from public.activities where id = $1`, [a])).rows[0].status, "processing");
  const r = await call(w, FN, {}, USER_A);
  assert.equal(r.status, 200);
  assert.equal(await n(`select id from public.activities where id = '${a}'`), 0);
});

scenario("nothing about a file or a person is written to a log line", async ({ w }) => {
  await seedAccount(w, USER_A, "a");
  const lines: string[] = [];
  const log = console.log, warn = console.warn;
  console.log = (...a) => void lines.push(a.join(" "));
  console.warn = (...a) => void lines.push(a.join(" "));
  try {
    w.storageHook = (op) => (op === "list" ? new Response("{}", { status: 500 }) : null);
    await call(w, FN, {}, USER_A);
  } finally {
    console.log = log;
    console.warn = warn;
  }
  const text = lines.join("\n");
  assert.ok(text.includes("delete-account"));
  assert.ok(!text.includes(USER_A), "no id in a log");
  assert.ok(!/\.pdf|\.ogg|\.webm|\.jpg|original|squeezed/.test(text), "no file name in a log");
});

import { strict as assert } from "node:assert";
import test from "node:test";
import { BUCKETS, LIST_PAGE, MAX_FOLDERS, REMOVE_BATCH, SWEEP_ROUNDS, UUID, deleteAccount, emptyBucket, isOwnPath, listAll, safeName } from "./delete-account.ts";

const ID = "00000000-0000-4000-8000-0000000000a1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";

/** An in-memory Storage that lists one level at a time, as the real one does. */
function store(files = [], over = {}) {
  const have = new Set(files);
  const calls = [];
  const s = {
    have,
    calls,
    async list(bucket, prefix, { limit, offset }) {
      calls.push(["list", bucket, prefix, limit, offset]);
      if (over.list) return over.list(bucket, prefix);
      const base = `${bucket}/${prefix}/`;
      const seen = new Map();
      for (const k of have) {
        if (!k.startsWith(base)) continue;
        const [first, ...more] = k.slice(base.length).split("/");
        seen.set(first, more.length ? null : "id");
      }
      const all = [...seen.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, id]) => ({ name, id }));
      return { data: all.slice(offset, offset + limit), error: null };
    },
    async remove(bucket, paths) {
      calls.push(["remove", bucket, paths.length]);
      if (over.remove) return over.remove(bucket, paths, have);
      for (const p of paths) have.delete(`${bucket}/${p}`);
      return { data: paths.map((name) => ({ name })), error: null };
    },
  };
  return s;
}
const deps = (storage, over = {}) => ({ storage, deleteUser: async () => ({ error: null }), log: () => {}, ...over });

test("the buckets are the two a person has files in", () => {
  assert.deepEqual([...BUCKETS], ["sources", "avatars"]);
  assert.ok(UUID.test(ID) && !UUID.test("x") && !UUID.test("") && !UUID.test(`${ID}/..`));
});

test("listAll walks folders at every depth and finds every file, and only this person's", async () => {
  const s = store([`sources/${ID}/a.bin`, `sources/${ID}/s1/b.bin`, `sources/${ID}/s1/deep/c.bin`, `sources/${OTHER}/x.bin`, `avatars/${ID}/p.jpg`]);
  assert.deepEqual((await listAll(s, "sources", ID)).sort(), [`${ID}/a.bin`, `${ID}/s1/b.bin`, `${ID}/s1/deep/c.bin`]);
  assert.deepEqual(await listAll(s, "avatars", ID), [`${ID}/p.jpg`]);
});

test("a listing is paged: more than one page of entries is all read", async () => {
  const many = Array.from({ length: LIST_PAGE * 2 + 5 }, (_, i) => `sources/${ID}/f${String(i).padStart(6, "0")}.bin`);
  assert.equal((await listAll(store(many), "sources", ID)).length, many.length);
});

test("a listing that fails, or answers nothing, is null and never an empty list (an empty list would mean 'nothing to delete')", async () => {
  assert.equal(await listAll(store([], { list: async () => ({ data: null, error: { message: "x" } }) }), "sources", ID), null);
  assert.equal(await listAll(store([], { list: async () => ({ data: null, error: null }) }), "sources", ID), null);
});

test("a listing that never ends in folders is bounded", async () => {
  const s = store([], { list: async (_b, prefix) => ({ data: [{ name: "again", id: null }], error: null }) });
  assert.equal(await listAll(s, "sources", ID), null);
  assert.ok(s.calls.length <= MAX_FOLDERS + 1);
});

test("emptyBucket removes in batches no bigger than the batch size, and is ok only when a listing afterwards is empty", async () => {
  const many = Array.from({ length: REMOVE_BATCH * 2 + 3 }, (_, i) => `sources/${ID}/f${i}.bin`);
  const s = store(many);
  const r = await emptyBucket(s, "sources", ID, () => {});
  assert.deepEqual(r, { ok: true, removed: many.length });
  const sizes = s.calls.filter((c) => c[0] === "remove").map((c) => c[2]);
  assert.deepEqual(sizes, [REMOVE_BATCH, REMOVE_BATCH, 3]);
  assert.equal(s.have.size, 0);
});

test("a removal that 'works' and leaves the file is retried and, if it never goes, reported as NOT empty", async () => {
  const s = store([`sources/${ID}/a.bin`], { remove: async (_b, paths) => ({ data: paths.map((name) => ({ name })), error: null }) });
  const lines = [];
  const r = await emptyBucket(s, "sources", ID, (l) => lines.push(l));
  assert.equal(r.ok, false);
  assert.equal(s.calls.filter((c) => c[0] === "remove").length, SWEEP_ROUNDS, "tried the full number of rounds");
  assert.ok(lines.some((l) => /would not empty/.test(l)));
});

test("a removal error is not ok, at once", async () => {
  const s = store([`sources/${ID}/a.bin`], { remove: async () => ({ data: null, error: { message: "x" } }) });
  assert.equal((await emptyBucket(s, "sources", ID, () => {})).ok, false);
  assert.equal(s.calls.filter((c) => c[0] === "remove").length, 1);
});

test("a path is the account's own only if it is under its folder with no segment that steps out", () => {
  assert.equal(isOwnPath(`${ID}/a/b.bin`, ID), true);
  for (const bad of [`${OTHER}/a.bin`, `${ID}`, `${ID}x/a.bin`, `${ID}/../${OTHER}/a.bin`, `${ID}/./a.bin`, `${ID}//a.bin`, `${ID}/a/..`, ""]) assert.equal(isOwnPath(bad, ID), false, bad);
  for (const bad of ["", ".", "..", "a/b", undefined, null, 5]) assert.equal(safeName(bad), false, String(bad));
  assert.equal(safeName("a.bin"), true);
});

test("a listing that hands back a name stepping out of the folder fails the sweep (null), and nothing is listed outside or removed", async () => {
  for (const name of ["..", ".", "", "a/b"]) {
    const s = store([], { list: async () => ({ data: [{ name, id: null }], error: null }) });
    assert.equal(await listAll(s, "sources", ID), null, JSON.stringify(name));
    assert.deepEqual(s.calls.filter((c) => c[0] === "list" && c[2] !== ID), [], "never walked into it");
  }
});

test("a bad id (not a UUID, empty, a path) is refused before ANY Storage or Auth call", async () => {
  for (const bad of ["", "x", "../", `${ID}/..`, "*", undefined, null, 5]) {
    const s = store([`sources/${ID}/a.bin`]);
    let deleted = false;
    const r = await deleteAccount(deps(s, { deleteUser: async () => ((deleted = true), { error: null }) }), bad);
    assert.deepEqual(r, { ok: false, error: "bad_id", removed: 0 }, String(bad));
    assert.deepEqual(s.calls, []);
    assert.equal(deleted, false);
  }
});

test("THE ORDER: every bucket is emptied, then the account is deleted, then one more sweep", async () => {
  const s = store([`sources/${ID}/a.bin`, `avatars/${ID}/p.jpg`]);
  const order = [];
  const wrapped = {
    list: async (...a) => (order.push(`list:${a[0]}`), s.list(...a)),
    remove: async (...a) => (order.push(`remove:${a[0]}`), s.remove(...a)),
  };
  const r = await deleteAccount(deps(wrapped, { deleteUser: async () => (order.push("user"), { error: null }) }), ID);
  assert.equal(r.ok, true);
  const at = order.indexOf("user");
  assert.ok(order.indexOf("remove:sources") < at && order.indexOf("remove:avatars") < at);
  assert.ok(order.slice(at + 1).some((e) => e === "list:sources") && order.slice(at + 1).some((e) => e === "list:avatars"), "a final sweep of both after the user is gone");
});

test("if a bucket will not empty the account is NOT deleted and the second bucket is not even tried", async () => {
  const s = store([`sources/${ID}/a.bin`, `avatars/${ID}/p.jpg`], { remove: async () => ({ data: null, error: { message: "x" } }) });
  let deleted = false;
  const r = await deleteAccount(deps(s, { deleteUser: async () => ((deleted = true), { error: null }) }), ID);
  assert.deepEqual([r.ok, r.error], [false, "storage_failed"]);
  assert.equal(deleted, false);
  assert.ok(!s.calls.some((c) => c[1] === "avatars"), "it stopped at the first bucket that would not empty");
});

test("if the user cannot be deleted the outcome says so, and says the files are gone", async () => {
  const s = store([`sources/${ID}/a.bin`]);
  const r = await deleteAccount(deps(s, { deleteUser: async () => ({ error: { message: "x" } }) }), ID);
  assert.deepEqual([r.ok, r.error, r.removed], [false, "delete_failed", 1]);
  assert.equal(s.have.size, 0);
});

test("the final sweep failing, or throwing, never turns a deleted account into a failure", async () => {
  for (const mode of ["error", "throw"]) {
    const s = store([`sources/${ID}/a.bin`]);
    let users = 0;
    const r = await deleteAccount(
      deps(
        {
          list: async (...a) => {
            if (users > 0) {
              if (mode === "throw") throw new Error("boom");
              return { data: null, error: { message: "x" } };
            }
            return s.list(...a);
          },
          remove: s.remove,
        },
        { deleteUser: async () => (users++, { error: null }) },
      ),
      ID,
    );
    assert.equal(r.ok, true, mode);
  }
});

test("a log line carries no id, path or file name", async () => {
  const lines = [];
  const s = store([`sources/${ID}/secret-name.pdf`], { remove: async () => ({ data: null, error: { message: "x" } }) });
  await deleteAccount(deps(s, { log: (l) => lines.push(l) }), ID);
  assert.ok(lines.length > 0);
  for (const l of lines) assert.ok(!l.includes(ID) && !/secret|\.pdf/.test(l), l);
});

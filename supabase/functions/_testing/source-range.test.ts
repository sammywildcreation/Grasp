/**
 * The range a reader picks on an audio source ("Select Part", 10 Nov 2026) is stored on the source row, and the table itself refuses a
 * range that makes no sense: both columns set or both null, "to" after "from", and inside the file's length. This proves that against
 * the REAL migrations (PGlite), because the action and the screen both check the same rules and the table is what holds if either is
 * ever wrong. It is not an Edge Function test; it lives here because this is where the real schema runs.
 */
import assert from "node:assert/strict";
import { bootDb, resetDb, seedAudio, USER_A } from "./harness.ts";

const db = await bootDb();

/** A fresh audio source whose length is `duration` ms (null: not yet known, as before transcription finishes). */
async function source(duration: number | null): Promise<string> {
  await resetDb(db);
  const id = await seedAudio(db, USER_A);
  if (duration !== null) await db.query(`update public.sources set duration_ms = $2 where id = $1`, [id, duration]);
  return id;
}

/** Sets a range and says what became of it: "ok", or the name of the constraint that refused it. */
async function setRange(id: string, start: number | null, end: number | null): Promise<string> {
  try {
    await db.query(`update public.sources set range_start_ms = $2, range_end_ms = $3 where id = $1`, [id, start, end]);
    return "ok";
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    return m.includes("sources_range_valid") ? "sources_range_valid" : m;
  }
}

const stored = async (id: string) =>
  (await db.query<{ range_start_ms: number | null; range_end_ms: number | null }>(`select range_start_ms, range_end_ms from public.sources where id = $1`, [id])).rows[0];

Deno.test("range: a new source has none, and none is the whole file", async () => {
  const id = await source(80_000);
  assert.deepEqual(await stored(id), { range_start_ms: null, range_end_ms: null });
  assert.equal(await setRange(id, null, null), "ok");
});

Deno.test("range: a range inside the file is stored, up to and including the very end", async () => {
  const id = await source(80_000);
  assert.equal(await setRange(id, 20_000, 50_000), "ok");
  assert.deepEqual(await stored(id), { range_start_ms: 20_000, range_end_ms: 50_000 });
  assert.equal(await setRange(id, 0, 80_000), "ok", "the whole file, and exactly its length, is inside it");
  assert.equal(await setRange(id, 79_000, 80_000), "ok");
});

Deno.test("range: 'to' must be AFTER 'from': equal and earlier are refused, and the old range survives a refusal", async () => {
  const id = await source(80_000);
  assert.equal(await setRange(id, 20_000, 50_000), "ok");
  assert.equal(await setRange(id, 30_000, 30_000), "sources_range_valid", "equal");
  assert.equal(await setRange(id, 50_000, 20_000), "sources_range_valid", "before");
  assert.deepEqual(await stored(id), { range_start_ms: 20_000, range_end_ms: 50_000 }, "a refused write changed nothing");
});

Deno.test("range: nothing before the start of the file", async () => {
  const id = await source(80_000);
  assert.equal(await setRange(id, -1, 5_000), "sources_range_valid");
});

Deno.test("range: nothing past the end of the file", async () => {
  const id = await source(80_000);
  assert.equal(await setRange(id, 20_000, 80_001), "sources_range_valid", "a millisecond past the end");
  assert.equal(await setRange(id, 90_000, 100_000), "sources_range_valid", "wholly past it");
});

Deno.test("range: a source whose length is not known yet cannot hold one: there is nothing to check it against", async () => {
  const id = await source(null);
  assert.equal(await setRange(id, 0, 1_000), "sources_range_valid");
});

Deno.test("range: both columns or neither: one on its own is refused", async () => {
  const id = await source(80_000);
  assert.equal(await setRange(id, 20_000, null), "sources_range_valid");
  assert.equal(await setRange(id, null, 50_000), "sources_range_valid");
});

Deno.test("range: Clear sets both back to null, and that is always allowed", async () => {
  const id = await source(80_000);
  await setRange(id, 20_000, 50_000);
  assert.equal(await setRange(id, null, null), "ok");
  assert.deepEqual(await stored(id), { range_start_ms: null, range_end_ms: null });
});

Deno.test("range: the length cannot be changed to one the stored range would run past", async () => {
  const id = await source(80_000);
  await setRange(id, 20_000, 50_000);
  await assert.rejects(db.query(`update public.sources set duration_ms = 40_000 where id = $1`, [id]), /sources_range_valid/);
  await db.query(`update public.sources set duration_ms = 60_000 where id = $1`, [id]);
});

Deno.test("range: it goes with the source: deleting the source deletes it (it is a column of the row, with no cascade to forget)", async () => {
  const id = await source(80_000);
  await setRange(id, 20_000, 50_000);
  await db.query(`delete from public.sources where id = $1`, [id]);
  assert.equal((await db.query(`select 1 from public.sources where id = $1`, [id])).rows.length, 0);
});

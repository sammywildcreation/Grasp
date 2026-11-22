/**
 * Getting a file to storage and what to do about each way it fails (22 Nov 2026, Sam). The rules, run for real with fakes for the network:
 * Try again retries the UPLOAD with the same row and token, a row whose file never arrived is deleted, a row whose file is up is kept.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { abandon, transfer } from "./upload-transfer.ts";

const MIB = 1024 * 1024;
const apiError = (status) => Object.assign(new Error("storage said no"), { status });

function rig(over = {}) {
  const log = { made: 0, sent: [], dropped: [] };
  const t = { ticket: null, fileUp: false, failed: false };
  const deps = { readable: async () => true, online: () => true, drop: (id) => log.dropped.push(id), ...over.deps };
  const step = {
    makeTicket: async () => { log.made++; return over.makeTicket?.(log.made) ?? { ok: true, ticket: { sourceId: `row-${log.made}`, token: `tok-${log.made}` } }; },
    send: async (ticket) => { log.sent.push(ticket.token); const r = over.send?.(log.sent.length, ticket); return r === undefined ? { error: null } : r instanceof Error || (r && typeof r === "object") ? { error: r } : { error: null }; },
    blob: over.blob ?? new Blob(["x"]),
    limit: over.limit ?? 50 * MIB,
  };
  return { t, step, deps, log, run: () => transfer(t, step, deps) };
}

test("the happy path: one ticket, one send, the file is up and nothing is dropped", async () => {
  const r = rig();
  assert.deepEqual(await r.run(), { kind: "uploaded" });
  assert.equal(r.log.made, 1);
  assert.deepEqual(r.log.sent, ["tok-1"]);
  assert.equal(r.t.fileUp, true);
  assert.equal(r.t.failed, false);
  assert.deepEqual(r.log.dropped, []);
});

test("the connection dropped during the send: a connection failure, the row and token are KEPT, and nothing is deleted", async () => {
  const r = rig({ send: (n) => (n === 1 ? new Error("Failed to fetch") : undefined) });
  const out = await r.run();
  assert.equal(out.kind, "failure");
  assert.deepEqual(out.failure, { cause: "connection" });
  assert.equal(r.t.failed, true);
  assert.equal(r.t.fileUp, false);
  assert.equal(r.t.ticket.sourceId, "row-1");
  assert.deepEqual(r.log.dropped, []);
});

test("TRY AGAIN RETRIES THE UPLOAD ITSELF: the same row, the same token, no second ticket", async () => {
  const r = rig({ send: (n) => (n < 3 ? new Error("Failed to fetch") : undefined) });
  assert.equal((await r.run()).kind, "failure");
  assert.equal((await r.run()).kind, "failure");
  assert.deepEqual(await r.run(), { kind: "uploaded" });
  assert.equal(r.log.made, 1, "one row for three attempts");
  assert.deepEqual(r.log.sent, ["tok-1", "tok-1", "tok-1"]);
  assert.equal(r.t.failed, false, "a new attempt clears the last failure");
  assert.equal(r.t.fileUp, true);
  assert.deepEqual(r.log.dropped, []);
});

test("a ticket that could not be made is retried from the ticket, and sends nothing", async () => {
  const r = rig({ makeTicket: (n) => (n === 1 ? { ok: false, error: "Could not create source." } : undefined) });
  const first = await r.run();
  assert.deepEqual(first.failure, { cause: "other" });
  assert.equal(first.raw, "Could not create source.", "the raw text is for the console");
  assert.equal(r.log.sent.length, 0);
  assert.equal(r.t.ticket, null);
  assert.deepEqual(await r.run(), { kind: "uploaded" });
  assert.equal(r.log.made, 2);
});

test("a server action that THROWS is the connection when the browser is offline, and our side otherwise", async () => {
  const off = rig({ deps: { online: () => false }, makeTicket: () => { throw new Error("whatever"); } });
  assert.deepEqual((await off.run()).failure, { cause: "connection" });
  const on = rig({ makeTicket: () => { throw new Error("An unexpected response was received from the server."); } });
  assert.deepEqual((await on.run()).failure, { cause: "other" });
});

test("storage REFUSED it (400): the row is deleted now, nothing to retry, and the failure is 'refused'", async () => {
  const r = rig({ send: () => apiError(400) });
  const out = await r.run();
  assert.deepEqual(out.failure, { cause: "refused" });
  assert.deepEqual(r.log.dropped, ["row-1"]);
  assert.equal(r.t.ticket, null);
});

test("413 on a file over OUR limit is the too-large line, and the row is deleted", async () => {
  const r = rig({ send: () => apiError(413), blob: new Blob([new Uint8Array(64)]), limit: 10 });
  assert.deepEqual(await r.run(), { kind: "too_large" });
  assert.deepEqual(r.log.dropped, ["row-1"]);
});

test("413 on a file INSIDE our limit is a refusal, never a made-up limit; the row is deleted", async () => {
  const r = rig({ send: () => apiError(413), blob: new Blob(["small"]), limit: 50 * MIB });
  const out = await r.run();
  assert.deepEqual(out.failure, { cause: "refused" });
  assert.deepEqual(r.log.dropped, ["row-1"]);
});

test("401 and 403 are a dead session, sent to the sign-in screen; the row is NOT deleted (the delete would fail too, and the read filter covers it)", async () => {
  for (const status of [401, 403]) {
    const r = rig({ send: () => apiError(status) });
    const out = await r.run();
    assert.deepEqual(out.failure, { cause: "signed_out" }, String(status));
    assert.deepEqual(r.log.dropped, []);
  }
});

test("a 'connection' error that was really the file moving or changing: 'that file has moved', the row is deleted, and there is nothing to retry", async () => {
  const r = rig({ send: () => new Error("Failed to fetch"), deps: { readable: async () => false } });
  const out = await r.run();
  assert.deepEqual(out.failure, { cause: "unreadable" });
  assert.deepEqual(r.log.dropped, ["row-1"]);
});

test("a real lost connection is told from a moved file by reading the file, and only then", async () => {
  let reads = 0;
  const r = rig({ send: () => new Error("Failed to fetch"), deps: { readable: async () => { reads++; return true; } } });
  assert.deepEqual((await r.run()).failure, { cause: "connection" });
  assert.equal(reads, 1);
  const refused = rig({ send: () => apiError(400), deps: { readable: async () => { reads++; return true; } } });
  await refused.run();
  assert.equal(reads, 1, "a refusal from storage is not a connection problem: the file is not read");
});

test("a refused ticket: a size sentence is the too-large line, a known sentence is inline, 'Not signed in.' is a dead session", async () => {
  const mk = (error, limit) => rig({ makeTicket: () => ({ ok: false, error }), limit });
  assert.deepEqual(await mk("That file is over 50MB.", 50 * MIB).run(), { kind: "too_large" });
  assert.deepEqual(await mk("That file type isn't supported yet.", 50 * MIB).run(), { kind: "inline", message: "That file type isn't supported yet." });
  assert.deepEqual((await mk("Not signed in.", 50 * MIB).run()).failure, { cause: "signed_out" });
  // Audio has no limit, so a size sentence cannot be turned into "the limit is N MB": it is our side.
  assert.deepEqual((await mk("That file is over 25MB.", Infinity).run()).failure, { cause: "other" });
});

test("the raw error is returned for the console and is never part of what is shown", async () => {
  const r = rig({ send: () => new Error("Failed to fetch") });
  const out = await r.run();
  assert.equal(String(out.raw).includes("Failed to fetch"), true);
  assert.equal(JSON.stringify(out.failure).includes("Failed to fetch"), false);
});

test("ABANDONING: a row whose file never arrived is deleted; a row whose file is up is kept", async () => {
  const gone = rig({ send: () => new Error("Failed to fetch") });
  await gone.run();
  abandon(gone.t, gone.deps);
  assert.deepEqual(gone.log.dropped, ["row-1"]);
  assert.equal(gone.t.ticket, null);

  const up = rig();
  await up.run();
  abandon(up.t, up.deps);
  assert.deepEqual(up.log.dropped, [], "the file is up: it is a real source");
  assert.equal(up.t.ticket.sourceId, "row-1");

  const none = rig();
  abandon(none.t, none.deps);
  assert.deepEqual(none.log.dropped, [], "no row was ever made");
});

test("a row is deleted once: abandoning twice, or after a refusal already deleted it, asks once", async () => {
  const r = rig({ send: () => apiError(400) });
  await r.run();
  abandon(r.t, r.deps);
  abandon(r.t, r.deps);
  assert.deepEqual(r.log.dropped, ["row-1"]);
});

/**
 * The scenario scaffolding shared by every glue test file: a fresh world per test, held model calls that are
 * released even when a test fails (so a failure cannot hang the run), the harness-violation assertion, and the
 * small database helpers. Moved here from glue.test.ts when the summary glue needed the same things; the
 * helpers are unchanged.
 */
import assert from "node:assert/strict";
import type { PGlite } from "npm:@electric-sql/pglite@0.5.8";
import { gate, resetDb, settle, World } from "./harness.ts";

export type Ctx = { w: World; hold: () => ReturnType<typeof gate> };

export type ActivityRow = {
  id: string; status: string; error_code: string | null; error_message: string | null; run_id: string | null;
  progress_done: number; progress_total: number; phase: string | null; phase_pages: number[] | null;
  resume_cursor: number | null; updated_at: Date;
} & Record<string, unknown>;

export function support(db: PGlite) {
  function scenario(name: string, fn: (c: Ctx) => Promise<void>, env?: Record<string, string | undefined>, opts: { ignore?: boolean } = {}) {
    Deno.test({ name, ignore: opts.ignore ?? false, fn: async () => {
      await resetDb(db);
      const w = new World(db);
      const un = w.install(env);
      const realNow = Date.now;
      const gates: ReturnType<typeof gate>[] = [];
      try {
        await fn({ w, hold: () => { const g = gate(); gates.push(g); return g; } });
        for (const g of gates) g.open();
        await settle();
        assert.deepEqual(w.violations, [], "the harness refused something");
      } finally {
        for (const g of gates) g.open();
        Date.now = realNow;
        try { await settle(); } finally { un(); }
      }
    } });
  }

  const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> =>
    (await db.query(sql, params)).rows[0] as T;
  const n = async (sql: string, params: unknown[] = []): Promise<number> =>
    (await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0].n;
  const activity = (sid: string, kind: string) =>
    one<ActivityRow>(`select * from public.activities where source_id = $1 and kind = $2`, [sid, kind]);

  /** Backdates a row's updated_at the way time would, past the trigger that keeps it honest. */
  async function backdate(activityId: string, minutes: number) {
    await db.exec(`set session_replication_role = replica;
      update public.activities set updated_at = now() - interval '${minutes} minutes' where id = '${activityId}';
      set session_replication_role = origin;`);
  }

  return { scenario, one, n, activity, backdate };
}

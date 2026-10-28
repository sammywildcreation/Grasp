import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { GENERATION_PHASES, phaseLine } from "./phase-copy.ts";

const migrations = new URL("../supabase/migrations/", import.meta.url);

test("the phases in code are exactly the phases the database accepts", () => {
  // The latest migration that (re)defines the check wins, as it does in Postgres.
  const files = readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort();
  let latest = null;
  for (const f of files) {
    const sql = readFileSync(new URL(f, migrations), "utf8");
    // Statement by statement, and only those about `activities`: `transcripts.phase` (28 Oct 2026) is another table's
    // column with its own values, and must not be mistaken for the one this test is about.
    for (const statement of sql.split(";")) {
      if (!/\bactivities\b/.test(statement)) continue;
      for (const m of statement.matchAll(/phase in \(([^)]*)\)/g)) {
        latest = { file: f, values: [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) };
      }
    }
  }
  assert.ok(latest, "no phase check found in any migration");
  assert.deepEqual(
    [...GENERATION_PHASES].sort(),
    [...latest.values].sort(),
    `lib/phase-copy.ts and ${latest.file} disagree`,
  );
});

test("a summary's sweep names the pages it is on", () => {
  assert.equal(
    phaseLine({ kind: "summary", phase: "covering", units: [15], pageCount: 27 }),
    "Covering page 15 of 27",
  );
  assert.equal(
    phaseLine({ kind: "summary", phase: "covering", units: [13, 14, 20], pageCount: 27 }),
    "Covering pages 13–14 and 20 of 27",
  );
});

test("every other summary phase leaves the caller's own words in place", () => {
  for (const phase of ["summarising", "finishing", "writing", null]) {
    assert.equal(phaseLine({ kind: "summary", phase, units: [], pageCount: 27 }), null);
  }
  assert.equal(phaseLine({ kind: "summary", phase: "covering", units: [], pageCount: 27 }), null);
});

test("a quiz has no copy yet, and its units are never read as pages", () => {
  // phase_pages holds question numbers for a quiz. Passed to coveringLabel it
  // would say "Covering page 3" about a question, which is a lie about the
  // document, so the quiz must come back null in every phase.
  for (const phase of GENERATION_PHASES) {
    assert.equal(phaseLine({ kind: "quiz", phase, units: [3, 4], pageCount: 27 }), null);
  }
});

test("the summary panel takes its progress words from phaseLine", () => {
  const panel = readFileSync(new URL("../components/SummaryPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /phaseLine\(\{/);
  assert.doesNotMatch(panel, /coveringLabel/, "display copy is back in the component");
});

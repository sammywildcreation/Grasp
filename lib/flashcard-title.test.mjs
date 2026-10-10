/**
 * Why the deck's "(2)" suffix is cosmetic today, and what would make it load-bearing (11-12 Oct 2026).
 *
 * During a replace the NEW `flashcard_sets` row is inserted at the START of the run, beside the live one, and the
 * old one is pruned only when the new one finishes (swap on success), so two decks of one source DO coexist for
 * the whole generation. The suffix keeps their names apart in that window, but nothing needs them apart: a set is
 * found by `run_id` or the live pointer, never by title; the title is not unique; and it is never displayed.
 * These tests pin each of those facts. If one stops being true (a unique constraint on the title, a lookup by
 * title, a screen that shows it), the suffix stops being cosmetic, and the test says so.
 *
 * WHAT THIS TEST CANNOT CATCH: a NEW screen that displays deck titles. No test fails that day; the suffix is what
 * keeps it from mattering. The suffix is a symptom of the overlap (a replace creates the new deck beside the old
 * one and prunes at the end), and it can go when the replace stops creating both rows at once, and not before.
 * Ruled 12 Oct 2026: it stays.
 */
import { strict as assert } from "node:assert";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const MIG = new URL("../supabase/migrations/", import.meta.url);
const sql = readdirSync(MIG).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(new URL(f, MIG), "utf8")).join("\n");
const fn = readFileSync(new URL("../supabase/functions/generate-flashcards/index.ts", import.meta.url), "utf8");

test("the new deck row is inserted at the start of a run and the old one pruned only at the end: they coexist", () => {
  assert.match(fn, /from\("flashcard_sets"\)\.insert\(\{/, "the new set is inserted at the claim");
  assert.match(fn, /\.from\("flashcard_sets"\)[\s\S]{0,80}\.delete\(\)[\s\S]{0,80}\.neq\("run_id", setRunId\)/, "the others are pruned at finish");
});

test("a deck's title is not a key: no unique constraint or index involves it", () => {
  const sets = sql.slice(sql.indexOf("create table flashcard_sets"));
  const tableDef = sets.slice(0, sets.indexOf(");"));
  assert.doesNotMatch(tableDef, /unique[^,\n]*title|title[^,\n]*unique/i);
  assert.doesNotMatch(sql, /(create\s+unique\s+index[^;]*flashcard_sets[^;]*title|unique[^;]*\(\s*(activity_id\s*,\s*)?title)/i);
});

test("nothing finds a deck by its title", () => {
  const code = fn + readFileSync(new URL("../app/(app)/actions.ts", import.meta.url), "utf8");
  assert.doesNotMatch(code, /flashcard_sets"\)[\s\S]{0,200}\.eq\("title"/);
});

test("the title is never shown to the reader: it is only carried, as `liveTitle`, to name the next deck", () => {
  for (const f of ["../components/FlashcardDeckHome.tsx", "../components/FlashcardAllCards.tsx", "../components/FlashcardDone.tsx", "../components/SourceHistory.tsx"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.doesNotMatch(src, /liveTitle|flashcardsTitle|deckTitle/, f);
  }
});

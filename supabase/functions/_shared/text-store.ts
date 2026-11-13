/**
 * The prose guard for PASTED TEXT (13 Nov 2026, Sam's ruling).
 *
 * A source with PARTS (pasted text, a .txt or .docx file) has no pages (`text-parts.ts`), and the rule is that no page number ever reaches someone whose source has no pages. The
 * generators' prompts say "page" to the model (shared, and unchanged), so a section, a question or a card can name one in its own words ("as
 * page 3 explains"). Audio is guarded against exactly that (`recordingDb`); this is the same guard for text, and ONLY the guard.
 *
 * Unlike a recording nothing is translated: a part's number is stored as the `page` a citation carries, which is the whole design. So this client
 * does three things and leaves everything else the real client:
 *   - a summary section whose heading or body names a page number is not stored, and an overview that does is stored as nothing;
 *   - a quiz question whose stem, options or explanation names one is not stored, and a flashcard whose question, answer or explanation does
 *     is not stored (the run then does not count it delivered, asks again, and loses the slot honestly, `partial`, if it names one again);
 *   - an activity's "Pages not covered: 3, 4" is written as "Parts not covered: 3, 4".
 * The evidence is the author's own words and is never checked (their text may say "see page 3"). The guards are the recording's, imported.
 *
 * Applied only when a run is for a source with parts. For anything else `partsDb` is never called and the function is the path Sam verified.
 */
import {
  answering,
  cardNamesAPageNumber,
  namesAPageNumber,
  PAGE_NUMBER,
  sectionNamesAPageNumber,
  thenable,
} from "./transcript-store.ts";

type Row = Record<string, unknown>;

/** An activity write with the one sentence that names pages said in parts. The numbers are the same; they are parts. */
export function activityWriteInParts(values: Row): Row {
  const out: Row = { ...values };
  const m = typeof out.error_message === "string" ? out.error_message.match(/^Pages not covered: ([\d, ]+)$/) : null;
  if (m) out.error_message = `Parts not covered: ${m[1]}`;
  return out;
}

function mapWrite(table: string, method: string, args: unknown[]): unknown[] {
  if (method !== "upsert" && method !== "update" && method !== "insert") return args;
  const [values, ...rest] = args;
  const one = (v: unknown) => {
    if (!v || typeof v !== "object") return v;
    if (table === "summaries" && ("sections" in v || "overview" in v)) {
      const out: Row = { ...(v as Row) };
      if (Array.isArray(out.sections)) {
        out.sections = (out.sections as Row[]).filter((s) => {
          const bad = s && typeof s === "object" && sectionNamesAPageNumber(s);
          if (bad) console.warn("generate-summary: a section named a page number for a source with parts; not stored");
          return !bad;
        });
      }
      if (typeof out.overview === "string" && PAGE_NUMBER.test(out.overview)) {
        console.warn("generate-summary: the overview named a page number for a source with parts; stored as nothing");
        out.overview = "";
      }
      return out;
    }
    if (table === "activities") return activityWriteInParts(v as Row);
    return v;
  };
  let rows = Array.isArray(values) ? values.map(one) : one(values);
  if (table === "quiz_questions" && Array.isArray(rows)) {
    rows = rows.filter((r) => {
      const bad = r && typeof r === "object" && namesAPageNumber(r as Row);
      if (bad) console.warn(`generate-quiz: slot ${String((r as Row).slot)} named a page number for a source with parts; not stored`);
      return !bad;
    });
  }
  if (table === "flashcards" && Array.isArray(rows)) {
    rows = rows.filter((r) => {
      const bad = r && typeof r === "object" && cardNamesAPageNumber(r as Row);
      if (bad) console.warn(`generate-flashcards: slot ${String((r as Row).slot)} named a page number for a source with parts; not stored`);
      return !bad;
    });
  }
  return [rows, ...rest];
}

// deno-lint-ignore no-explicit-any
function wrapBuilder(table: string, builder: any): any {
  return new Proxy(builder, {
    get(target, prop) {
      if (prop === "then") return target.then.bind(target);
      const value = target[prop];
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const mapped = mapWrite(table, String(prop), args);
        // Every row of the write was one we refuse to store: there is nothing to send, and the answer is "nothing stored".
        if (Array.isArray(args[0]) && args[0].length > 0 && Array.isArray(mapped[0]) && mapped[0].length === 0) {
          return answering({ data: [], error: null });
        }
        const out = value.apply(target, mapped);
        return thenable(out) ? wrapBuilder(table, out) : out;
      };
    },
  });
}

const GUARDED = new Set(["summaries", "activities", "quiz_questions", "flashcards"]);

/** The client a run for a source with parts uses in place of the service client. Anything it does not guard is the real client, untouched. */
// deno-lint-ignore no-explicit-any
export function partsDb<T extends { from: (table: string) => any }>(raw: T): T {
  return new Proxy(raw, {
    get(target, prop) {
      if (prop === "from") {
        return (table: string) => {
          const builder = target.from(table);
          return GUARDED.has(table) ? wrapBuilder(table, builder) : builder;
        };
      }
      // deno-lint-ignore no-explicit-any
      const value = (target as any)[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/**
 * The seam between the summary's page-shaped machinery and a recording.
 *
 * `generate-summary` reads `source_pages`, counts coverage by `cite.page`, prunes and sorts by it, and writes it. For a
 * recording none of that may change (see transcript-units.ts for why), and none of it may reach the database or the
 * reader as a page. So the run is handed a client whose reads and writes are translated at the boundary:
 *
 *   - `source_pages` is answered from the transcript's units: unit number as `page`, nothing read from the table;
 *   - a write to `summaries` has every section's `{page: unit}` rewritten to `{start_ms, end_ms}` BEFORE it is sent;
 *   - a read of `summaries` has every `{start_ms, end_ms}` turned back into the unit the glue counts in;
 *   - a write to `activities` never carries a unit number: `phase_pages` is dropped and "Pages not covered: 3, 4"
 *     is rewritten as the times those units cover (a quiz keeps `phase_pages`: it holds question numbers, not units);
 *   - a write to `quiz_questions` has its `{page: unit}` cite rewritten to the time range, and a question whose stem,
 *     options or explanation names a page number is NOT stored (see `namesAPageNumber`);
 *   - a write to `quiz_rejections` has `chunk_page` (a unit number) set to null.
 *
 * So what is STORED is always real times, and what the shared code SEES is always unit numbers. Nothing here is a
 * second implementation of any rule the summary has: it only renames.
 *
 * Applied only when a run is for a recording. For a document `recordingDb` is never called and the function is
 * byte-for-byte the path Sam verified.
 */
import {
  buildTranscriptUnits,
  describeUnitTimes,
  type TimeScope,
  unitOfTimeRange,
  unitsAsPages,
  unitTimeRange,
  type TranscriptUnit,
} from "./transcript-units.ts";

type Row = Record<string, unknown>;

/** A section as the shared code writes it: `cite.page` is a unit number. */
type UnitSection = { heading?: unknown; body?: unknown; cite?: { page?: unknown } };

/** Unit numbers to times, for a section about to be stored. A unit with no time range is a bug, not a silent skip. */
export function sectionsToTimes(units: TranscriptUnit[], sections: unknown): unknown {
  if (!Array.isArray(sections)) return sections;
  return sections.map((s: UnitSection) => {
    const range = unitTimeRange(units, s?.cite?.page);
    if (!range) {
      throw new Error(`A section cited unit ${String(s?.cite?.page)}, which is not a unit of this recording`);
    }
    return { ...s, cite: range };
  });
}

/** Times back to unit numbers, for the glue's own reads (coverage, prune, order). Never written back as such. */
export function sectionsToUnits(units: TranscriptUnit[], sections: unknown): unknown {
  if (!Array.isArray(sections)) return sections;
  return sections.map((s: UnitSection) => {
    const page = unitOfTimeRange(units, s?.cite);
    return page === null ? s : { ...s, cite: { page } };
  });
}

/** The values of a write to `activities`, with every unit number taken out. */
export function activityWriteWithoutUnits(units: TranscriptUnit[], values: Row, keepPhasePages = false): Row {
  const out: Row = { ...values };
  if ("phase_pages" in out && !keepPhasePages) out.phase_pages = null;
  const m = typeof out.error_message === "string" ? out.error_message.match(/^Pages not covered: ([\d, ]+)$/) : null;
  if (m) {
    const numbers = m[1].split(",").map((x) => Number(x.trim())).filter(Number.isFinite);
    out.error_message = `Parts not covered: ${describeUnitTimes(units, numbers)}`;
  }
  return out;
}

function mapSummaryRow(units: TranscriptUnit[], data: unknown): unknown {
  if (Array.isArray(data)) return data.map((d) => mapSummaryRow(units, d));
  if (data && typeof data === "object" && "sections" in data) {
    return { ...(data as Row), sections: sectionsToUnits(units, (data as Row).sections) };
  }
  return data;
}

/**
 * Does a question's own prose name a page number? For a recording there are none, so a question that says "on page 3"
 * is wrong whatever it goes on to ask. Only what the model WROTE is checked (the stem, the options, the explanation):
 * the evidence is the speaker's own words, and a speaker may say "turn to page 3".
 */
export const PAGE_NUMBER = /\bpages?\b\s*(?:number\s*|no\.?\s*|#)?(?:\d+|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)/i;
export function namesAPageNumber(q: Row): boolean {
  const options = Array.isArray(q.options) ? (q.options as Array<{ text?: unknown }>).map((o) => String(o?.text ?? "")) : [];
  return [q.stem, q.explanation, ...options].some((t) => typeof t === "string" && PAGE_NUMBER.test(t));
}

/**
 * The same rule for a summary: a section whose heading or body names a page number is not stored, and an overview that does
 * is stored as nothing (a missing overview is an honest state; a wrong sentence is not). A refused section leaves its unit
 * uncovered, so the coverage sweep asks about it again, and if the model names a page again it stays uncovered and the summary
 * says so (`partial`). The glue counts a unit as covered only when its section was STORED (see `mergeAccepted`).
 */
export function sectionNamesAPageNumber(s: Row): boolean {
  return [s.heading, s.body].some((t) => typeof t === "string" && PAGE_NUMBER.test(t));
}

/**
 * The same rule for a flashcard: its question, its answer or its explanation (Grasp's words) naming a page number means the card
 * is not stored. A deck PERSISTS with its due dates, so a wrong citation written into it stays wrong across sessions: the
 * stricter rule is the point. The evidence is the speaker's own words and is not checked.
 */
export function cardNamesAPageNumber(c: Row): boolean {
  return [c.question, c.answer, c.explanation].some((t) => typeof t === "string" && PAGE_NUMBER.test(t));
}

/** What the adapter does that differs between the tools that use it. */
export type RecordingDbOptions = {
  /** A quiz's or a deck's `phase_pages` holds question or card numbers, not units, so it is kept. A summary's holds units, so it is dropped. */
  keepPhasePages?: boolean;
};

function mapWrite(units: TranscriptUnit[], table: string, method: string, args: unknown[], opts: RecordingDbOptions): unknown[] {
  if (method !== "upsert" && method !== "update" && method !== "insert") return args;
  const [values, ...rest] = args;
  const one = (v: unknown) => {
    if (!v || typeof v !== "object") return v;
    if (table === "summaries" && ("sections" in v || "overview" in v)) {
      const out: Row = { ...(v as Row) };
      if (Array.isArray(out.sections)) {
        const kept = (out.sections as Row[]).filter((s) => {
          const bad = s && typeof s === "object" && sectionNamesAPageNumber(s);
          if (bad) console.warn("generate-summary: a section named a page number for timed media; not stored");
          return !bad;
        });
        out.sections = sectionsToTimes(units, kept);
      }
      if (typeof out.overview === "string" && PAGE_NUMBER.test(out.overview)) {
        console.warn("generate-summary: the overview named a page number for timed media; stored as nothing");
        out.overview = "";
      }
      return out;
    }
    if (table === "activities") return activityWriteWithoutUnits(units, v as Row, opts.keepPhasePages);
    if (table === "quiz_questions" && "cite" in v) {
      const range = unitTimeRange(units, ((v as Row).cite as { page?: unknown } | undefined)?.page);
      if (!range) throw new Error(`A question cited unit ${String(((v as Row).cite as { page?: unknown })?.page)}, which is not a unit of this recording`);
      return { ...(v as Row), cite: range };
    }
    if ((table === "quiz_rejections" || table === "flashcard_rejections") && "chunk_page" in v) return { ...(v as Row), chunk_page: null };
    if (table === "flashcards" && "page" in v) {
      // A card of timed media cites its moment, stored as real times; `page` is cleared so no unit number is ever persisted.
      const range = unitTimeRange(units, (v as Row).page);
      if (!range) throw new Error(`A card cited unit ${String((v as Row).page)}, which is not a unit of this recording`);
      return { ...(v as Row), page: null, start_ms: range.start_ms, end_ms: range.end_ms };
    }
    return v;
  };
  let rows = Array.isArray(values) ? values.map(one) : one(values);
  if (table === "quiz_questions" && Array.isArray(rows)) {
    // Not stored, so the run does not count it as delivered: the slot is asked again, and lost if it fails again.
    rows = rows.filter((r) => {
      const bad = r && typeof r === "object" && namesAPageNumber(r as Row);
      if (bad) console.warn(`generate-quiz: slot ${String((r as Row).slot)} named a page number for a recording; not stored`);
      return !bad;
    });
  }
  if (table === "flashcards" && Array.isArray(rows)) {
    // The same, for a card: not stored, so not delivered, so asked again, and lost honestly (partial) if it fails again.
    rows = rows.filter((r) => {
      const bad = r && typeof r === "object" && cardNamesAPageNumber(r as Row);
      if (bad) console.warn(`generate-flashcards: slot ${String((r as Row).slot)} named a page number for timed media; not stored`);
      return !bad;
    });
  }
  return [rows, ...rest];
}

// deno-lint-ignore no-explicit-any
type Thenable = { then: (...a: any[]) => any };
export const thenable = (x: unknown): x is Thenable => !!x && typeof (x as Thenable).then === "function";

/** A query builder whose writes are translated going out and whose results are translated coming back. */
// deno-lint-ignore no-explicit-any
function wrapBuilder(units: TranscriptUnit[], table: string, builder: any, opts: RecordingDbOptions): any {
  return new Proxy(builder, {
    get(target, prop) {
      if (prop === "then") {
        return (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
          target.then((res: { data?: unknown }) => {
            const out = table === "summaries" && res && "data" in res ? { ...res, data: mapSummaryRow(units, res.data) } : res;
            return ok ? ok(out) : out;
          }, bad);
      }
      const value = target[prop];
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const mapped = mapWrite(units, table, String(prop), args, opts);
        // Every row of the write was one we refuse to store: there is nothing to send, and the answer is "nothing stored".
        if (Array.isArray(args[0]) && args[0].length > 0 && Array.isArray(mapped[0]) && mapped[0].length === 0) {
          return answering({ data: [], error: null });
        }
        const out = value.apply(target, mapped);
        return thenable(out) ? wrapBuilder(units, table, out, opts) : out;
      };
    },
  });
}

/** The tables whose reads or writes carry a unit number and so go through the translation. */
const TRANSLATED = new Set(["summaries", "activities", "quiz_questions", "quiz_rejections", "flashcards", "flashcard_rejections"]);

/** What `from("source_pages")...` resolves to for a recording: its units, as the rows the machinery expects. */
function unitPagesQuery(units: TranscriptUnit[]) {
  return answering({ data: unitsAsPages(units), error: null });
}

/** A query that has already been answered: every chain method returns it, and awaiting it gives `answer`. */
export function answering(answer: { data: unknown; error: null }) {
  const q: Record<string, unknown> = {
    then: (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, bad),
  };
  for (const m of ["select", "eq", "order", "limit", "gte", "lte"]) q[m] = () => q;
  return q;
}

/**
 * The client a recording's summary run uses in place of the service client. Anything it does not translate is the
 * real client, untouched.
 */
// deno-lint-ignore no-explicit-any
export function recordingDb<T extends { from: (table: string) => any }>(raw: T, units: TranscriptUnit[], opts: RecordingDbOptions = {}): T {
  return new Proxy(raw, {
    get(target, prop) {
      if (prop === "from") {
        return (table: string) => {
          if (table === "source_pages") return unitPagesQuery(units);
          const builder = target.from(table);
          return TRANSLATED.has(table) ? wrapBuilder(units, table, builder, opts) : builder;
        };
      }
      // deno-lint-ignore no-explicit-any
      const value = (target as any)[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/**
 * The recording's units, read once per run from the transcript. Never throws: a recording whose transcript cannot be
 * read has no units, which the run reports as "no text" like a document with none.
 *
 * `range` is the part the reader picked, or null for the whole recording (10 Nov 2026): only segments inside it become units
 * (`inScope`, one rule, in transcript-units.ts), so everything downstream is scoped without knowing. The CALLER decides which range:
 * a run reads it once at its start and carries it on the job, so a handover cuts the transcript exactly as the run it continues,
 * even if the reader changes the range meanwhile.
 */
export async function loadRecordingUnits(
  // deno-lint-ignore no-explicit-any
  raw: { from: (table: string) => any },
  sourceId: string,
  range: TimeScope | null = null,
): Promise<TranscriptUnit[]> {
  try {
    const [{ data: transcript }, { data: source }] = await Promise.all([
      raw.from("transcripts").select("segments").eq("source_id", sourceId).maybeSingle(),
      raw.from("sources").select("duration_ms").eq("id", sourceId).maybeSingle(),
    ]);
    return buildTranscriptUnits(transcript?.segments, { durationMs: source?.duration_ms, range });
  } catch (e) {
    console.error(`generate-summary: could not read the recording's transcript — ${String(e)}`);
    return [];
  }
}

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
 *     is rewritten as the times those units cover.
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
export function activityWriteWithoutUnits(units: TranscriptUnit[], values: Row): Row {
  const out: Row = { ...values };
  if ("phase_pages" in out) out.phase_pages = null;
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

function mapWrite(units: TranscriptUnit[], table: string, method: string, args: unknown[]): unknown[] {
  if (method !== "upsert" && method !== "update" && method !== "insert") return args;
  const [values, ...rest] = args;
  const one = (v: unknown) => {
    if (!v || typeof v !== "object") return v;
    if (table === "summaries" && "sections" in v) {
      return { ...(v as Row), sections: sectionsToTimes(units, (v as Row).sections) };
    }
    if (table === "activities") return activityWriteWithoutUnits(units, v as Row);
    return v;
  };
  return [Array.isArray(values) ? values.map(one) : one(values), ...rest];
}

// deno-lint-ignore no-explicit-any
type Thenable = { then: (...a: any[]) => any };
const thenable = (x: unknown): x is Thenable => !!x && typeof (x as Thenable).then === "function";

/** A query builder whose writes are translated going out and whose results are translated coming back. */
// deno-lint-ignore no-explicit-any
function wrapBuilder(units: TranscriptUnit[], table: string, builder: any): any {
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
        const out = value.apply(target, mapWrite(units, table, String(prop), args));
        return thenable(out) ? wrapBuilder(units, table, out) : out;
      };
    },
  });
}

/** What `from("source_pages")...` resolves to for a recording: its units, as the rows the machinery expects. */
function unitPagesQuery(units: TranscriptUnit[]) {
  const answer = { data: unitsAsPages(units), error: null };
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
export function recordingDb<T extends { from: (table: string) => any }>(raw: T, units: TranscriptUnit[]): T {
  return new Proxy(raw, {
    get(target, prop) {
      if (prop === "from") {
        return (table: string) => {
          if (table === "source_pages") return unitPagesQuery(units);
          const builder = target.from(table);
          return table === "summaries" || table === "activities" ? wrapBuilder(units, table, builder) : builder;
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
 */
export async function loadRecordingUnits(
  // deno-lint-ignore no-explicit-any
  raw: { from: (table: string) => any },
  sourceId: string,
): Promise<TranscriptUnit[]> {
  try {
    const [{ data: transcript }, { data: source }] = await Promise.all([
      raw.from("transcripts").select("segments").eq("source_id", sourceId).maybeSingle(),
      raw.from("sources").select("duration_ms").eq("id", sourceId).maybeSingle(),
    ]);
    return buildTranscriptUnits(transcript?.segments, { durationMs: source?.duration_ms });
  } catch (e) {
    console.error(`generate-summary: could not read the recording's transcript — ${String(e)}`);
    return [];
  }
}

/**
 * Emits app/type-ramp.css from the table in TYPE-RAMP.md.
 *
 * The ramp in the code was hand-transcribed once by measuring frames, and it
 * was wrong in ways that took three rounds to surface — sizes that are not
 * steps, leadings computed rather than read, a Cal Sans scale folded into role
 * names. TYPE-RAMP.md is the file's own text styles, emitted from
 * getLocalTextStylesAsync. Generating from it means the code cannot disagree
 * with Figma by a typo, and a future ramp change is a re-run rather than
 * another transcription.
 *
 * Leading is never derived. Cal Sans runs size + 4 until 20 and then drifts,
 * and Onest varies by weight at the same size — Regular/SM is 16/26 where
 * Medium/SM is 16/24. Every value is read from the table.
 *
 * Run: npm run gen:type-ramp
 */
import { readFileSync, writeFileSync } from "node:fs";

const SOURCE = "TYPE-RAMP.md";
const OUT = "app/type-ramp.css";

const rows = [];
for (const line of readFileSync(SOURCE, "utf8").split("\n")) {
  // | `Onest/Regular/SM` | Onest Regular | 16 | 26 |
  const m = line.match(
    /^\|\s*`([^`]+)`\s*\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*$/,
  );
  if (!m) continue;
  const [, style, family, size, leading] = m;
  rows.push({ style, family, size: Number(size), leading: Number(leading) });
}

if (rows.length === 0) {
  console.error(`No style rows found in ${SOURCE}. Has the table changed?`);
  process.exit(1);
}

/**
 * Order matters and this is the bug that got caught: "OnestSemiBold" ends with
 * "Bold", so testing Bold first gives every Semi Bold step a weight of 700.
 * Longest suffix first.
 */
const WEIGHTS = [
  ["SemiBold", 600],
  ["Regular", 400],
  ["Medium", 500],
  ["Light", 300],
  ["Bold", 700],
];

function tokenName(style) {
  // "Cal Sans/2XL" -> cal-2xl ; "Onest/Semi Bold/XS-1" -> onest-semibold-xs-1
  const parts = style.split("/").map((p) => p.replace(/\s+/g, "").toLowerCase());
  if (parts[0] === "calsans") return `cal-${parts[1]}`;
  return `onest-${parts[1]}-${parts[2]}`;
}

function weightOf(family) {
  const flat = family.replace(/\s+/g, "");
  const hit = WEIGHTS.find(([name]) => flat.endsWith(name));
  if (!hit) {
    console.error(`Unknown weight in family "${family}"`);
    process.exit(1);
  }
  return hit[1];
}

const seen = new Set();
const lines = [];
let family = null;

for (const row of rows) {
  const group = row.style.split("/").slice(0, -1).join("/");
  if (group !== family) {
    family = group;
    lines.push(`\n  /* ${family} */`);
  }

  const name = tokenName(row.style);
  if (seen.has(name)) {
    console.error(`Duplicate token --text-${name} from "${row.style}"`);
    process.exit(1);
  }
  seen.add(name);

  lines.push(
    `  --text-${name}: ${row.size}px;`,
    `  --text-${name}--line-height: ${row.leading}px;`,
    `  --text-${name}--font-weight: ${weightOf(row.family)};`,
  );
}

const css = `/* ---------------------------------------------------------------------------
   GENERATED FILE — DO NOT EDIT BY HAND.

   Source: ${SOURCE} (the Figma file's own text styles).
   Regenerate: npm run gen:type-ramp

   ${rows.length} steps. Cal Sans is one column; Onest is five weights, and the
   weight is part of the token because leading varies by weight at the same
   size — onest-regular-sm is 16/26 where onest-medium-sm is 16/24. Applying a
   font-weight utility on top of one of these steps gives a leading that
   belongs to a different one.
--------------------------------------------------------------------------- */

@theme {${lines.join("\n")}
}
`;

writeFileSync(OUT, css);
console.log(`ok  ${rows.length} type steps -> ${OUT}`);

/**
 * A "use server" file may only export async functions.
 *
 * Exporting anything else from one does not fail that export — it fails the
 * whole module, so every action in the file returns 500 at runtime. `next
 * build` did not catch it, `tsc` did not catch it, and the symptom was an
 * upload spinner that never finished. This catches it before that.
 *
 * Type-only exports are fine: they are erased before the runtime ever sees
 * them.
 */
import ts from "typescript";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOTS = ["app", "components", "lib"];
const SKIP = new Set(["node_modules", ".next", "supabase"]);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(full)) out.push(full);
  }
  return out;
}

/** True only for a file-level directive, not "use server" inside a function. */
function isServerFile(source) {
  const first = source.statements[0];
  if (!first || !ts.isExpressionStatement(first)) return false;
  const expr = first.expression;
  return ts.isStringLiteral(expr) && expr.text === "use server";
}

function isAsyncFunction(node) {
  return (
    (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
    Boolean(node.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword))
  );
}

function hasExport(node) {
  return Boolean(node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

const problems = [];

for (const root of ROOTS) {
  let files;
  try {
    files = walk(root);
  } catch {
    continue;
  }

  for (const file of files) {
    const text = readFileSync(file, "utf8");
    if (!text.includes("use server")) continue;

    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    if (!isServerFile(source)) continue;

    for (const statement of source.statements) {
      const line = (node) =>
        source.getLineAndCharacterOfPosition(node.getStart()).line + 1;

      // Erased before runtime — always safe.
      if (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) {
        continue;
      }

      if (ts.isFunctionDeclaration(statement) && hasExport(statement)) {
        if (!isAsyncFunction(statement)) {
          problems.push({
            file,
            line: line(statement),
            what: `exported function "${statement.name?.text ?? "default"}" is not async`,
          });
        }
        continue;
      }

      if (ts.isVariableStatement(statement) && hasExport(statement)) {
        for (const decl of statement.declarationList.declarations) {
          const name = decl.name.getText(source);
          if (decl.initializer && isAsyncFunction(decl.initializer)) continue;
          problems.push({
            file,
            line: line(statement),
            what: `exported const "${name}" is not an async function`,
          });
        }
        continue;
      }

      if (ts.isExportAssignment(statement)) {
        problems.push({
          file,
          line: line(statement),
          what: "default export is not an async function declaration",
        });
        continue;
      }

      // export { a, b } — the names may or may not be async functions, and
      // resolving them properly needs a type checker. Flag for a human.
      if (ts.isExportDeclaration(statement) && statement.exportClause) {
        problems.push({
          file,
          line: line(statement),
          what: "re-export clause — every name must be an async function",
        });
      }
    }
  }
}

if (problems.length === 0) {
  console.log('ok  every "use server" file exports only async functions');
  process.exit(0);
}

console.error('A "use server" file may only export async functions.');
console.error("Anything else breaks the whole module at runtime, not just that export.\n");
for (const p of problems) {
  console.error(`  ${relative(process.cwd(), p.file)}:${p.line}  ${p.what}`);
}
console.error("\nMove shared values into a plain module and import them.");
process.exit(1);

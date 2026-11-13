/**
 * The resolve/load hooks registered by tsx-loader.mjs. See the note there.
 *
 * Deliberately small and deliberately not a build system: it resolves what the
 * app's own imports use — `@/*`, extensionless relatives, `next/link` and `next/image` —
 * and transpiles .ts/.tsx through the TypeScript already in devDependencies.
 * If a test ever needs more than this, that is a signal to ask whether the
 * thing under test should be a pure function instead.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EXTENSIONS = [".tsx", ".ts", ".mjs", ".jsx", ".js"];

function fileFor(base) {
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of EXTENSIONS) {
    if (existsSync(base + ext)) return base + ext;
  }
  for (const ext of EXTENSIONS) {
    const index = resolvePath(base, `index${ext}`);
    if (existsSync(index)) return index;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  // A real file on disk, not a synthetic URL: a module resolved from a
  // non-file base cannot resolve its own imports.
  if (specifier === "next/image") {
    return {
      url: pathToFileURL(resolvePath(ROOT, "scripts/stubs/next-image.mjs")).href,
      shortCircuit: true,
    };
  }
  // The server-only modules a server action imports. A component test that renders something which imports the actions (the summary panel) needs
  // them to resolve; nothing in a render ever calls them.
  if (specifier === "next/cache" || specifier === "next/headers" || specifier === "next/navigation") {
    return {
      url: pathToFileURL(resolvePath(ROOT, "scripts/stubs/next-server.mjs")).href,
      shortCircuit: true,
    };
  }
  if (specifier === "next/link") {
    return {
      url: pathToFileURL(resolvePath(ROOT, "scripts/stubs/next-link.mjs")).href,
      shortCircuit: true,
    };
  }

  let base = null;
  if (specifier.startsWith("@/")) {
    base = resolvePath(ROOT, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    const parent = context.parentURL?.startsWith("file:")
      ? dirname(fileURLToPath(context.parentURL))
      : ROOT;
    base = resolvePath(parent, specifier);
  }

  if (base) {
    const found = fileFor(base);
    if (found) {
      return { url: pathToFileURL(found).href, shortCircuit: true, format: "module" };
    }
  }

  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (/\.tsx?$/.test(url)) {
    const path = fileURLToPath(url);
    const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
      fileName: path,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        jsx: ts.JsxEmit.ReactJSX,
        verbatimModuleSyntax: false,
      },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  }

  return nextLoad(url, context);
}

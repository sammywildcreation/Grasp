import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    // NEXT_DIST_DIR lets a build run beside the dev server without the two
    // fighting over .next. Every output dir it produces is a build dir, so
    // ignore the family rather than the one name in use today — eslint was
    // linting 11,215 problems in generated .next-prod types.
    ".next-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Supabase Edge Functions are Deno, not Node: their own globals, their own
    // module specifiers. Checked with `deno check`, not from here.
    "supabase/functions/**",
  ]),
]);

export default eslintConfig;

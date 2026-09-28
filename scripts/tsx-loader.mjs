/**
 * Lets `node --test` import the project's own .tsx components.
 *
 * Node strips TypeScript types on its own but does not transform JSX, and it
 * knows nothing about the `@/*` alias. This is a module-customization hook
 * that fills both gaps using the `typescript` already in devDependencies —
 * nothing new is installed, and nothing about the app's build changes: Next
 * still compiles the real thing with Turbopack. This exists only so a test can
 * render a component.
 *
 * `next/link` is mapped to a stub that renders a plain anchor. The real one
 * expects Next's router context and is not what any test here is checking; a
 * component's own markup is.
 *
 * Usage: node --import ./scripts/tsx-loader.mjs --test "components/*.test.mjs"
 */
import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("./tsx-hooks.mjs", pathToFileURL(import.meta.filename));

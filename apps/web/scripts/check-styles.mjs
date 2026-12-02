#!/usr/bin/env node
/**
 * Styling guard. Runs as part of `pnpm lint` in apps/web:
 *   "lint": "eslint . && node scripts/check-styles.mjs"
 * (Next 16 removed `next lint`, and `next build` no longer lints, so CI and every checkpoint
 * must run `pnpm lint` itself.)
 *
 * Project rule: proper CSS only.
 *   - no inline `style={…}` / `style="…"` in components
 *   - every className is a CSS Module reference (styles.x, `${styles.a} ${styles.b}`,
 *     or a passed-through `className` prop), never a literal utility/helper string
 *   - CSS Modules use tokens: no raw hex or rgb()/hsl()/hwb() colors outside tokens.css / base.css
 *
 * Turbopack (the default bundler in Next 16) compiles CSS Modules with Lightning CSS, which does
 * NOT support these. Each one is an error here, because the build either fails or silently
 * treats the file as global CSS:
 *   - standalone `:global` / `:local` (only the function form `:global(.x)` works)
 *   - `@value`
 *   - ICSS `:import(…)` / `:export { … }`
 *   - `composes: x from "./plain.css"` or `@import "./plain.css"` inside a module
 *     (a non-.module.css file is global; rename it to .module.css)
 *   - `import styles from "./x.css"` in a component (a plain .css file has no class map)
 * Source: https://nextjs.org/docs/app/api-reference/turbopack (checked 2026-12)
 *
 *   node scripts/check-styles.mjs              # all checks
 *   node scripts/check-styles.mjs --no-css     # skip the raw-color check (e.g. mid-migration)
 *   node scripts/check-styles.mjs --precision  # also list values with more than 5 decimals
 *                                              # (Lightning CSS rounds them; parity hint, not an error)
 *   node scripts/check-styles.mjs --root <dir> # scan another folder (default: ../src)
 *   node scripts/check-styles.mjs --help
 *
 * Raw colors are allowed in tokens.css, base.css and globals.css, and anywhere under the
 * component-library ROUTE folder src/app/components/ (its own swatch and demo chrome is tooling,
 * not site design). The shared components in src/components/ get no such allowance. The brand
 * guide (src/app/brand/) is not allow-listed either: it reads brand inks from tokens
 * (--color-{prefix}-{key}) and draws swatches as SVG fill attributes.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
if (flag("--help") || flag("-h")) {
  // Print the header comment as usage.
  const head = readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0];
  console.log(head.replace(/^#!.*\n\/\*\*\n?/, "").replace(/^ \* ?/gm, "").trimEnd());
  process.exit(0);
}
const rootIdx = argv.indexOf("--root");
const ROOT = rootIdx >= 0 && argv[rootIdx + 1] ? resolve(argv[rootIdx + 1]) : join(import.meta.dirname, "..", "src");
const CHECK_CSS = !flag("--no-css");
const PRECISION = flag("--precision");
if (!existsSync(ROOT) || !statSync(ROOT).isDirectory()) {
  console.error(`check-styles: no such folder ${ROOT} (pass --root <src dir>)`);
  process.exit(2);
}

// Files allowed to hold raw color values: the token source, the ported WP reset, and the
// component-library route's own UI chrome (src/app/components/, the /components/ route; it is
// tooling, not site design). Not src/components/, where the site's shared components live.
const CSS_ALLOW = new Set(["tokens.css", "base.css", "globals.css"]);
const CSS_ALLOW_DIRS = [join(ROOT, "app", "components") + sep];
const SKIP_DIRS = new Set(["node_modules", ".next", "out", "build", "parity"]);

const code = []; // .tsx/.jsx/.ts/.js
const modules = []; // *.module.css
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(p);
    } else if (/\.(tsx|jsx|ts|js|mjs)$/.test(name) && !/\.d\.ts$/.test(name)) code.push(p);
    else if (/\.module\.css$/.test(name)) modules.push(p);
  }
})(ROOT);

const problems = [];
const notes = [];
const at = (file, i) => `${relative(join(ROOT, ".."), file)}:${i + 1}`;
// Blank out comments but keep line numbers.
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
const isModulePath = (spec) => /\.module\.css$/.test(spec);

// --- components -------------------------------------------------------------------------------
for (const file of code) {
  const isMarkup = /\.(tsx|jsx)$/.test(file);
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      if (isMarkup) {
        if (/\bstyle=\{\{|\bstyle="/.test(line)) problems.push(`${at(file, i)}  inline style`);
        for (const m of line.matchAll(/className=("[^"]*"|'[^']*'|\{`[^`]*`\})/g)) {
          // Strip interpolations (${styles.x}, ${className}); anything left is a literal class.
          const literal = m[1].replace(/\$\{[^}]+\}/g, "").replace(/[{}"'`\s]/g, "");
          if (literal.length) problems.push(`${at(file, i)}  literal className ${m[1]}`);
        }
      }
      // A default/namespace import of a plain .css file: it is global CSS, `styles.x` is undefined.
      const imp = line.match(/^\s*import\s+(?:\*\s+as\s+)?\w+\s+from\s+["']([^"']+\.css)["']/);
      if (imp && !isModulePath(imp[1])) {
        problems.push(`${at(file, i)}  class map imported from plain CSS "${imp[1]}" (rename it to .module.css)`);
      }
    });
}

// --- CSS Modules --------------------------------------------------------------------------------
for (const file of modules) {
  const name = file.split("/").pop();
  const colorCheck = CHECK_CSS && !CSS_ALLOW.has(name) && !CSS_ALLOW_DIRS.some((d) => file.startsWith(d));
  const src = stripComments(readFileSync(file, "utf8"));
  src.split("\n").forEach((line, i) => {
    if (colorCheck) {
      // Drop url(...) first: `url(#fade)` is an SVG fragment id, not a color.
      const l = line.replace(/url\([^)]*\)/gi, "url()");
      if (/:\s*[^;]*(?<![\w&-])#[0-9a-fA-F]{3,8}\b/.test(l)) problems.push(`${at(file, i)}  raw hex (use a token)`);
      if (/:\s*[^;]*\b(rgba?|hsla?|hwb)\(/.test(l)) problems.push(`${at(file, i)}  raw color function (use a token)`);
    }
    // Turbopack / Lightning CSS: unsupported CSS Modules features.
    if (/:(global|local)\b(?!\s*\()/.test(line)) {
      problems.push(`${at(file, i)}  standalone :global/:local (Turbopack supports only the function form :global(.x))`);
    }
    if (/^\s*@value\b/.test(line)) problems.push(`${at(file, i)}  @value (not supported by Turbopack; use a token in tokens.css)`);
    if (/:import\s*\(/.test(line)) problems.push(`${at(file, i)}  ICSS :import() (not supported by Turbopack)`);
    if (/:export\s*\{|^\s*:export\b/.test(line)) problems.push(`${at(file, i)}  ICSS :export (not supported by Turbopack)`);
    const comp = line.match(/\bcomposes\s*:[^;]*\bfrom\s+["']([^"']+)["']/);
    if (comp && !isModulePath(comp[1])) {
      problems.push(`${at(file, i)}  composes from plain CSS "${comp[1]}" (it is global under Turbopack; rename it to .module.css)`);
    }
    const imp = line.match(/^\s*@import\s+(?:url\()?\s*["']([^"']+\.css)["']/);
    if (imp && !isModulePath(imp[1])) {
      problems.push(`${at(file, i)}  @import of plain CSS "${imp[1]}" inside a module (it becomes global; rename it to .module.css)`);
    }
    if (PRECISION) {
      for (const m of line.matchAll(/(?<![\w#.-])-?\d*\.(\d{6,})(?=[a-z%]*\b|[\s;,)])/gi)) {
        notes.push(`${at(file, i)}  ${m[0]} has ${m[1].length} decimals; Lightning CSS rounds to 5`);
      }
    }
  });
}

if (notes.length) console.log(`check-styles precision notes (not errors):\n  ${notes.join("\n  ")}`);
if (problems.length) {
  console.error(`Styling rule violations (use CSS Modules + tokens, no inline styles):\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`check-styles: ${code.length} source files + ${modules.length} CSS Modules clean`);

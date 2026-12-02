#!/usr/bin/env node
/**
 * design-md.mjs: writes the ROOT DESIGN.md from packages/brand/brands/*.json, and checks it.
 * Copy to packages/brand/scripts/design-md.mjs, with brand.schema.json at packages/brand/brand.schema.json.
 * Node 24 (the toolchain baseline), no dependencies.
 *
 * Before phase 5 the package has no brand files yet (an empty or missing brands/ folder): --check and
 * --validate then print a warning and exit 0, so `pnpm lint` passes on the empty scaffold. A plain
 * run (write) still exits 2, since there is nothing to write.
 *
 *   node scripts/design-md.mjs              write DESIGN.md (package "build" step, via `pnpm brand`)
 *   node scripts/design-md.mjs --check      exit 1 if DESIGN.md is stale or hand-edited, a brand file
 *                                           breaks the schema, or tokens.css drifts from the JSON
 *                                           (package "lint" step, so root `pnpm lint` runs it)
 *   node scripts/design-md.mjs --validate   schema and consistency checks only
 *
 * Options:
 *   --pkg <dir>          the brand package (default: the folder above this script)
 *   --out <file>         DESIGN.md to write/check (default: <pkg>/../../DESIGN.md, the repo root)
 *   --tokens <file>      tokens.css to compare (default: <repo>/apps/web/src/styles/tokens.css;
 *                        a missing file is a warning, not an error)
 *   --schema <file>      brand.schema.json (default: <pkg>/brand.schema.json, then next to this script)
 *   --hash-extra <file>  another file whose change makes DESIGN.md stale (repeatable;
 *                        <repo>/apps/web/scripts/brand-assets.sh is included when it exists)
 *   --strict             missing logo files are errors, not warnings
 *
 * Exit codes: 0 ok, 1 check failed, 2 bad input or usage.
 *
 * The "brand-export" hash in the generated comment is a sha256 over every brand JSON, every logo
 * SVG, every file in <pkg>/scripts, the schema and the extras (paths sorted, CRLF read as LF).
 * DESIGN.md never holds a timestamp, so the same inputs always produce the same file.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HELP = readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0].replace(/^#!.*\n\/\*\*\n?/, "").replace(/^ \* ?/gm, "");

// ---------------------------------------------------------------------------------------------
// Arguments
const argv = process.argv.slice(2);
const opts = { check: false, validate: false, strict: false, extras: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const val = () => {
    const v = argv[++i];
    if (!v || v.startsWith("--")) usage(`${a} needs a value`);
    return v;
  };
  if (a === "-h" || a === "--help") { process.stdout.write(HELP); process.exit(0); }
  else if (a === "--check") opts.check = true;
  else if (a === "--validate") opts.validate = true;
  else if (a === "--strict") opts.strict = true;
  else if (a === "--pkg") opts.pkg = val();
  else if (a === "--out") opts.out = val();
  else if (a === "--tokens") opts.tokens = val();
  else if (a === "--schema") opts.schema = val();
  else if (a === "--hash-extra") opts.extras.push(val());
  else usage(`unknown argument ${a}`);
}
function usage(msg) {
  console.error(`design-md: ${msg}\nRun with --help for usage.`);
  process.exit(2);
}
function fail(msg) {
  console.error(`design-md: ${msg}`);
  process.exit(2);
}

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PKG = resolve(opts.pkg ?? join(SCRIPT_DIR, ".."));
const REPO = resolve(PKG, "..", "..");
const OUT = resolve(opts.out ?? join(REPO, "DESIGN.md"));
const ROOT = dirname(OUT); // links in DESIGN.md are relative to where it lives
const TOKENS = resolve(opts.tokens ?? join(REPO, "apps", "web", "src", "styles", "tokens.css"));
const BRANDS_DIR = join(PKG, "brands");
const LOGO_DIR = join(PKG, "logo");
const SCHEMA_PATH = [opts.schema, join(PKG, "brand.schema.json"), join(SCRIPT_DIR, "brand.schema.json")]
  .filter(Boolean)
  .map((p) => resolve(p))
  .find((p) => existsSync(p));

const hasBrandsDir = existsSync(BRANDS_DIR) && statSync(BRANDS_DIR).isDirectory();
const noBrandFiles = !hasBrandsDir || !readdirSync(BRANDS_DIR).some((f) => f.endsWith(".json"));
if (noBrandFiles && (opts.check || opts.validate)) {
  // The empty scaffold (phase 3): brand files arrive in phase 5. Nothing to check yet.
  console.warn(`warning: no brand files in ${BRANDS_DIR} yet (expected brands/{slug}.json, added in phase 5); skipping the brand check`);
  process.exit(0);
}
if (!hasBrandsDir) {
  fail(`no brands folder at ${BRANDS_DIR} (pass --pkg <packages/brand>)`);
}
if (!SCHEMA_PATH) fail(`brand.schema.json not found (copy it to ${join(PKG, "brand.schema.json")} or pass --schema)`);

const posix = (p) => p.split(sep).join("/");
const rel = (p) => posix(relative(ROOT, p)) || ".";
const errors = [];
const warnings = [];

// ---------------------------------------------------------------------------------------------
// Minimal JSON Schema subset (what brand.schema.json uses): type (incl. arrays, "integer", "null"),
// required, properties, additionalProperties:false, items, enum, pattern, minLength, maxLength,
// minItems, maxItems, minimum, maximum, $ref to #/$defs/*.
let schema;
try {
  schema = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
} catch (e) {
  fail(`cannot read ${SCHEMA_PATH}: ${e.message}`);
}
const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
function validate(node, value, path, out) {
  if (node.$ref) {
    const m = node.$ref.match(/^#\/\$defs\/(.+)$/);
    if (!m || !schema.$defs?.[m[1]]) throw new Error(`schema: unsupported $ref ${node.$ref}`);
    return validate(schema.$defs[m[1]], value, path, out);
  }
  if (node.type) {
    const types = [].concat(node.type);
    const t = typeOf(value);
    const ok = types.some((want) => want === t || (want === "integer" && Number.isInteger(value)) || (want === "number" && t === "number"));
    if (!ok) return out.push(`${path}: expected ${types.join(" or ")}, got ${t}`);
  }
  if (node.enum && !node.enum.includes(value)) out.push(`${path}: ${JSON.stringify(value)} is not one of ${node.enum.join(", ")}`);
  if (typeof value === "string") {
    if (node.minLength != null && value.length < node.minLength) out.push(`${path}: must not be empty`);
    if (node.maxLength != null && value.length > node.maxLength) out.push(`${path}: longer than ${node.maxLength} characters`);
    if (node.pattern && !new RegExp(node.pattern).test(value)) out.push(`${path}: ${JSON.stringify(value)} does not match ${node.pattern}`);
  }
  if (typeof value === "number") {
    if (node.minimum != null && value < node.minimum) out.push(`${path}: below ${node.minimum}`);
    if (node.maximum != null && value > node.maximum) out.push(`${path}: above ${node.maximum}`);
  }
  if (Array.isArray(value)) {
    if (node.minItems != null && value.length < node.minItems) out.push(`${path}: needs at least ${node.minItems} item(s)`);
    if (node.maxItems != null && value.length > node.maxItems) out.push(`${path}: at most ${node.maxItems} item(s)`);
    if (node.items) value.forEach((v, i) => validate(node.items, v, `${path}[${i}]`, out));
  }
  if (typeOf(value) === "object") {
    for (const k of node.required ?? []) if (!(k in value)) out.push(`${path}: missing "${k}"`);
    for (const [k, v] of Object.entries(value)) {
      if (node.properties?.[k]) validate(node.properties[k], v, `${path}.${k}`, out);
      else if (node.additionalProperties === false) out.push(`${path}: unknown key "${k}"`);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Load and check brands
const brandFiles = readdirSync(BRANDS_DIR).filter((f) => f.endsWith(".json")).sort();
if (!brandFiles.length) fail(`no brand files in ${BRANDS_DIR} (expected brands/{slug}.json)`);

const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const validDate = (d) => {
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};

const brands = [];
for (const file of brandFiles) {
  const where = `brands/${file}`;
  let data;
  try {
    data = JSON.parse(readFileSync(join(BRANDS_DIR, file), "utf8"));
  } catch (e) {
    errors.push(`${where}: not valid JSON (${e.message})`);
    continue;
  }
  const out = [];
  validate(schema, data, where, out);
  if (out.length) {
    errors.push(...out);
    continue; // the rest assumes the shape is right
  }
  const slug = file.replace(/\.json$/, "");
  if (data.slug !== slug) errors.push(`${where}: slug "${data.slug}" must equal the file name "${slug}"`);
  if (!validDate(data.edition.date)) errors.push(`${where}.edition.date: ${data.edition.date} is not a real date`);
  for (const r of data.retired ?? []) if (r.date && !validDate(r.date)) errors.push(`${where}.retired: ${r.date} is not a real date`);
  const dupes = (list, label) => {
    const seen = new Set();
    for (const k of list) {
      if (seen.has(k)) errors.push(`${where}: duplicate ${label} "${k}"`);
      seen.add(k);
    }
  };
  dupes(data.colors.map((c) => c.key), "color key");
  dupes(data.marks.map((m) => m.key), "mark key");
  for (const c of data.colors) {
    const want = hexToRgb(c.hex);
    if (want.some((v, i) => v !== c.rgb[i])) {
      errors.push(`${where}: color "${c.key}" rgb [${c.rgb.join(", ")}] does not match ${c.hex} (expected [${want.join(", ")}])`);
    }
  }
  for (const m of data.marks) {
    dupes(m.inks, `ink in mark "${m.key}"`);
    for (const ink of m.inks) {
      const f = join(LOGO_DIR, `${data.slug}-${m.key}-${ink}.svg`);
      if (!existsSync(f)) (opts.strict ? errors : warnings).push(`${where}: mark "${m.key}" ink "${ink}" has no file logo/${basename(f)}`);
    }
  }
  if (data.type.some((t) => t.license === "unconfirmed") && data.edition.status !== "proposed") {
    errors.push(`${where}: edition is "${data.edition.status}" but a font license is still unconfirmed (see docs/brand-signoff.md)`);
  }
  if ((data.signOff ?? []).some((s) => s.status === "open") && data.edition.status !== "proposed") {
    errors.push(`${where}: edition is "${data.edition.status}" but sign-off items are still open`);
  }
  brands.push(data);
}
{
  const prefixes = new Map();
  for (const b of brands) {
    if (prefixes.has(b.tokenPrefix)) errors.push(`tokenPrefix "${b.tokenPrefix}" is used by both ${prefixes.get(b.tokenPrefix)} and ${b.slug}`);
    prefixes.set(b.tokenPrefix, b.slug);
  }
  const defaults = brands.filter((b) => b.default);
  if (defaults.length > 1) errors.push(`more than one brand sets "default": ${defaults.map((b) => b.slug).join(", ")}`);
}
if (errors.length) report(errors, warnings, 1);

// ---------------------------------------------------------------------------------------------
// Hash of the inputs
function listFiles(dir, test) {
  if (!existsSync(dir)) return [];
  const found = [];
  (function walk(d) {
    for (const name of readdirSync(d)) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (test(name)) found.push(p);
    }
  })(dir);
  return found;
}
const hashInputs = new Set([
  ...listFiles(BRANDS_DIR, (n) => n.endsWith(".json")),
  ...listFiles(LOGO_DIR, (n) => n.endsWith(".svg")),
  ...listFiles(join(PKG, "scripts"), () => true),
  SCHEMA_PATH,
]);
const defaultExtra = join(REPO, "apps", "web", "scripts", "brand-assets.sh");
if (existsSync(defaultExtra)) hashInputs.add(defaultExtra);
for (const e of opts.extras) {
  const p = resolve(e);
  if (!existsSync(p)) fail(`--hash-extra ${e}: no such file`);
  hashInputs.add(p);
}
const hash = createHash("sha256");
for (const p of [...hashInputs].map((p) => [posix(relative(REPO, p)), p]).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  hash.update(`${p[0]}\0`);
  const buf = readFileSync(p[1]);
  hash.update(buf.includes(0) ? buf : buf.toString("utf8").replace(/\r\n/g, "\n"));
  hash.update("\0");
}
// The rendered paths depend on --tokens/--schema, so they are part of the hash too.
hash.update(`paths\0${rel(TOKENS)}\0${rel(SCHEMA_PATH)}\0${rel(PKG)}\0`);
const exportHash = hash.digest("hex");

// ---------------------------------------------------------------------------------------------
// Render
const STATUS = { proposed: "Proposed", approved: "Approved", released: "Released" };
const LICENSE = { unconfirmed: "**Unconfirmed**", confirmed: "Confirmed in writing", "open-source": "Open source", system: "System font" };
const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const ordered = [...brands].sort((a, b) => (b.default ? 1 : 0) - (a.default ? 1 : 0) || (a.slug < b.slug ? -1 : 1));

function render() {
  const L = [];
  const pkgRel = rel(PKG);
  L.push(`<!-- Generated by ${rel(join(PKG, "scripts", "design-md.mjs"))}. Do not edit this file.`);
  L.push(`     Change ${pkgRel}/brands/*.json (or the logo SVGs), then run \`pnpm brand\`.`);
  L.push(`     \`pnpm lint\` fails while this file is out of date.`);
  L.push(`     brand-export: ${exportHash} -->`);
  L.push("");
  L.push("# Design");
  L.push("");
  L.push("Where design decisions live in this repo, and the brand identity values. This file is generated");
  L.push("from the brand package. The website's own design system (components, spacing, motion) is");
  L.push("`apps/web/DESIGN.md`, written by hand; design tools and skills write only there.");
  L.push("");
  L.push("## Where to look");
  L.push("");
  L.push("| What | Where |");
  L.push("|---|---|");
  L.push(`| Brand source of truth | \`${pkgRel}/brands/{slug}.json\` (schema: \`${rel(SCHEMA_PATH)}\`) |`);
  L.push(`| Logo SVGs used by code | \`${pkgRel}/logo/{slug}-{mark}-{ink}.svg\` |`);
  L.push(`| Site tokens | \`${rel(TOKENS)}\` (brand inks repeated as \`--color-{prefix}-{key}\`, checked by \`pnpm lint\`) |`);
  L.push("| Site design system | `apps/web/DESIGN.md` (hand-written) |");
  L.push("| Brand guide | `/brand/` (unlinked, noindex; switch: `WP2NEXT_BRAND_ROUTE`) |");
  L.push("| Component library | `/components/` (unlinked, noindex; switch: `WP2NEXT_COMPONENTS_ROUTE`) |");
  L.push("| Exports for print, social and email | `assets/` (generated; originals are not in git) |");
  L.push("| Approvals | `docs/brand-signoff.md` |");
  for (const b of ordered) {
    const so = b.signOff ?? [];
    const open = so.filter((s) => s.status === "open");
    L.push("");
    L.push(`## ${b.name}${b.short && b.short !== b.name ? ` (${b.short})` : ""}`);
    L.push("");
    const bits = [`Edition ${b.edition.version}, ${b.edition.date}, **${STATUS[b.edition.status]}**`];
    if (b.relation) bits.push(`relation: ${b.relation}`);
    bits.push(`slug \`${b.slug}\``, `tokens \`--color-${b.tokenPrefix}-*\``);
    bits.push(so.length ? `sign-off: ${so.length - open.length} of ${so.length} closed` : "sign-off: no items");
    L.push(`${bits.join(" · ")}.`);
    L.push("");
    L.push("### Color");
    L.push("");
    L.push("| Key | Name | Role | HEX | RGB | CMYK | Pantone |");
    L.push("|---|---|---|---|---|---|---|");
    for (const c of b.colors) {
      L.push(`| \`${c.key}\` | ${cell(c.name)} | ${cell(c.role)} | \`${c.hex.toUpperCase()}\` | ${c.rgb.join(" ")} | ${c.cmyk ? c.cmyk.join(" ") : "not supplied"} | ${cell(c.pantone ?? "")} |`);
    }
    const cnotes = b.colors.flatMap((c) => (c.notes ?? []).map((n) => `- \`${c.key}\`: ${n}`));
    if (cnotes.length) L.push("", ...cnotes);
    L.push("");
    L.push("### Type");
    L.push("");
    if (!b.type.length) L.push("No typefaces recorded yet.");
    else {
      L.push("| Typeface | Role | License | Source |");
      L.push("|---|---|---|---|");
      for (const t of b.type) L.push(`| ${cell(t.name)} | ${cell(t.role)} | ${LICENSE[t.license]} | ${cell(t.source ?? "")} |`);
      const tnotes = b.type.flatMap((t) => (t.notes ?? []).map((n) => `- ${t.name}: ${n}`));
      if (tnotes.length) L.push("", ...tnotes);
      if (b.type.some((t) => t.license === "unconfirmed")) {
        L.push("", "An unconfirmed license blocks release. Font files stay out of git and out of `public/`.");
      }
    }
    L.push("");
    L.push("### Marks");
    L.push("");
    if (!b.marks.length) L.push("No marks recorded yet.");
    else {
      L.push("| Key | Name | Role | Inks | Files | Use |");
      L.push("|---|---|---|---|---|---|");
      for (const m of b.marks) {
        const extra = [m.status === "proposed" ? "Proposed." : "", m.secondLine ? `Second line: ${m.secondLine}.` : "", m.minSize ? `Minimum ${[m.minSize.px && `${m.minSize.px}px`, m.minSize.in && `${m.minSize.in}in`].filter(Boolean).join(" / ")}.` : "", m.clearSpace ? `Clear space: ${m.clearSpace}.` : ""].filter(Boolean).join(" ");
        L.push(`| \`${m.key}\` | ${cell(m.name)} | ${cell(m.role)} | ${m.inks.join(", ")} | \`logo/${b.slug}-${m.key}-{ink}.svg\` | ${cell(`${m.use}${extra ? ` ${extra}` : ""}`)} |`);
      }
      const mnotes = b.marks.flatMap((m) => (m.notes ?? []).map((n) => `- \`${m.key}\`: ${n}`));
      if (mnotes.length) L.push("", ...mnotes);
    }
    if (b.retired?.length) {
      L.push("", "### Retired", "");
      for (const r of b.retired) L.push(`- \`${r.key}\` ${r.name}${r.date ? ` (${r.date})` : ""}: ${r.reason}`);
    }
    if (open.length) {
      L.push("", "### Before release", "");
      for (const s of open) L.push(`- [ ] ${s.item} (${s.kind})${s.detail ? `: ${s.detail}` : ""}`);
    }
  }
  L.push("");
  return L.join("\n");
}
const md = render();

// ---------------------------------------------------------------------------------------------
// Token drift: every --color-{prefix}-{key} in tokens.css must equal the JSON hex.
function tokenDrift() {
  if (!existsSync(TOKENS)) {
    warnings.push(`no tokens file at ${rel(TOKENS)}: token drift not checked (pass --tokens)`);
    return;
  }
  const css = readFileSync(TOKENS, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const byPrefix = [...brands].sort((a, b) => b.tokenPrefix.length - a.tokenPrefix.length);
  const norm = (v) => {
    const s = v.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(s)) return `#${[...s.slice(1)].map((ch) => ch + ch).join("")}`;
    return s;
  };
  const lines = css.split("\n");
  let matched = 0;
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/--color-([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
      const name = m[1];
      const brand = byPrefix.find((b) => name.startsWith(`${b.tokenPrefix}-`));
      if (!brand) continue;
      matched++;
      const key = name.slice(brand.tokenPrefix.length + 1);
      const at = `${rel(TOKENS)}:${i + 1}`;
      const color = brand.colors.find((c) => c.key === key);
      if (!color) {
        errors.push(`${at}: --color-${name} has no color "${key}" in brands/${brand.slug}.json (add it there, or rename the token outside the --color-${brand.tokenPrefix}- prefix)`);
        continue;
      }
      const v = norm(m[2]);
      if (!/^#[0-9a-f]{6}$/.test(v)) errors.push(`${at}: --color-${name} is "${m[2].trim()}"; brand tokens must be the literal hex ${color.hex.toLowerCase()}`);
      else if (v !== color.hex.toLowerCase()) errors.push(`${at}: --color-${name} is ${v} but brands/${brand.slug}.json says ${color.hex.toLowerCase()} (the JSON is the source: fix the token, or if the brand color really changed, change the JSON, run \`pnpm brand\` and then the token)`);
    }
  });
  if (!matched) warnings.push(`${rel(TOKENS)} repeats no brand inks (--color-{prefix}-{key}); nothing to compare`);
}

// ---------------------------------------------------------------------------------------------
function report(errs, warns, code) {
  for (const w of warns) console.warn(`warning: ${w}`);
  if (errs.length) console.error(`design-md: ${errs.length} problem(s)\n  ${errs.join("\n  ")}`);
  process.exit(code);
}

if (opts.validate) {
  tokenDrift();
  if (errors.length) report(errors, warnings, 1);
  for (const w of warnings) console.warn(`warning: ${w}`);
  console.log(`design-md: ${brands.length} brand file(s) valid`);
  process.exit(0);
}

if (opts.check) {
  if (!existsSync(OUT)) errors.push(`${rel(OUT)} is missing: run \`pnpm brand\``);
  else {
    const current = readFileSync(OUT, "utf8").replace(/\r\n/g, "\n");
    const found = current.match(/brand-export: ([0-9a-f]{64})/);
    if (!found) errors.push(`${rel(OUT)} has no brand-export hash: it was not generated by this script (run \`pnpm brand\`)`);
    else if (found[1] !== exportHash) errors.push(`${rel(OUT)} is out of date with ${rel(PKG)} (brand-export ${found[1].slice(0, 12)}… ≠ ${exportHash.slice(0, 12)}…): run \`pnpm brand\` and commit the result`);
    else if (current !== md) errors.push(`${rel(OUT)} was edited by hand: run \`pnpm brand\` (hand-written design notes go in apps/web/DESIGN.md)`);
  }
  tokenDrift();
  if (errors.length) report(errors, warnings, 1);
  for (const w of warnings) console.warn(`warning: ${w}`);
  console.log(`design-md: ${rel(OUT)} is current (${brands.length} brand(s), brand-export ${exportHash.slice(0, 12)}…)`);
  process.exit(0);
}

writeFileSync(OUT, md);
tokenDrift(); // report drift on build too, without failing it
for (const w of warnings) console.warn(`warning: ${w}`);
for (const e of errors) console.warn(`warning: ${e}`);
console.log(`design-md: wrote ${rel(OUT)} (${brands.length} brand(s), brand-export ${exportHash.slice(0, 12)}…)`);

#!/usr/bin/env node
/**
 * Language guard for the wp2next project itself: en-US spelling.
 *
 * Runs as part of `pnpm lint` (root, and apps/web). No dependencies; Node 24.
 *
 * Scope: the wp2next repo's own text, i.e. apps/, packages/, docs/, skills/, commands/,
 * .claude-plugin/, .github/ and the root *.md files (prose, code, config and SVG comments). It does NOT apply to the sites the skill
 * generates: a client site may well be written in British English, so this script is not
 * part of the skill's scaffold or its process rules.
 *
 * It flags common British spellings (colour, behaviour, licence, centre, grey, cancelled,
 * judgement, whilst, ...) with whole-word matching. Any -ise/-ised/-ising/-isation word is
 * flagged unless its stem is on the ISE_OK list (promise, enterprise, advertise, otherwise...),
 * so a new British verb is caught without adding it here first. Case is matched as written:
 * "grey", "Grey" and "GREY" all hit, and so does a camelCase part such as "midGrey"; the
 * letters around a hit must not continue the word ("greyhound" is fine).
 *
 * Exceptions live in scripts/us-english-allow.txt: one exact phrase per line, each with a
 * comment saying why it must stay (an official proper name, quoted vendor UI text, a URL,
 * a third-party identifier). An allowed phrase is blanked out of the line before matching.
 *
 *   node scripts/check-us-english.mjs           # check; exit 1 and print file:line:word on hits
 *   node scripts/check-us-english.mjs --count   # also print a per-word tally
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ALLOW_FILE = join(ROOT, "scripts", "us-english-allow.txt");

const SCAN_DIRS = ["apps", "packages", "docs", "skills", "commands", ".claude-plugin", ".github"];
const EXTENSIONS = new Set([
  ".md", ".mdx", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".css", ".json", ".yml", ".yaml", ".py", ".sh",
  ".svg", ".html", ".txt", ".toml",
]);
const SKIP_DIRS = new Set(["node_modules", ".next", "dist", "build", "out", ".impeccable", ".turbo", ".vercel"]);
const SKIP_FILES = new Set([
  "pnpm-lock.yaml", "package-lock.json", "yarn.lock", "bun.lock", "next-env.d.ts",
]);

// -ise words. Every word ending in -ise, -ised, -ises, -ising, -iser(s), -isable or
// -isation(s) is British unless its stem (the word minus that ending, minus a common prefix)
// is one of these, which are spelled -ise in US English too.
const ISE_ENDINGS = "(e|ed|es|ing|er|ers|able|ation|ations)";
const ISE_OK = new Set([
  "advertis", "advis", "anis", "apprais", "appris", "aris", "bruis", "chastis", "chemis",
  "circumcis", "compris", "compromis", "concis", "cris", "cruis", "demis", "despis", "devis",
  "dis", "disguis", "elis", "enterpris", "excis", "exercis", "expertis", "franchis", "guis",
  "improvis", "incis", "imprecis", "louis", "merchandis", "mis", "nois", "paradis", "pois",
  "porpois", "prais", "precis", "premis", "promis", "rais", "repris", "revis",
  "ris", "supervis", "surpris", "televis", "tortois", "treatis", "turquois",
  "valis", "vis", "denis", "fundrais", "sunris", "upris", "pris", "ceris", "mortis",
]);
const ISE_PREFIXES = ["", "re", "un", "dis", "pre", "mis", "non", "micro", "multi", "over", "under", "self", "co"];
const ISE_RE = new RegExp(
  `(?:(?<![A-Za-z])|(?<=[a-z])(?=[A-Z]))([A-Z]?[a-z]+is${ISE_ENDINGS})(?![a-z])`,
  "g",
);
function iseIsBritish(word) {
  const w = word.toLowerCase();
  const m = w.match(new RegExp(`^(.*is)${ISE_ENDINGS}$`));
  if (!m) return false;
  const stem = m[1];
  if (stem.endsWith("wis")) return false; // likewise, otherwise, clockwise, pairwise
  for (const p of ISE_PREFIXES) {
    if (stem.startsWith(p) && ISE_OK.has(stem.slice(p.length))) return false;
  }
  return true;
}

// Lowercase regex sources (letters, groups, `|` and `?` only, so they can be re-cased).
const PATTERNS = [
  "colour(s|ed|ing|ful|less|way|ways)?",
  "behaviour(s|al|ally)?",
  "licence(s|d)?",
  "centre(s|d|piece|pieces)?",
  "centring",
  "metre(s)?", "kilometre(s)?", "centimetre(s)?", "millimetre(s)?",
  "litre(s)?", "fibre(s)?", "theatre(s)?", "calibre",
  "offence(s)?", "pretence(s)?",
  "flavour(s|ed|ing|ful|less|some)?",
  "armour(s|ed)?",
  "harbour(s|ed|ing)?",
  "odour(s|less)?",
  "vapour(s)?",
  "vigour",
  "rigour",
  "endeavour(s|ed|ing)?",
  "savour(s|ed|ing|y)?",
  "parlour(s)?",
  "tumour(s)?",
  "emphasis(e|ed|es|ing)",           // the verb; the noun "emphasis" is fine
  "analys(e|ed|ing)",                // the verb; "analysis" and the plural "analyses" are fine
  "catalogue(s|d)?",
  "honour(s|ed|ing|able)?",
  "favour(s|ed|ing|able|ite|ites)?",
  "labour(s|ed|ing)?",
  "neighbour(s|ing|hood|hoods)?",
  "rumour(s|ed)?",
  "humour",
  "grey(s|ed|ing|er|est|ish|scale)?",
  "cancell(ed|ing)",
  "travell(ed|ing|er|ers)",
  "modell(ed|ing|er|ers)",
  "labell(ed|ing|er|ers)",
  "diall(ed|ing|er|ers)",
  "signall(ed|ing|er|ers)",
  "totall(ed|ing)",
  "fuell(ed|ing)",
  "levell(ed|ing|er|ers)",
  "channell(ed|ing)",
  "tunnell(ed|ing)",
  "counsell(ed|ing|or|ors)",
  "equall(ed|ing)",
  "quarrell(ed|ing)",
  "marvell(ed|ing|ous)",
  "jewell(er|ers|ery)",
  "instalment(s)?",
  "skilful(ly)?",
  "wilful(ly)?",
  "focuss(ed|es|ing)",
  "ageing",
  "sceptic(s|al|ism)?",
  "manoeuvr(e|es|ed|ing)",
  "tyre(s)?",
  "fulfil(s|ment)?",
  "enrol(s|ment|ments)?",
  "judgement(s)?",
  "programme(s)?",
  "defence(s)?",
  "whilst",
  "amongst",
  "learnt",
  "spelt",
  "artefact(s)?",
  "aluminium",
  "cheque(s)?",
  "practis(e|ed|es|ing)",
];

// Prefixed forms are British too: recoloured, unlabelled, dishonour, watercolour, autodialled.
const PREFIX = "(re|un|dis|pre|mis|non|multi|water|auto)?";

function variants(raw) {
  const src = PREFIX + "(" + raw + ")";
  const cap = "(Re|Un|Dis|Pre|Mis|Non|Multi|Water|Auto)(" + raw + ")|(" + raw[0].toUpperCase() + raw.slice(1) + ")";
  const upper = src.toUpperCase();
  // lower: no letter before; Cap: no capital before (so camelCase "midGrey" hits);
  // UPPER: no letter before or after. lower/Cap: no lowercase letter after.
  return `(?:(?<![A-Za-z])(?:${src})(?![a-z])|(?<![A-Z])(?:${cap})(?![a-z])|(?<![A-Za-z])(?:${upper})(?![A-Za-z]))`;
}
const RE = new RegExp(PATTERNS.map(variants).join("|"), "g");

function loadAllow() {
  if (!existsSync(ALLOW_FILE)) return [];
  return readFileSync(ALLOW_FILE, "utf8")
    .split("\n")
    .map((l) => l.replace(/\s+#.*$/, "").trim())
    .filter((l) => l && !l.startsWith("#"));
}

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) yield* walk(p);
    } else if (e.isFile()) {
      if (SKIP_FILES.has(e.name) || e.name.endsWith(".tsbuildinfo")) continue;
      if (EXTENSIONS.has(extname(e.name))) yield p;
    }
  }
}

function files() {
  const out = [];
  for (const d of SCAN_DIRS) {
    const p = join(ROOT, d);
    if (existsSync(p) && statSync(p).isDirectory()) out.push(...walk(p));
  }
  for (const name of readdirSync(ROOT)) {
    if (name.endsWith(".md") && statSync(join(ROOT, name)).isFile()) out.push(join(ROOT, name));
  }
  return out;
}

const allow = loadAllow();
const count = process.argv.includes("--count");
const hits = [];
for (const file of files()) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((raw, i) => {
    let line = raw;
    for (const a of allow) if (line.includes(a)) line = line.split(a).join(" ".repeat(a.length));
    for (const m of line.matchAll(RE)) hits.push({ file: relative(ROOT, file), line: i + 1, word: m[0] });
    for (const m of line.matchAll(ISE_RE)) {
      if (iseIsBritish(m[1])) hits.push({ file: relative(ROOT, file), line: i + 1, word: m[1] });
    }
  });
}

for (const h of hits) console.log(`${h.file}:${h.line}:${h.word}`);
if (count && hits.length) {
  const tally = {};
  for (const h of hits) tally[h.word.toLowerCase()] = (tally[h.word.toLowerCase()] ?? 0) + 1;
  for (const [w, n] of Object.entries(tally).sort((a, b) => b[1] - a[1])) console.log(`  ${n}\t${w}`);
}
if (hits.length) {
  console.error(
    `\ncheck-us-english: ${hits.length} British spelling(s). The wp2next project is en-US ` +
      `(see docs/CONVENTIONS.md). Fix them, or add an exact phrase with a reason to ` +
      `scripts/us-english-allow.txt if it is a proper name, quoted vendor text or a third-party identifier.`,
  );
  process.exit(1);
}
console.log(`check-us-english: ok (${basename(ROOT)}, en-US)`);

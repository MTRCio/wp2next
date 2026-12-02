import "server-only";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { buildMatchers, parseGlossary, type GlossaryEntry } from "./markdown/glossary";
import { renderDoc, type Heading2, type StepKind } from "./markdown/pipeline";
import { fileToRoute, resolveHref } from "./markdown/routes";
import { REPO_URL } from "./site";
import type { Root } from "hast";

// The docs engine. Reads the repo's docs/**/*.md at BUILD time only: every docs route is static
// (generateStaticParams + dynamicParams = false), so no deployed function ever reads these files.
// The build runs in apps/web (Vercel Root Directory), so the repo root is two folders up.
// The turbopackIgnore comments keep these build-time reads out of output file tracing (otherwise
// the whole repo would be traced into the server bundle for files no deployed code opens).

const REPO_ROOT = join(/*turbopackIgnore: true*/ process.cwd(), "..", "..");
const DOCS_DIR = join(/*turbopackIgnore: true*/ REPO_ROOT, "docs");

type DocTrack = "move" | "run" | "docs";

export type DocPage = {
  /** Path inside docs/ ("start/2-install-wp2next.md"). */
  file: string;
  route: string;
  track: DocTrack;
  /** Folder route the page belongs to ("/start/", "/start/optional/", "/reference/commands/"). */
  section: string;
  isIndex: boolean;
  title: string;
  /** Title without "Step N: " (step pages) or "wp2next " (command pages). */
  shortTitle: string;
  stepNumber?: number;
  step?: StepKind;
  description: string;
  headings: Heading2[];
  hast: Root;
  links: string[];
  /** Has a tool-specific block (show the tool picker). */
  hasTools: boolean;
  /** Has an operating-system block (show the OS picker). */
  hasOs: boolean;
  /** The page on GitHub (for "Edit this page"). */
  sourceUrl: string;
};

type Engine = { pages: DocPage[]; byRoute: Map<string, DocPage>; glossary: GlossaryEntry[]; issues: string[] };

function listMarkdown(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(/*turbopackIgnore: true*/ dir, name);
    if (statSync(p).isDirectory()) return listMarkdown(p);
    return name.endsWith(".md") ? [relative(DOCS_DIR, p).split(sep).join("/")] : [];
  });
}

const trackOf = (file: string): DocTrack => (file.startsWith("start/") ? "move" : file.startsWith("guides/") || file.startsWith("reference/") ? "run" : "docs");
const sectionOf = (route: string, isIndex: boolean) => (isIndex ? route : route.replace(/[^/]+\/$/, ""));
const isStepFile = (file: string) => /^start\/\d+-[^/]+\.md$/.test(file) || /^start\/optional\/(?!README\.md)[^/]+\.md$/.test(file);

let engine: Engine | undefined;

function build(): Engine {
  const files = listMarkdown(DOCS_DIR).sort();
  const routes = new Map<string, string>();
  for (const f of files) {
    const r = fileToRoute(f);
    if (r) routes.set(f, r);
  }
  const exists = (repoPath: string) => {
    const p = join(/*turbopackIgnore: true*/ REPO_ROOT, repoPath);
    if (!existsSync(p)) return false;
    return statSync(p).isDirectory() ? "dir" : "file";
  };
  const glossarySource = readFileSync(join(/*turbopackIgnore: true*/ DOCS_DIR, "glossary.md"), "utf8");
  const { entries: glossary, issues } = parseGlossary(glossarySource);
  const matchers = buildMatchers(glossary);
  const stepRoutes = new Set(files.filter(isStepFile).map((f) => routes.get(f) as string));

  const pages: DocPage[] = [];
  for (const file of files) {
    const route = routes.get(file);
    if (!route) continue;
    const source = readFileSync(join(/*turbopackIgnore: true*/ DOCS_DIR, file), "utf8");
    const track = trackOf(file);
    const isIndex = file === "README.md" || file.endsWith("/README.md");
    const doc = renderDoc(source, {
      file: `docs/${file}`,
      resolve: (href) => resolveHref(href, { from: file, routes, repoUrl: REPO_URL, exists }),
      matchers: file === "glossary.md" ? null : matchers,
      glossaryPage: file === "glossary.md",
      stepRoutes: track === "move" ? stepRoutes : undefined,
      stripPager: track !== "docs",
      termScope: track === "run" ? "prose" : "all",
      termTables: track === "move",
      stackTables: track === "move",
    });
    issues.push(...doc.issues);
    const stepMatch = doc.title.match(/^Step (\d+):\s*(.+)$/);
    if (isStepFile(file) && !doc.step) issues.push(`docs/${file}: no <!-- step: … --> marker under the H1`);
    if (!isStepFile(file) && doc.step) issues.push(`docs/${file}: has a step marker but is not a step page`);
    if (doc.step === "required" && !stepMatch) issues.push(`docs/${file}: required step title should read "Step N: …"`);
    const tags = collectTags(doc.hast);
    pages.push({
      file,
      route,
      track,
      section: sectionOf(route, isIndex),
      isIndex,
      title: doc.title,
      shortTitle: stepMatch?.[2] ?? doc.title.replace(/^wp2next /, ""),
      stepNumber: stepMatch ? Number(stepMatch[1]) : undefined,
      step: doc.step,
      description: doc.description,
      headings: doc.headings,
      hast: doc.hast,
      links: doc.links,
      hasTools: tags.has("doc-tools"),
      hasOs: tags.has("doc-os"),
      sourceUrl: `${REPO_URL}/blob/main/docs/${file}`,
    });
  }

  retitleLinks(pages);

  // Anchors: every #hash on a doc link must exist on the target page (headings, or glossary slugs).
  const byRoute = new Map(pages.map((p) => [p.route, p]));
  const anchors = new Map(pages.map((p) => [p.route, collectIds(p.hast)]));
  for (const p of pages) {
    for (const l of p.links) {
      const [r, hash] = l.split("#");
      if (hash && !anchors.get(r)?.has(hash)) issues.push(`docs/${p.file}: link to ${r}#${hash}: no such anchor`);
    }
  }
  // The docs lint: every problem is printed once, when the engine builds (next build / next dev).
  // WP2NEXT_DOCS_STRICT=1 turns them into a build failure. An unbalanced backtick always fails:
  // it garbles the rendered page (code swallows the rest of the line), so it must never ship.
  if (issues.length) {
    const message = `Docs problems (${issues.length}):\n${issues.map((i) => `  - ${i}`).join("\n")}`;
    if (process.env.WP2NEXT_DOCS_STRICT === "1" || issues.some((i) => i.includes("unbalanced backtick"))) throw new Error(message);
    console.warn(message);
  }
  return { pages, byRoute, glossary, issues };
}

/**
 * A link whose text is the target's file name ("[guides/seo.md](guides/seo.md)", marked
 * data-md-title by the pipeline) shows the target page's title instead. An unpublished doc
 * (CONVENTIONS.md) uses its own H1.
 */
function retitleLinks(pages: DocPage[]) {
  const titles = new Map(pages.map((p) => [p.file, p.title]));
  const titleOf = (rel: string) => {
    if (!titles.has(rel)) {
      const p = join(/*turbopackIgnore: true*/ DOCS_DIR, rel);
      const h1 = existsSync(p) ? readFileSync(p, "utf8").match(/^# (.+)$/m)?.[1]?.trim() : undefined;
      titles.set(rel, h1 ?? "");
    }
    return titles.get(rel) || undefined;
  };
  for (const page of pages) {
    walkHast(page.hast, (n) => {
      const rel = n.properties?.dataMdTitle;
      if (n.tagName !== "a" || typeof rel !== "string" || !n.properties) return;
      delete n.properties.dataMdTitle;
      const title = titleOf(rel);
      if (title) n.children = [{ type: "text", value: title } as Walkable];
    });
  }
}

type Walkable = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: Walkable[] };

function walkHast(root: Root, fn: (n: Walkable) => void) {
  const walk = (n: Walkable) => {
    fn(n);
    for (const c of n.children ?? []) walk(c);
  };
  walk(root as unknown as Walkable);
}

function collectIds(root: Root) {
  const ids = new Set<string>();
  walkHast(root, (n) => {
    if (n.type === "element" && typeof n.properties?.id === "string") ids.add(n.properties.id);
  });
  return ids;
}

function collectTags(root: Root) {
  const tags = new Set<string>();
  walkHast(root, (n) => {
    if (n.tagName) tags.add(n.tagName);
  });
  return tags;
}

function get(): Engine {
  engine ??= build();
  return engine;
}

/** One page by route ("/start/2-install-wp2next/"). */
export const getDoc = (route: string) => get().byRoute.get(route);

/** Glossary entries (for the letter index on /glossary/). */
export const glossaryEntries = () => get().glossary;

/** Doc routes for sitemap.ts. */
export const docRoutes = () => get().pages.map((p) => p.route);

/** Route for one track root + slug segments. */
export const routeFor = (base: "start" | "guides" | "reference", slug: string[] = []) => `/${[base, ...slug].join("/")}/`;

/** generateStaticParams for a catch-all under /start/, /guides/ or /reference/. */
export function slugParams(base: "start" | "guides" | "reference") {
  return get()
    .pages.filter((p) => p.route.startsWith(`/${base}/`) && p.route !== `/${base}/`)
    .map((p) => ({ slug: p.route.slice(base.length + 2, -1).split("/") }));
}

// --- order and navigation -----------------------------------------------------------------------

/** Pages of one section, ordered as its README links them (others alphabetically after). */
function sectionPages(section: string): DocPage[] {
  const { pages, byRoute } = get();
  const index = byRoute.get(section);
  const order = index?.links.map((l) => l.split("#")[0]) ?? [];
  const rank = (p: DocPage) => (p.stepNumber !== undefined ? p.stepNumber : order.includes(p.route) ? 100 + order.indexOf(p.route) : 1000);
  return pages
    .filter((p) => p.section === section && !p.isIndex)
    .sort((a, b) => rank(a) - rank(b) || a.route.localeCompare(b.route));
}

type MoveSteps = { required: DocPage[]; optional: DocPage[]; other: DocPage[] };

export function moveSteps(): MoveSteps {
  const start = sectionPages("/start/");
  return { required: start.filter((p) => p.step === "required"), optional: sectionPages("/start/optional/"), other: start.filter((p) => !p.step) };
}

/** Reading order of a track, for prev/next. */
function trackSequence(track: DocTrack): DocPage[] {
  const at = (r: string) => (getDoc(r) ? [getDoc(r) as DocPage] : []);
  if (track === "move") {
    const s = moveSteps();
    return [...at("/start/"), ...s.required, ...at("/start/optional/"), ...s.optional, ...s.other];
  }
  if (track === "run") {
    // The same order as the side index: overview, quick start, commands, reference, guides.
    const nav = runNav();
    return [...at("/guides/"), ...(nav.quickStart ? [nav.quickStart] : []), ...at("/reference/commands/"), ...nav.commands, ...at("/reference/"), ...nav.reference, ...nav.guides];
  }
  return [];
}

// --- Run migrations navigation --------------------------------------------------------------------

export const QUICK_START_ROUTE = "/guides/quick-start/";

type RunNav = {
  quickStart?: DocPage;
  /** Every command page, in the commands README order. */
  commands: DocPage[];
  /** Config, environment variables, scripts. */
  reference: DocPage[];
  /** Every guide but the quick start, in the guides README order. */
  guides: DocPage[];
  /** The guides grouped as the guides README groups them (its H2 sections), quick start left out. */
  guideGroups: { label: string; pages: DocPage[] }[];
  /** A guide's short name: its link text in the guides README ("Tracking and search"), else its title. */
  guideLabel: (p: DocPage) => string;
};

const textOf = (n: Walkable): string => (n.type === "text" ? ((n as unknown as { value: string }).value ?? "") : (n.children ?? []).map(textOf).join(""));

/** The Run migrations track as one model: what the side index, the pager and the overview list. */
export function runNav(): RunNav {
  const guides = sectionPages("/guides/");
  const quickStart = guides.find((p) => p.route === QUICK_START_ROUTE);
  const rest = guides.filter((p) => p.route !== QUICK_START_ROUTE);
  const guideRoutes = new Set(rest.map((p) => p.route));

  // Walk the guides README's top level: each H2 starts a group, and the guide links under it join it.
  const groups: { label: string; pages: DocPage[] }[] = [];
  const placed = new Set<string>();
  const labels = new Map<string, string>();
  const readme = getDoc("/guides/");
  for (const node of (readme?.hast.children ?? []) as unknown as Walkable[]) {
    if (node.tagName === "h2") {
      groups.push({ label: textOf(node).trim(), pages: [] });
      continue;
    }
    const group = groups.at(-1);
    if (!group) continue;
    const walk = (n: Walkable) => {
      const href = n.tagName === "a" && typeof n.properties?.href === "string" ? n.properties.href.split("#")[0] : undefined;
      if (href && guideRoutes.has(href) && !placed.has(href)) {
        placed.add(href);
        const text = textOf(n).trim();
        if (text) labels.set(href, text);
        group.pages.push(getDoc(href) as DocPage);
      }
      for (const c of n.children ?? []) walk(c);
    };
    walk(node);
  }
  const unplaced = rest.filter((p) => !placed.has(p.route));
  if (unplaced.length) groups.push({ label: "Other guides", pages: unplaced });

  return {
    quickStart,
    commands: sectionPages("/reference/commands/"),
    reference: sectionPages("/reference/"),
    guides: rest,
    guideGroups: groups.filter((g) => g.pages.length > 0),
    guideLabel: (p) => labels.get(p.route) ?? p.shortTitle,
  };
}

export function neighbors(page: DocPage) {
  const seq = trackSequence(page.track);
  const i = seq.findIndex((p) => p.route === page.route);
  return { prev: i > 0 ? seq[i - 1] : undefined, next: i >= 0 && i < seq.length - 1 ? seq[i + 1] : undefined };
}

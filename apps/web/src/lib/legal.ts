import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Element, ElementContent, Root, RootContent } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import { renderDoc, type Heading2 } from "./markdown/pipeline";
import type { LinkResolver } from "./markdown/routes";
import { LEGAL, SITE_URL, type LegalRoute } from "./site";

// The legal pages: content/legal/*.md (approved text, never edited here), rendered at BUILD time
// through the docs pipeline with no glossary marking, so legal text carries no tooltips. Each page
// is split into what the template shows: the title, the "Effective date" line, the "In short" /
// "In plain language" summary (the lead), and the numbered sections (one "On this page" item each).

const LEGAL_DIR = join(/*turbopackIgnore: true*/ process.cwd(), "content", "legal");

export type LegalPage = {
  route: LegalRoute;
  /** Path inside apps/web ("content/legal/terms.md"), for messages. */
  file: string;
  title: string;
  /** From the summary, without its "In short:" label; at most 160 characters. */
  description: string;
  /** "December 1, 2026", from the "Effective date:" line. */
  effective: string;
  /** The summary's content (the blockquote's paragraphs). */
  summary: Root;
  /** The numbered sections, from the first H2. */
  body: Root;
  headings: Heading2[];
};

/** This site's own hosts: an address on them becomes a site path, not an external link. */
const OWN_HOSTS = new Set(["wp2next.mtrc.io", new URL(SITE_URL).host]);

/** Old paths in the legal text that point at the pages' real routes. */
const LEGAL_ALIASES: Record<string, string> = Object.fromEntries(LEGAL.map((l) => [`/legal/${l.href.replace(/\//g, "")}`, l.href]));

/** Links in legal text: absolute site paths and full addresses only (no docs-relative paths). */
function resolveLegal(raw: string): LinkResolver {
  if (!raw || raw.startsWith("#") || /^mailto:/i.test(raw)) return { href: raw };
  if (/^https?:\/\//i.test(raw)) {
    const url = new URL(raw);
    if (OWN_HOSTS.has(url.host)) return resolveLegal(`${url.pathname}${url.hash}`);
    return { href: raw };
  }
  if (raw.startsWith("/")) {
    const [path, hash] = raw.split("#");
    const target = LEGAL_ALIASES[path.replace(/\/$/, "")] ?? (path.endsWith("/") ? path : `${path}/`);
    return { href: hash ? `${target}#${hash}` : target, route: target, hash };
  }
  return { href: raw, issue: "relative link; legal pages link with a site path (/terms/) or a full address" };
}

const isElement = (n: RootContent, tag: string): n is Element => n.type === "element" && n.tagName === tag;

function describe(summary: Root) {
  const text = hastToString(summary)
    .replace(/^\s*In (?:short|plain language):\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= 160) return text;
  const cut = text.slice(0, 157);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.]$/, "")}…`;
}

/**
 * A paragraph written as separate lines (the contact block: "MTRC LLC" over "legal@mtrc.io") keeps
 * its lines: Markdown would join them with a space. The approved prose is one line per paragraph,
 * so only such blocks have line ends inside a paragraph.
 */
function keepLines(root: Root) {
  const walk = (n: Root | Element) => {
    for (const c of n.children) {
      if (c.type !== "element") continue;
      if (c.tagName === "p") {
        c.children = c.children.flatMap((t) => {
          if (t.type !== "text" || !t.value.includes("\n")) return [t];
          return t.value.split("\n").flatMap((line, i): ElementContent[] => (i === 0 ? [{ type: "text", value: line }] : [{ type: "element", tagName: "br", properties: {}, children: [] }, { type: "text", value: line }]));
        });
      } else walk(c);
    }
  };
  walk(root);
}

function build(): { pages: Map<LegalRoute, LegalPage>; issues: string[] } {
  const pages = new Map<LegalRoute, LegalPage>();
  const issues: string[] = [];
  for (const { href, file } of LEGAL) {
    const path = `content/legal/${file}`;
    const doc = renderDoc(readFileSync(join(/*turbopackIgnore: true*/ LEGAL_DIR, file), "utf8"), {
      file: path,
      resolve: resolveLegal,
      matchers: null,
      stackTables: true,
      fullAddresses: true,
    });
    issues.push(...doc.issues);
    const kids = doc.hast.children;
    const firstH2 = kids.findIndex((n) => isElement(n, "h2"));
    const opening = firstH2 < 0 ? kids : kids.slice(0, firstH2);
    let effective = "";
    let summary: Root = { type: "root", children: [] };
    for (const n of opening) {
      if (isElement(n, "p") && !effective) {
        const m = hastToString(n).match(/^\s*Effective date:\s*(.+?)\s*$/);
        if (m) effective = m[1];
      } else if (isElement(n, "blockquote") && !summary.children.length) {
        summary = { type: "root", children: n.children.filter((c): c is Element => c.type === "element") };
      }
    }
    if (!effective) issues.push(`${path}: no "Effective date: …" line under the title`);
    if (!summary.children.length) issues.push(`${path}: no summary blockquote ("> **In short:** …") under the title`);
    keepLines(doc.hast);
    pages.set(href, {
      route: href,
      file: path,
      title: doc.title,
      description: describe(summary),
      effective,
      summary,
      body: { type: "root", children: firstH2 < 0 ? [] : kids.slice(firstH2) },
      headings: doc.headings,
    });
  }
  // Same lint as the docs: printed once when the pages build; WP2NEXT_DOCS_STRICT=1, or an
  // unbalanced backtick, fails the build.
  if (issues.length) {
    const message = `Legal page problems (${issues.length}):\n${issues.map((i) => `  - ${i}`).join("\n")}`;
    if (process.env.WP2NEXT_DOCS_STRICT === "1" || issues.some((i) => i.includes("unbalanced backtick"))) throw new Error(message);
    console.warn(message);
  }
  return { pages, issues };
}

let engine: ReturnType<typeof build> | undefined;
const get = () => (engine ??= build());

/** One legal page by route ("/terms/"). */
export const getLegal = (route: LegalRoute) => get().pages.get(route) as LegalPage;

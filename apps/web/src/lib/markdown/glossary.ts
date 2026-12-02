// Parse docs/glossary.md (format: docs/CONVENTIONS.md → 3. Glossary) into tooltip entries.

import GithubSlugger from "github-slugger";

export type GlossaryEntry = {
  /** The heading, as written ("Plugin (agent)"). */
  term: string;
  /** Heading anchor on /glossary/ (GitHub rules). */
  slug: string;
  /** The first paragraph, as plain text: the tooltip. */
  tip: string;
  aliases: string[];
  /** Case: exact — match only with the same capitalization. */
  exact: boolean;
  /** Kind: product — a product or service named everywhere; dense pages don't mark it. */
  product: boolean;
  /**
   * Kind: owner — an everyday word explained for site owners ("host"); only the Move my site pages
   * mark it, because elsewhere the same word often means something technical ("host name").
   */
  owner: boolean;
  /** Words matched in other pages: the heading (unless it has a disambiguator) and the aliases. */
  names: string[];
};

export type GlossaryParse = { entries: GlossaryEntry[]; issues: string[] };

const TIP_MAX = 160;

/** Markdown inline syntax → the text a reader sees. */
function plain(md: string) {
  return md
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, "$1$2")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1$2")
    // The UNVERIFIED marker reads as plain words in a tooltip (pipeline.ts shows it as a note).
    .replace(/\(UNVERIFIED\)/g, "(not yet confirmed)")
    .replace(/\bUNVERIFIED\b/g, "not yet confirmed")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseGlossary(source: string): GlossaryParse {
  const issues: string[] = [];
  const entries: GlossaryEntry[] = [];
  const slugger = new GithubSlugger();
  const blocks = source.split(/^## /m).slice(1);
  let previousKey = "";

  for (const block of blocks) {
    const [headingLine, ...rest] = block.split("\n");
    const term = headingLine.trim();
    const body = rest.join("\n").trim();
    const paragraphs = body.split(/\n\s*\n/);
    const first = paragraphs[0] ?? "";
    const tip = plain(first);
    if (!tip) issues.push(`glossary: "${term}" has no first paragraph (tooltip)`);
    if (tip.length > TIP_MAX) issues.push(`glossary: "${term}" tooltip is ${tip.length} characters (max ${TIP_MAX})`);
    if (/\]\(/.test(first)) issues.push(`glossary: "${term}" tooltip contains a link (the first paragraph must have none)`);

    const line = (label: string) => body.match(new RegExp(`^${label}:\\s*(.+)$`, "m"))?.[1]?.trim();
    const aliases = (line("Aliases") ?? "")
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    const exact = /^exact$/i.test(line("Case") ?? "");
    const kind = line("Kind");
    if (kind && !/^(product|owner)$/i.test(kind)) issues.push(`glossary: "${term}" has an unknown Kind: "${kind}" (only "product" or "owner")`);
    const product = /^product$/i.test(kind ?? "");
    const owner = /^owner$/i.test(kind ?? "");
    const disambiguated = /\([^)]*\)\s*$/.test(term);
    if (disambiguated && !aliases.length) issues.push(`glossary: "${term}" has a disambiguator but no aliases, so it never matches`);

    const key = term.replace(/^[^\p{L}\p{N}]+/u, "").toLowerCase();
    if (previousKey && key.localeCompare(previousKey) < 0) issues.push(`glossary: "${term}" is out of alphabetical order`);
    previousKey = key;

    entries.push({ term, slug: slugger.slug(term), tip, aliases, exact, product, owner, names: disambiguated ? aliases : [term, ...aliases] });
  }

  // The same name on two entries makes the match ambiguous.
  const seen = new Map<string, string>();
  for (const e of entries) {
    for (const n of e.names) {
      const k = n.toLowerCase();
      const other = seen.get(k);
      if (other && other !== e.term) issues.push(`glossary: "${n}" is a name of both "${other}" and "${e.term}"`);
      seen.set(k, e.term);
    }
  }
  return { entries, issues };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type NameMatcher = { entry: GlossaryEntry; name: string; re: RegExp };

/**
 * One matcher per name: whole words (no letter, digit or underscore on either side), with an
 * optional plural "s". Longest names first, so "Search Console" wins over "Search".
 */
export function buildMatchers(entries: GlossaryEntry[]): NameMatcher[] {
  return entries
    .flatMap((entry) =>
      entry.names.map((name) => {
        const plural = /\p{L}$/u.test(name) ? "(?:e?s)?" : "";
        const flags = entry.exact ? "u" : "iu";
        return { entry, name, re: new RegExp(`(?<![\\p{L}\\p{N}_])${escape(name)}${plural}(?![\\p{L}\\p{N}_])`, flags) };
      }),
    )
    .sort((a, b) => b.name.length - a.name.length);
}

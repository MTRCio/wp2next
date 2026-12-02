// Markdown → hast for one doc page. The docs conventions (docs/CONVENTIONS.md) become custom
// elements that src/components/docs/DocBody.tsx maps to components:
//
//   <!-- tools --> … <!-- /tools -->   → doc-tools > doc-tool-panel[data-tool]
//   <!-- os --> … <!-- /os -->         → doc-os > doc-os-panel[data-os] (may nest in a tool panel)
//   <!-- step: required|optional -->   → page data (badge, sheet copy, progress)
//   > [!NOTE|TIP|WARNING]              → doc-callout[data-kind]
//   **Time:** … · **Cost:** …          → doc-facts > doc-fact[data-label]
//   first use of a glossary term       → doc-term[data-slug][data-tip] (one per paragraph, list item
//                                         or table cell; never in headings, links or code; in tables
//                                         only the first column, and only with termTables)
//   <details><summary>…</summary> … </details> → doc-details[data-summary] (a closed expander)
//   UNVERIFIED / (UNVERIFIED)          → doc-unverified ("Not yet confirmed")
//   fenced code                        → doc-code[data-lang][data-value]
//   relative .md links                 → site routes (or the file on GitHub); a link whose text is
//                                         the .md path itself gets data-md-title (lib/docs.ts swaps
//                                         in the target page's title)
//   tables, with stackTables           → data-stack + per-cell data-label (stacked on phones)
//   <!-- table: rows --> before a table → data-layout rows: column 2 merges under column 1 as
//                                         doc-cell-title + doc-cell-body; the column-2 head stays
//                                         for screen readers (doc-sr)
//   link text that is a bare address   → the root domain only ("claude.com"), host + path as
//                                         data-where (hidden words); the href is unchanged. An
//                                         address the resolver maps to a site path (this site's
//                                         own, on the legal pages) keeps its host as the text
//
// Lint (reported as issues): a stray backtick left in the text (unbalanced inline code).
//
// The source files stay plain GitHub-readable Markdown; nothing here writes to them.

import type { Element, ElementContent, Root as HastRoot } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import type { Blockquote, Code, Heading, Html, Link, Paragraph, Parent, PhrasingContent, Root, RootContent, Strong, Table, TableRow, Text } from "mdast";
import { toString } from "mdast-util-to-string";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { OS_BLOCK_LABELS } from "../os";
import { TOOL_BLOCK_LABELS } from "../tools";
import type { NameMatcher } from "./glossary";
import { addressText } from "./linkText";
import type { LinkResolver } from "./routes";

export type StepKind = "required" | "optional";
export type Heading2 = { id: string; text: string };

export type DocOptions = {
  /** Path inside docs/, for messages. */
  file: string;
  resolve: (href: string) => LinkResolver;
  /** Glossary matchers; null on the glossary page itself (no self-tooltips). */
  matchers: NameMatcher[] | null;
  /** Turn Related:/Aliases:/Case: lines into entry metadata (glossary page). */
  glossaryPage?: boolean;
  /** Routes of the "Move my site" step pages: a table listing them becomes a step table with Done marks. */
  stepRoutes?: ReadonlySet<string>;
  /**
   * "prose": don't mark product names (they are everywhere on the denser guides and reference
   * pages) or owner words (Kind: owner). Default "all". Headings are never marked.
   */
  termScope?: "all" | "prose";
  /**
   * Mark glossary terms in the first column of tables too (the Move my site pages, where a row's
   * first cell names the thing: "Hosting"). Other columns, and other tracks' tables, stay
   * unmarked.
   */
  termTables?: boolean;
  /** Drop a closing "**Next:** …" / "**Back to:** …" line (the page template draws its own pager). */
  stripPager?: boolean;
  /**
   * Tables stack into label / value blocks on phones (the Move my site pages): each cell carries its
   * column head, and a "What you do…" column moves up to follow the row's first cell.
   */
  stackTables?: boolean;
  /**
   * Show every address in full, exactly as written (the legal pages: the visible text of a legal
   * page is the approved wording, so "https://github.com/…/LICENSE" is never cut to "github.com").
   */
  fullAddresses?: boolean;
};

export type RenderedDoc = {
  title: string;
  description: string;
  step?: StepKind;
  hast: HastRoot;
  headings: Heading2[];
  /** Routes this page links to, in order (for ordering a section by its README). */
  links: string[];
  issues: string[];
};

const CALLOUT = /^\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\][ \t]*\n?/;
const STEP = /^<!--\s*step:\s*([\w-]+)\s*-->$/;
const TABLE_LAYOUT = /^<!--\s*table:\s*([\w-]+)\s*-->$/;
const SKIP_TERMS = new Set(["heading", "link", "linkReference", "inlineCode", "code", "html", "definition", "toolTabs", "osTabs", "image", "imageReference", "unverified"]);
/** The marker for a fact no vendor page confirmed (docs/CONVENTIONS.md → 4. Volatile facts). */
const UNVERIFIED = /\(UNVERIFIED\)|(?<![\p{L}\p{N}_])UNVERIFIED(?![\p{L}\p{N}_])/gu;
/** Link text that is only a docs path ("guides/seo.md", "README.md#costs"). */
const MD_PATH_TEXT = /^[\w./-]+\.md(?:#[\w-]*)?$/;
/** A column for what the owner does: it leads each stacked row on phones. */
const LEAD_COLUMN = /^what you do\b/i;

// Custom mdast nodes carry their hast name in data.hName (mdast-util-to-hast applies it).
type Custom = { type: string; data: { hName: string; hProperties?: Record<string, string> }; children: unknown[] };
const node = (type: string, hName: string, hProperties: Record<string, string>, children: unknown[]): RootContent =>
  ({ type, data: { hName, hProperties }, children }) satisfies Custom as unknown as RootContent;

const isParent = (n: unknown): n is Parent => typeof n === "object" && n !== null && Array.isArray((n as Parent).children);
const strongText = (n: RootContent | PhrasingContent | undefined) => (n?.type === "strong" ? toString(n as Strong).trim() : undefined);

/** Every parent in the tree, depth first (so transforms can splice children). */
function eachParent(tree: Parent, fn: (p: Parent) => void) {
  fn(tree);
  for (const c of tree.children) if (isParent(c)) eachParent(c, fn);
}

// --- transforms ---------------------------------------------------------------------------------

function takeTitle(tree: Root, issues: string[]) {
  const h1s = tree.children.filter((n): n is Heading => n.type === "heading" && n.depth === 1);
  if (!h1s.length) {
    issues.push("no H1 title");
    return "";
  }
  if (h1s.length > 1) issues.push(`${h1s.length} H1 headings (only the first is the title)`);
  tree.children.splice(tree.children.indexOf(h1s[0]), 1);
  return toString(h1s[0]).trim();
}

function takeStep(tree: Root, issues: string[]): StepKind | undefined {
  let step: StepKind | undefined;
  eachParent(tree, (p) => {
    p.children = p.children.filter((c) => {
      if (c.type !== "html") return true;
      const m = (c as Html).value.trim().match(STEP);
      if (!m) return true;
      if (m[1] === "required" || m[1] === "optional") step = m[1];
      else issues.push(`unknown step marker "${m[1]}" (use required or optional)`);
      return false;
    }) as typeof p.children;
  });
  return step;
}

type BlockSpec = {
  /** Marker word: <!-- tools --> … <!-- /tools -->. */
  marker: string;
  /** Bold label → id, in the fixed order. */
  labels: Record<string, string>;
  /** Fixed order for messages. */
  orderText: string;
  /** mdast type / hast names of the block and its panels, and the panel's id attribute. */
  type: string;
  hName: string;
  panelType: string;
  panelHName: string;
  listAttr: string;
  panelAttr: string;
};

const TOOLS_BLOCK: BlockSpec = {
  marker: "tools",
  labels: TOOL_BLOCK_LABELS,
  orderText: "Claude desktop, Claude Code (terminal), Codex, Cursor, Other agents",
  type: "toolTabs",
  hName: "doc-tools",
  panelType: "toolPanel",
  panelHName: "doc-tool-panel",
  listAttr: "dataTools",
  panelAttr: "dataTool",
};

const OS_BLOCK: BlockSpec = {
  marker: "os",
  labels: OS_BLOCK_LABELS,
  orderText: "macOS, Windows, Linux",
  type: "osTabs",
  hName: "doc-os",
  panelType: "osPanel",
  panelHName: "doc-os-panel",
  listAttr: "dataOses",
  panelAttr: "dataOs",
};

const isMarker = (n: RootContent, value: string) => n.type === "html" && n.value.trim() === value;

/**
 * <!-- tools --> / <!-- os --> blocks → tabs bound to the site-wide choice. A block may sit inside
 * another kind's panel (an os block in one tool's steps, or a tools block in one system's); a
 * block of the same kind may not nest in itself.
 */
function choiceBlocks(tree: Root, spec: BlockSpec, issues: string[]) {
  const open = `<!-- ${spec.marker} -->`;
  const close = `<!-- /${spec.marker} -->`;
  const order = [...new Set(Object.values(spec.labels))];
  eachParent(tree, (p) => {
    const kids = p.children as RootContent[];
    for (let i = 0; i < kids.length; i++) {
      if (!isMarker(kids[i], open)) continue;
      const end = kids.findIndex((n, j) => j > i && isMarker(n, close));
      if (end < 0) {
        issues.push(`${open} without a closing ${close}`);
        continue;
      }
      const inner = kids.slice(i + 1, end);
      if (inner.some((n) => isMarker(n, open))) issues.push(`${open} block opened inside another ${open} block (they don't nest in themselves)`);
      const panels: { id: string; label: string; children: RootContent[] }[] = [];
      for (const n of inner) {
        let content: RootContent | null = n;
        if (n.type === "paragraph") {
          const label = strongText(n.children[0]);
          if (label && spec.labels[label] && (n.children.length === 1 || (n.children[1].type === "text" && n.children[1].value.startsWith("\n")))) {
            const id = spec.labels[label];
            if (panels.some((x) => x.id === id)) issues.push(`${spec.marker} block lists "${label}" twice`);
            panels.push({ id, label, children: [] });
            const rest = n.children.slice(1);
            if (rest[0]?.type === "text") rest[0] = { ...rest[0], value: rest[0].value.replace(/^\n/, "") };
            content = rest.length ? ({ type: "paragraph", children: rest } as Paragraph) : null;
          } else if (label && !panels.length) {
            issues.push(`${spec.marker} block label "${label}" is not one of ${Object.keys(spec.labels).join(", ")}`);
          }
        }
        if (!content) continue;
        if (!panels.length) {
          issues.push(`${spec.marker} block has content before its first label`);
          continue;
        }
        panels[panels.length - 1].children.push(content);
      }
      const ids = panels.map((x) => x.id);
      if (ids.join() !== [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join()) issues.push(`${spec.marker} block order is ${panels.map((x) => x.label).join(", ")} (fixed order: ${spec.orderText})`);
      for (const x of panels) if (!x.children.length) issues.push(`${spec.marker} block: "${x.label}" has no content`);
      const tabs = node(
        spec.type,
        spec.hName,
        { [spec.listAttr]: panels.map((x) => `${x.id}:${x.label}`).join("|") },
        panels.map((x) => node(spec.panelType, spec.panelHName, { [spec.panelAttr]: x.id, dataLabel: x.label }, x.children)),
      );
      kids.splice(i, end - i + 1, tabs);
    }
  });
  // A stray closing marker.
  visit(tree, "html", (n: Html) => {
    if (n.value.trim() === close) issues.push(`${close} without an opening ${open}`);
  });
}

const DETAILS_OPEN = /^<details>\s*(?:<summary>([\s\S]*?)<\/summary>)?$/i;
const SUMMARY = /^<summary>([\s\S]*?)<\/summary>$/i;
const DETAILS_CLOSE = /^<\/details>$/i;
const plainSummary = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

/**
 * <details><summary>Plain words</summary> … </details> → a closed expander. The tags sit on their
 * own lines with a blank line before the content, so GitHub renders the Markdown inside too.
 * Expanders don't nest; tools and os blocks may sit inside one.
 */
function details(tree: Root, issues: string[]) {
  eachParent(tree, (p) => {
    const kids = p.children as RootContent[];
    for (let i = 0; i < kids.length; i++) {
      const open = kids[i];
      if (open.type !== "html") continue;
      const m = open.value.trim().match(DETAILS_OPEN);
      if (!m) {
        if (DETAILS_CLOSE.test(open.value.trim())) issues.push("</details> without an opening <details>");
        continue;
      }
      let summary = m[1] !== undefined ? plainSummary(m[1]) : "";
      let from = i + 1;
      const next = kids[from];
      if (m[1] === undefined && next?.type === "html") {
        const s = next.value.trim().match(SUMMARY);
        if (s) {
          summary = plainSummary(s[1]);
          from++;
        }
      }
      const end = kids.findIndex((n, j) => j >= from && n.type === "html" && DETAILS_CLOSE.test(n.value.trim()));
      if (end < 0) {
        issues.push("<details> without a closing </details>");
        continue;
      }
      if (!summary) issues.push("<details> without a <summary> (give it plain words that say what is inside)");
      const inner = kids.slice(from, end);
      if (inner.some((n) => n.type === "html" && DETAILS_OPEN.test(n.value.trim()))) issues.push("<details> opened inside another <details> (they don't nest)");
      kids.splice(i, end - i + 1, node("details", "doc-details", { dataSummary: summary || "More" }, inner));
    }
  });
}

function callouts(tree: Root, issues: string[]) {
  visit(tree, "blockquote", (q: Blockquote) => {
    const first = q.children[0];
    if (first?.type !== "paragraph" || first.children[0]?.type !== "text") return;
    const text = first.children[0];
    const m = text.value.match(CALLOUT);
    if (!m) return;
    const kind = m[1].toLowerCase();
    if (!["note", "tip", "warning"].includes(kind)) issues.push(`callout [!${m[1]}] is not allowed (use NOTE, TIP or WARNING)`);
    text.value = text.value.slice(m[0].length);
    if (!text.value) first.children.shift();
    if ((first.children[0] as PhrasingContent | undefined)?.type === "break") first.children.shift();
    if (!first.children.length) q.children.shift();
    q.data = { hName: "doc-callout", hProperties: { dataKind: kind } };
  });
}

function code(tree: Root) {
  visit(tree, "code", (c: Code) => {
    c.data = { hName: "doc-code", hProperties: { dataLang: c.lang ?? "", dataValue: c.value } };
  });
}

function links(tree: Root, resolve: DocOptions["resolve"], issues: string[], fullAddresses = false) {
  const routes: string[] = [];
  const routeOf = new WeakMap<Link, string>();
  visit(tree, (n) => {
    if (n.type !== "link" && n.type !== "definition") return;
    const raw = n.url;
    const r = resolve(raw);
    if (r.issue) issues.push(`link "${raw}": ${r.issue}`);
    n.url = r.href;
    // "https://wp2next.mtrc.io" in the text, turned into a site path by the resolver: the link stays
    // on this site and shows the address without its scheme (never shortened to the root domain).
    if (n.type === "link" && !fullAddresses && /^https?:\/\//i.test(raw) && r.href.startsWith("/") && n.children.length === 1 && n.children[0].type === "text" && n.children[0].value.trim() === raw) {
      n.children = [{ type: "text", value: raw.replace(/^https?:\/\//i, "").replace(/\/$/, "") }];
    }
    if (r.route) {
      routes.push(r.hash ? `${r.route}#${r.hash}` : r.route);
      if (n.type === "link") routeOf.set(n, r.route);
    }
    // "[guides/seo.md](guides/seo.md)": readers see the page's title, not its file name.
    if (n.type === "link" && r.doc && MD_PATH_TEXT.test(toString(n).trim())) {
      n.data = { ...n.data, hProperties: { ...(n.data?.hProperties ?? {}), dataMdTitle: r.doc } };
    }
    // "[claude.com/pricing](https://claude.com/pricing)": readers see "claude.com"; the path stays
    // as hidden words (DocBody) and in the href.
    if (n.type === "link" && !fullAddresses && /^https?:\/\//i.test(n.url) && n.children.length === 1 && (n.children[0].type === "text" || n.children[0].type === "inlineCode")) {
      const short = addressText(n.children[0].value);
      if (short) {
        n.children = [{ type: "text", value: short.text }];
        if (short.where) n.data = { ...n.data, hProperties: { ...(n.data?.hProperties ?? {}), dataWhere: short.where } };
      }
    }
  });
  return { routes, routeOf };
}

/** **Time:** … · **Cost:** … · **You need:** … → labeled fields. */
function facts(tree: Root) {
  const i = tree.children.findIndex((n) => n.type === "paragraph" && strongText(n.children[0]) === "Time:");
  if (i < 0) return;
  const p = tree.children[i] as Paragraph;
  const fields: { label: string; children: PhrasingContent[] }[] = [];
  for (const c of p.children) {
    const label = strongText(c);
    if (label?.endsWith(":")) {
      fields.push({ label: label.slice(0, -1), children: [] });
      continue;
    }
    const field = fields[fields.length - 1];
    if (!field) continue;
    if (c.type === "text") {
      // Separators between fields: " · ". Only a field's leading space goes; the space after a
      // link inside a value ("[step 5](…) done") stays.
      let value = c.value.replace(/\s*·\s*$/, "");
      if (!field.children.length) value = value.replace(/^\s+/, "");
      if (value) field.children.push({ ...c, value });
    } else field.children.push(c);
  }
  // A Time value longer than a few words gets its own row, so it can't squeeze Cost and You need.
  const time = fields.find((f) => f.label === "Time");
  const long = time ? toString({ type: "paragraph", children: time.children } as Paragraph).length > 40 : false;
  tree.children.splice(i, 1, node("facts", "doc-facts", long ? { dataLong: "" } : {}, fields.map((f) => node("fact", "doc-fact", { dataLabel: f.label }, f.children))));
}

/**
 * "UNVERIFIED" in the prose → a small "Not yet confirmed" note. The Markdown keeps the marker (it is
 * what contributors search for); readers see plain words instead of an internal tag.
 */
function unverified(tree: Root) {
  eachParent(tree, (p) => {
    const kids = p.children as RootContent[];
    for (let i = 0; i < kids.length; i++) {
      const c = kids[i];
      // **UNVERIFIED** or **UNVERIFIED (check in the UI)**: the note carries the weight, so drop the bold.
      if (c.type === "strong" && /UNVERIFIED/.test(toString(c))) {
        kids.splice(i, 1, ...(c.children as RootContent[]));
        i--;
        continue;
      }
      if (c.type !== "text" || !c.value.includes("UNVERIFIED")) continue;
      const parts: RootContent[] = [];
      let at = 0;
      for (const m of c.value.matchAll(UNVERIFIED)) {
        if (m.index > at) parts.push({ type: "text", value: c.value.slice(at, m.index) });
        // "(UNVERIFIED)": the label's box stands in for the brackets (kept for screen readers).
        parts.push(node("unverified", "doc-unverified", m[0].startsWith("(") ? { dataParen: "" } : {}, [{ type: "text", value: "Not yet confirmed" }]));
        at = m.index + m[0].length;
      }
      if (at < c.value.length) parts.push({ type: "text", value: c.value.slice(at) });
      kids.splice(i, 1, ...parts);
      i += parts.length - 1;
    }
  });
}

/** A backtick left in the text means a code span never closed (or closed in the wrong place). */
function strayBackticks(tree: Root, issues: string[]) {
  visit(tree, "text", (t: Text) => {
    const at = t.value.indexOf("`");
    if (at < 0) return;
    const line = t.position ? t.position.start.line + (t.value.slice(0, at).match(/\n/g)?.length ?? 0) : "?";
    issues.push(`line ${line}: unbalanced backtick (for a literal backtick use a double-backtick span: \`\` Ctrl+\` \`\`)`);
  });
}

/** Glossary page: Related: / Aliases: lines become the entry's metadata; Case: and Kind: are for the site only. */
function glossaryMeta(tree: Root) {
  visit(tree, "paragraph", (p: Paragraph, index, parent) => {
    const first = p.children[0];
    if (first?.type !== "text" || !/^(Related|Aliases|Case|Kind):/.test(first.value) || !parent || index === undefined) return;
    const lines: PhrasingContent[][] = [[]];
    for (const c of p.children) {
      if (c.type !== "text") {
        lines[lines.length - 1].push(c);
        continue;
      }
      c.value.split("\n").forEach((part, k) => {
        if (k > 0) lines.push([]);
        if (part) lines[lines.length - 1].push({ type: "text", value: part });
      });
    }
    const rows = lines
      .map((line) => {
        const head = line[0];
        const m = head?.type === "text" ? head.value.match(/^(Related|Aliases|Case|Kind):\s*/) : null;
        if (!m || head?.type !== "text") return null;
        const rest = [{ ...head, value: head.value.slice(m[0].length) }, ...line.slice(1)].filter((x) => x.type !== "text" || x.value);
        return { label: m[1], children: rest };
      })
      .filter((r): r is { label: string; children: PhrasingContent[] } => !!r && r.label !== "Case" && r.label !== "Kind");
    parent.children.splice(index, 1, node("glossMeta", "doc-gloss-meta", {}, rows.map((r) => node("glossLine", "doc-gloss-line", { dataLabel: r.label }, r.children))));
  });
}

/** A table whose rows each link to a step page in their first cell → a step table with Done marks. */
function stepTable(tree: Root, steps: ReadonlySet<string>, routeOf: WeakMap<Link, string>) {
  visit(tree, "table", (t: Table) => {
    const body = t.children.slice(1);
    const rowRoute = (r: TableRow) => {
      let found: string | undefined;
      visit(r.children[0] ?? { type: "tableCell", children: [] }, "link", (l: Link) => {
        found ??= routeOf.get(l);
      });
      return found && steps.has(found) ? found : undefined;
    };
    const routes = body.map(rowRoute);
    if (!body.length || routes.some((r) => !r)) return;
    t.data = { ...t.data, hProperties: { ...t.data?.hProperties, dataKind: "steps" } };
    t.children[0].data = { hProperties: { dataStepHead: "" } };
    body.forEach((r, k) => {
      r.data = { hProperties: { dataStep: routes[k] as string } };
    });
  });
}

/**
 * <!-- table: rows --> right before a table → data-layout rows (see rowTables). The marker is an
 * HTML comment, so GitHub shows the plain table.
 */
function tableLayouts(tree: Root, issues: string[]) {
  eachParent(tree, (p) => {
    const kids = p.children as RootContent[];
    for (let i = 0; i < kids.length; i++) {
      const c = kids[i];
      if (c.type !== "html") continue;
      const m = c.value.trim().match(TABLE_LAYOUT);
      if (!m) continue;
      kids.splice(i, 1);
      const t = kids[i];
      if (m[1] !== "rows") issues.push(`unknown table marker "${m[1]}" (use rows)`);
      else if (t?.type !== "table") issues.push("<!-- table: rows --> is not right before a table");
      else if ((t.children[0]?.children.length ?? 0) < 2) issues.push("<!-- table: rows --> needs a table of two or more columns");
      else t.data = { ...t.data, hProperties: { ...t.data?.hProperties, dataLayout: "rows" } };
      i--;
    }
  });
}

function stripPager(tree: Root) {
  const tail = tree.children.slice(-2);
  for (const n of tail) {
    if (n.type === "paragraph" && ["Next:", "Back to:", "Previous:"].includes(strongText(n.children[0]) ?? "")) tree.children.splice(tree.children.indexOf(n), 1);
  }
}

/**
 * Mark the first use of each glossary entry on the page (whole words; not in headings, links or
 * code), and at most one term per paragraph, list item or table cell, so a sentence never carries
 * a row of underlines. A term passed over here is marked at its next use. Tables are skipped,
 * except their first column (below the header row) when `tables` is set.
 */
function terms(tree: Root, matchers: NameMatcher[], tables = false) {
  const used = new Set<string>();
  type Unit = { marked: boolean };
  const walk = (p: Parent, unit: Unit) => {
    for (let i = 0; i < p.children.length; i++) {
      const c = p.children[i] as RootContent;
      if (SKIP_TERMS.has(c.type)) continue;
      if (c.type === "table") {
        if (tables) for (const row of c.children.slice(1)) if (row.children[0]) walk(row.children[0], { marked: false });
        continue;
      }
      if (c.type === "text") {
        if (unit.marked) continue;
        const parts = splitText(c, matchers, used);
        if (parts) {
          unit.marked = true;
          p.children.splice(i, 1, ...(parts as typeof p.children));
          i += parts.length - 1;
        }
        continue;
      }
      if (!isParent(c)) continue;
      // A list item is one unit with its own paragraphs; any other paragraph starts a new one.
      const own = c.type === "listItem" || (c.type === "paragraph" && p.type !== "listItem") || (c.type as string) === "fact";
      walk(c, own ? { marked: false } : unit);
    }
  };
  walk(tree, { marked: false });
}

const globalRe = new WeakMap<NameMatcher, RegExp>();
const allMatches = (x: NameMatcher, text: string) => {
  let re = globalRe.get(x);
  if (!re) globalRe.set(x, (re = new RegExp(x.re.source, `${x.re.flags}g`)));
  return text.matchAll(re);
};

/**
 * The first not-yet-used term in one text node, split out; null when there is none. Every name,
 * used or not, claims its words, longest first: once "DNS host" has been marked, a later "DNS host"
 * is left alone rather than marked as "host".
 */
function splitText(t: Text, matchers: NameMatcher[], used: Set<string>): RootContent[] | null {
  const found: { m: RegExpExecArray; x: NameMatcher }[] = [];
  for (const x of matchers) for (const m of allMatches(x, t.value)) found.push({ m, x });
  found.sort((a, b) => a.m.index - b.m.index || b.m[0].length - a.m[0].length);
  let best: { m: RegExpExecArray; x: NameMatcher } | undefined;
  let claimed = 0;
  for (const f of found) {
    if (f.m.index < claimed) continue;
    claimed = f.m.index + f.m[0].length;
    if (!used.has(f.x.entry.slug)) {
      best = f;
      break;
    }
  }
  if (!best) return null;
  const { m, x } = best;
  used.add(x.entry.slug);
  const out: RootContent[] = [];
  if (m.index) out.push({ type: "text", value: t.value.slice(0, m.index) });
  let rest = t.value.slice(m.index + m[0].length);
  // Punctuation right after the term travels with it, so a line never starts with "." or ",".
  const tail = rest.match(/^[.,;:!?)\]]+/)?.[0] ?? "";
  rest = rest.slice(tail.length);
  out.push(node("glossaryTerm", "doc-term", { dataSlug: x.entry.slug, dataTip: x.entry.tip, dataTerm: x.entry.term, dataTail: tail }, [{ type: "text", value: m[0] }]));
  if (rest) out.push({ type: "text", value: rest });
  return out;
}

// --- hast ---------------------------------------------------------------------------------------

/**
 * GFM alignment → data-align (no inline styles); a table with an empty header row → row headers;
 * <pre><doc-code> → <doc-code> (the code component draws its own frame).
 */
function postprocess(tree: HastRoot) {
  const walk = (el: HastRoot | Element) => {
    el.children = el.children.map((c) => {
      if (c.type !== "element" || c.tagName !== "pre") return c;
      const inner = c.children.filter((x): x is Element => x.type === "element");
      return inner.length === 1 && inner[0].tagName === "doc-code" ? inner[0] : c;
    }) as typeof el.children;
    for (const c of el.children) {
      if (c.type !== "element") continue;
      if (c.tagName === "th" || c.tagName === "td") {
        if (c.properties.align) {
          c.properties.dataAlign = String(c.properties.align);
          delete c.properties.align;
        }
      }
      if (c.tagName === "table") keyed(c);
      if (c.tagName === "li") labelTaskBox(c);
      walk(c);
    }
  };
  walk(tree);
}

/** A GFM task-list item's checkbox (read-only) is named by its item's text, so it has a label. */
function labelTaskBox(li: Element) {
  const walkTo = (n: Element): Element | undefined => {
    for (const c of n.children) {
      if (c.type !== "element") continue;
      if (c.tagName === "input" && c.properties.type === "checkbox") return c;
      if (c.tagName === "ul" || c.tagName === "ol") continue;
      const found = walkTo(c);
      if (found) return found;
    }
    return undefined;
  };
  const box = walkTo(li);
  if (!box || box.properties.ariaLabel) return;
  const own: Element = { ...li, children: li.children.filter((c) => !(c.type === "element" && (c.tagName === "ul" || c.tagName === "ol"))) };
  const text = hastToString(own).replace(/\s+/g, " ").trim();
  if (text) box.properties.ariaLabel = text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

function keyed(table: Element) {
  const thead = table.children.find((c): c is Element => c.type === "element" && c.tagName === "thead");
  if (!thead || hastToString(thead).trim()) return;
  table.children = table.children.filter((c) => c !== thead);
  table.properties.dataKind = table.properties.dataKind ?? "keyed";
  const tbody = table.children.find((c): c is Element => c.type === "element" && c.tagName === "tbody");
  for (const tr of tbody?.children ?? []) {
    if (tr.type !== "element") continue;
    const first = tr.children.find((c): c is Element => c.type === "element");
    if (first) {
      first.tagName = "th";
      first.properties.scope = "row";
    }
  }
}

/**
 * Each table scrolls inside a labeled region, so each needs a distinct name: its column heads
 * (or, for a keyed table, its row heads), numbered when two tables share the same heads.
 */
function tableLabels(tree: HastRoot) {
  const seen = new Map<string, number>();
  const heads = (el: Element): string[] => {
    const out: string[] = [];
    const go = (n: Element) => {
      for (const c of n.children) {
        if (c.type !== "element") continue;
        if (c.tagName === "th") out.push(hastToString(c).trim());
        else go(c);
      }
    };
    go(el);
    return out.filter(Boolean);
  };
  const go = (el: HastRoot | Element) => {
    for (const c of el.children) {
      if (c.type !== "element") continue;
      if (c.tagName === "table") {
        const thead = c.children.find((x): x is Element => x.type === "element" && x.tagName === "thead");
        const names = heads(thead ?? c).slice(0, 4);
        const base = names.length ? `Table: ${names.join(", ")}` : "Table";
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        c.properties.dataLabel = n > 1 ? `${base} (${n})` : base;
        continue;
      }
      go(c);
    }
  };
  go(tree);
}

/**
 * Move my site tables stack into one block per row on phones (DocTable.module.css). Each cell keeps
 * its column head as data-label; a "What you do…" column is marked data-lead so it follows the
 * row's first cell. Explicit table roles keep the semantics when the display changes. The step
 * list (data-kind steps) stacks too, its Done mark beside the step's title (DocTable.module.css).
 */
function stackTables(tree: HastRoot) {
  const els = (n: Element, tag?: string) => n.children.filter((c): c is Element => c.type === "element" && (!tag || c.tagName === tag));
  const go = (el: HastRoot | Element) => {
    for (const c of el.children) {
      if (c.type !== "element") continue;
      if (c.tagName !== "table") {
        go(c);
        continue;
      }
      if (c.properties.dataLayout === "rows") continue;
      c.properties.dataStack = "";
      c.properties.role = "table";
      const thead = els(c, "thead")[0];
      const heads = thead ? els(els(thead, "tr")[0] ?? thead, "th").map((th) => hastToString(th).trim()) : [];
      for (const group of els(c)) {
        group.properties.role = "rowgroup";
        for (const tr of els(group, "tr")) {
          tr.properties.role = "row";
          els(tr).forEach((cell, k) => {
            const inHead = group.tagName === "thead";
            cell.properties.role = inHead ? "columnheader" : cell.tagName === "th" ? "rowheader" : "cell";
            if (inHead || k === 0) return;
            if (heads[k]) cell.properties.dataLabel = heads[k];
            if (heads[k] && LEAD_COLUMN.test(heads[k])) cell.properties.dataLead = "";
          });
        }
      }
    }
  };
  go(tree);
}

const hel = (tagName: string, children: ElementContent[], properties: Element["properties"] = {}): Element => ({ type: "element", tagName, properties, children });
/** "What you do" → "what you do" (but "DNS record" stays). */
const lowerFirst = (s: string) => (/^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * A rows table (<!-- table: rows -->): each row reads as a title (column 1, ink, strong) with its
 * body (column 2, muted) under it in one row-header cell, and the remaining columns (time, cost) as
 * short values at the end. The merged head shows column 1's label and keeps column 2's for screen
 * readers ("Step, what you do"). Value cells carry their column head as data-label: on phones each
 * row becomes one block and a value shows as a small labeled line under the body. Explicit table
 * roles keep the semantics when the display changes (DocTable.module.css).
 */
function rowTables(tree: HastRoot) {
  const els = (n: Element, tag?: string) => n.children.filter((c): c is Element => c.type === "element" && (!tag || c.tagName === tag));
  const go = (el: HastRoot | Element) => {
    for (const c of el.children) {
      if (c.type !== "element") continue;
      if (c.tagName !== "table" || c.properties.dataLayout !== "rows") {
        go(c);
        continue;
      }
      c.properties.role = "table";
      const thead = els(c, "thead")[0];
      const heads = thead ? els(els(thead, "tr")[0] ?? thead, "th").map((th) => hastToString(th).trim()) : [];
      for (const group of els(c)) {
        group.properties.role = "rowgroup";
        const inHead = group.tagName === "thead";
        for (const tr of els(group, "tr")) {
          tr.properties.role = "row";
          const [title, body, ...rest] = els(tr);
          if (!title || !body) continue;
          tr.children = tr.children.filter((x) => x !== body);
          if (inHead) {
            title.properties.role = "columnheader";
            const hidden = hastToString(body).trim();
            if (hidden) title.children.push(hel("doc-sr", [{ type: "text", value: `, ${lowerFirst(hidden)}` }]));
          } else {
            title.tagName = "th";
            title.properties.scope = "row";
            title.properties.role = "rowheader";
            const bodyText = hastToString(body).trim();
            title.children = [hel("doc-cell-title", title.children), ...(bodyText ? [hel("doc-cell-body", body.children)] : [])];
          }
          title.properties.dataPart = "title";
          rest.forEach((cell, k) => {
            cell.properties.role = inHead ? "columnheader" : "cell";
            cell.properties.dataPart = "value";
            if (inHead) return;
            if (heads[k + 2]) cell.properties.dataLabel = heads[k + 2];
            cell.children = [hel("doc-cell-value", cell.children)];
          });
        }
      }
    }
  };
  go(tree);
}

function h2s(tree: HastRoot): Heading2[] {
  const out: Heading2[] = [];
  for (const c of tree.children as ElementContent[]) {
    if (c.type === "element" && c.tagName === "h2" && typeof c.properties.id === "string") out.push({ id: c.properties.id, text: hastToString(c).trim() });
  }
  return out;
}

function firstParagraph(tree: Root) {
  const p = tree.children.find((n) => n.type === "paragraph");
  if (!p) return "";
  const text = toString(p)
    .replace(UNVERIFIED, (m) => (m.startsWith("(") ? "(not yet confirmed)" : "not yet confirmed"))
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= 160) return text;
  const cut = text.slice(0, 157);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.]$/, "")}…`;
}

const toHast = unified()
  .use(remarkRehype)
  .use(rehypeSlug)
  .use(rehypeAutolinkHeadings, { behavior: "wrap", test: ["h2", "h3", "h4"], properties: { dataHeadingLink: "" } });

export function renderDoc(source: string, opts: DocOptions): RenderedDoc {
  const issues: string[] = [];
  const tree = unified().use(remarkParse).use(remarkGfm).parse(source) as Root;
  const title = takeTitle(tree, issues);
  const step = takeStep(tree, issues);
  tableLayouts(tree, issues);
  // Inner kind first does not matter: each pass also walks the panels the other one made.
  choiceBlocks(tree, TOOLS_BLOCK, issues);
  choiceBlocks(tree, OS_BLOCK, issues);
  details(tree, issues);
  callouts(tree, issues);
  strayBackticks(tree, issues);
  code(tree);
  const { routes, routeOf } = links(tree, opts.resolve, issues, opts.fullAddresses);
  if (opts.stepRoutes) stepTable(tree, opts.stepRoutes, routeOf);
  if (opts.stripPager) stripPager(tree);
  if (opts.glossaryPage) glossaryMeta(tree);
  const description = firstParagraph(tree);
  facts(tree);
  unverified(tree);
  if (opts.matchers) {
    const prose = opts.termScope === "prose";
    terms(tree, prose ? opts.matchers.filter((x) => !x.entry.product && !x.entry.owner) : opts.matchers, opts.termTables);
  }

  const hast = toHast.runSync(tree) as HastRoot;
  postprocess(hast);
  tableLabels(hast);
  rowTables(hast);
  if (opts.stackTables) stackTables(hast);
  return { title, description, step, hast, headings: h2s(hast), links: routes, issues: issues.map((m) => `${opts.file}: ${m}`) };
}

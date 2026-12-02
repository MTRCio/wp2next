#!/usr/bin/env node
// wp2next content-audit: read-only content checks over a WordPress export or a Sanity export.
// No dependencies (Node 24, the toolchain baseline; standard library only). Never writes anywhere except --out / --json.
//
// Usage:
//   node content-audit.mjs audit --input content/wordpress-site/export.json [--out report.md] [--json report.json]
//   node content-audit.mjs audit --input sanity-export.tar.gz          # from `sanity dataset export`
//   node content-audit.mjs audit --input data.ndjson [--include-drafts]
//   node content-audit.mjs facts --before original.txt --after rewrite.txt [--json out.json]
//
// audit options:
//   --today YYYY-MM-DD     date used for age checks (default: today)
//   --stale-months N       page not modified for N months = stale (default 24)
//   --legal-months N       privacy/terms/cookie page older than N months (default 12)
//   --thin-words N         fewer words than N = thin (default 150)
//   --grade N              Flesch-Kincaid grade above N = hard to read (default 10)
//   --site-host HOST       the site's own host(s), comma list, for internal-link checks (WP export: read from options.home)
//   --include-drafts       also audit drafts.* / versions.* documents (Sanity) or draft/private posts (WP)
//   --types a,b            only these document types / post types
//
// facts: lists numbers, prices, percentages, years, phone numbers, emails, URLs and capitalized names
// that appear in --after but not in --before. Exit code 3 when there are new facts, so an agent can
// stop and ask the user before saving a rewrite.
//
// Exit codes: 0 ok, 2 usage or input error, 3 (facts only) new facts found.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// ---------------------------------------------------------------------------
// args
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (v !== undefined) out[k] = v;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) out[k] = argv[++i];
      else out[k] = true;
    } else out._.push(a);
  }
  return out;
}
function die(msg) {
  process.stderr.write(`content-audit: ${msg}\n`);
  process.exit(2);
}
const num = (v, d) => (v === undefined || v === true ? d : Number.isFinite(Number(v)) ? Number(v) : die(`not a number: ${v}`));

// ---------------------------------------------------------------------------
// text helpers
// ---------------------------------------------------------------------------
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: "-", mdash: "—", hellip: "...", copy: "©" };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
function htmlToText(html) {
  return decodeEntities(
    String(html || "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/(p|div|h[1-6]|li|tr|br|section|article|blockquote)>|<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}
function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decodeEntities(m[2] ?? m[3] ?? m[4] ?? "") : null;
}
const words = (t) => (t.match(/[A-Za-zÀ-ɏ0-9'’]+/g) || []).filter((w) => /[A-Za-zÀ-ɏ]/.test(w));
function syllables(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const m = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}
function sentences(t) {
  return t
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => words(s).length > 0);
}
// Flesch-Kincaid grade (an estimate; good enough to rank pages, not to grade them)
function readability(t) {
  const w = words(t);
  const s = sentences(t);
  if (w.length < 30 || s.length === 0) return null;
  const syl = w.reduce((n, x) => n + syllables(x), 0);
  const wps = w.length / s.length;
  const spw = syl / w.length;
  return {
    grade: Math.round((0.39 * wps + 11.8 * spw - 15.59) * 10) / 10,
    ease: Math.round(206.835 - 1.015 * wps - 84.6 * spw),
    wordsPerSentence: Math.round(wps * 10) / 10,
    longSentences: s.filter((x) => words(x).length > 30).length,
  };
}
function shingles(t, n = 5) {
  const w = words(t.toLowerCase());
  const set = new Set();
  for (let i = 0; i + n <= w.length; i++) set.add(w.slice(i, i + n).join(" "));
  return set;
}
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const x of small) if (big.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
function snippet(t, i, len = 60) {
  const s = Math.max(0, i - 25);
  return t.slice(s, s + len).replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// pattern lists
// ---------------------------------------------------------------------------
const PLACEHOLDERS = [
  [/lorem ipsum/i, "placeholder text (lorem ipsum)"],
  [/\bhello world!?/i, "WordPress default post (Hello world)"],
  [/\bsample page\b/i, "WordPress default page (Sample Page)"],
  [/welcome to wordpress/i, "WordPress default text"],
  [/\[(insert|your|add|placeholder)[^\]]*\]/i, "unfilled placeholder in brackets"],
  [/\b(TBD|TODO|XXX)\b/, "TBD/TODO marker"],
  [/\bcoming soon\b/i, "'coming soon' text"],
];
// Phrases that often mark generated or filler copy. A hint for a human editor, never proof.
// Grouped after the pattern families in github.com/blader/humanizer (MIT) and Wikipedia's
// "Signs of AI writing"; the wording here is wp2next's own.
const AI_TELLS = [
  [/\b(?:(?:it'?s|this is|is|are) not|isn'?t|aren'?t|doesn'?t|don'?t) (?:just|only|merely|simply)\b[^.]{1,80}?(?:—|-|,|;)\s*(?:it'?s|but|they'?re|we'?re)\b/i, "not-X-but-Y framing"],
  [/\b(let'?s dive in|here'?s the thing|the best part\?|let that sink in)\b/i, "staged run-up or closer"],
  [/\b(delve|delves|delving|tapestry|testament to|realm of|landscape of|navigate the complexities)\b/i, "overused AI vocabulary"],
  [/\b(nestled|breathtaking|boasts|unparalleled|world-class|cutting-edge|state-of-the-art|game-changer)\b/i, "sales language"],
  [/\b(seamless(ly)?|elevate|unlock|empower|leverage|robust|holistic|synergy)\b/i, "buzzword"],
  [/\bin today'?s (fast-paced|digital|ever-changing|modern)\b/i, "stock opener"],
  [/\b(look no further|whether you'?re (a|an)\b)/i, "stock phrase"],
  [/\b(experts (say|believe|agree)|studies show)\b/i, "borrowed authority without a source"],
  [/\b(pivotal|crucial|vital) (role|moment)\b/i, "inflated significance"],
  [/\b(I hope this helps|great question|as an AI)\b/i, "chatbot residue"],
];
const LEGAL = /\b(privacy|terms|cookie|cookies|disclaimer|accessibility|gdpr|ccpa|legal|imprint)\b/i;
const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";

// ---------------------------------------------------------------------------
// loaders → normalized items
// item: { id, type, title, slug, status, modified, text, images:[{src, alt, where}], links:[href], refs:[id], draftOf? }
// ---------------------------------------------------------------------------
function readInput(file) {
  if (!fs.existsSync(file)) die(`input not found: ${file}`);
  let buf = fs.readFileSync(file);
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  // tar? (ustar magic at 257)
  if (buf.length > 512 && buf.toString("latin1", 257, 262) === "ustar") {
    let off = 0;
    while (off + 512 <= buf.length) {
      const name = buf.toString("utf8", off, off + 100).replace(/\0.*$/s, "");
      if (!name) break;
      const prefix = buf.toString("utf8", off + 345, off + 500).replace(/\0.*$/s, "");
      const size = parseInt(buf.toString("latin1", off + 124, off + 136).replace(/\0.*$/s, "").trim() || "0", 8);
      const full = prefix ? `${prefix}/${name}` : name;
      const typeflag = buf.toString("latin1", off + 156, off + 157);
      // regular files only: skip pax headers ('x', 'g') and macOS AppleDouble "._" files
      if ((typeflag === "0" || typeflag === "\0") && /(^|\/)data\.ndjson$/.test(full) && !/(^|\/)\._/.test(full)) return { kind: "ndjson", text: buf.toString("utf8", off + 512, off + 512 + size) };
      off += 512 + Math.ceil(size / 512) * 512;
    }
    die("no data.ndjson inside the archive");
  }
  const text = buf.toString("utf8");
  const trimmed = text.trimStart();
  if (trimmed.startsWith("{") && !/^\{[^\n]*\}\s*\n\s*\{/.test(trimmed)) {
    try {
      const j = JSON.parse(text);
      if (j && Array.isArray(j.posts)) return { kind: "wp", json: j };
    } catch {
      /* fall through to ndjson */
    }
  }
  return { kind: "ndjson", text };
}

function wpItems(j, opts) {
  const home = String(j.options?.home || j.options?.siteurl || "");
  let hosts = [];
  try {
    if (home) hosts.push(new URL(home).host);
  } catch {}
  const items = [];
  for (const p of j.posts) {
    if (!opts.includeDrafts && p.status !== "publish") continue;
    const html = String(p.content || "");
    const images = [];
    for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
      const tag = m[0];
      // The alt in the markup is what visitors get; media-library alt is reported separately.
      images.push({ src: attr(tag, "src") || "", alt: attr(tag, "alt"), where: "content" });
    }
    const links = [...html.matchAll(/<a\b[^>]*>/gi)].map((m) => attr(m[0], "href")).filter(Boolean);
    items.push({
      id: String(p.id),
      type: p.type,
      title: decodeEntities(String(p.title || "")),
      slug: p.slug || "",
      status: p.status,
      modified: p.modified || p.date || "",
      text: htmlToText(html),
      images,
      links,
      refs: [],
      shortcodes: [...html.matchAll(/\[([a-z][a-z0-9_-]+)(\s[^\]]*)?\]/gi)].map((m) => m[1]).filter((s) => !/^(insert|your|add|placeholder)$/i.test(s)),
    });
  }
  const mediaNoAlt = (j.attachments || []).filter((a) => /^image\//.test(a.mime || "") && !String(a.alt || "").trim());
  return { items, hosts, mediaNoAlt, slugs: new Set(j.posts.map((p) => p.slug).filter(Boolean)) };
}

function ptText(node, out) {
  if (Array.isArray(node)) {
    for (const n of node) ptText(n, out);
    return out;
  }
  if (!node || typeof node !== "object") return out;
  if (node._type === "block" && Array.isArray(node.children)) {
    out.push(node.children.map((c) => (typeof c.text === "string" ? c.text : "")).join(""));
    return out;
  }
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith("_") || k === "slug" || k === "asset") continue;
    if (typeof v === "object") ptText(v, out);
  }
  return out;
}
function walk(node, fn, pathStr = "") {
  if (Array.isArray(node)) node.forEach((n, i) => walk(n, fn, `${pathStr}[${n && n._key ? `_key=="${n._key}"` : i}]`));
  else if (node && typeof node === "object") {
    fn(node, pathStr);
    for (const [k, v] of Object.entries(node)) if (v && typeof v === "object") walk(v, fn, pathStr ? `${pathStr}.${k}` : k);
  }
}
const SKIP_TYPES = /^(sanity\.|system\.|assist\.)/;
function sanityItems(text, opts) {
  const docs = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (!line.trim()) continue;
    try {
      docs.push(JSON.parse(line));
    } catch {
      die(`line ${i + 1} is not JSON`);
    }
  }
  const ids = new Set(docs.map((d) => d._id));
  const items = [];
  const pendingDrafts = [];
  for (const d of docs) {
    if (!d || !d._id || !d._type || SKIP_TYPES.test(d._type) || d._id.startsWith("_.")) continue;
    const isDraft = d._id.startsWith("drafts.") || d._id.startsWith("versions.");
    if (isDraft) pendingDrafts.push(d._id);
    if (isDraft && !opts.includeDrafts) continue;
    const images = [];
    const links = [];
    const refs = [];
    walk(d, (n, p) => {
      const ref = n.asset && n.asset._ref;
      if (typeof ref === "string" && ref.startsWith("image-")) {
        const alt = [n.alt, n.altText, n.alternativeText].find((x) => typeof x === "string");
        images.push({ src: ref, alt: n.decorative === true ? "" : alt ?? null, where: p || "(root)" });
      } else if (typeof n._ref === "string" && !/^(image|file)-/.test(n._ref)) refs.push(n._ref);
      if (typeof n.href === "string") links.push(n.href);
    });
    items.push({
      id: d._id,
      type: d._type,
      title: String(d.title || d.name || d.heading || ""),
      slug: d.slug?.current || "",
      status: isDraft ? "draft" : "published",
      modified: d._updatedAt || "",
      text: ptText(d, []).join("\n"),
      images,
      links,
      refs: refs.filter((r) => !ids.has(r) && !ids.has(`drafts.${r}`)),
      shortcodes: [...ptText(d, []).join("\n").matchAll(/\[([a-z][a-z0-9_-]+)(\s[^\]]*)?\]/gi)].map((m) => m[1]).filter((s) => !/^(insert|your|add|placeholder)$/i.test(s)),
    });
  }
  return { items, hosts: [], mediaNoAlt: [], slugs: new Set(docs.map((d) => d.slug?.current).filter(Boolean)), pendingDrafts };
}

// ---------------------------------------------------------------------------
// checks
// ---------------------------------------------------------------------------
function monthsBetween(a, b) {
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}
function audit(data, opts) {
  const findings = [];
  const add = (severity, check, item, detail, fix) =>
    findings.push({ severity, check, id: item?.id ?? "", type: item?.type ?? "", title: item?.title ?? "", slug: item?.slug ?? "", detail, fix });
  const today = opts.today;
  const year = today.getUTCFullYear();
  const hosts = new Set([...(data.hosts || []), ...opts.siteHosts]);
  const stats = [];

  for (const it of data.items) {
    if (opts.types && !opts.types.has(it.type)) continue;
    const t = it.text;
    const wc = words(t).length;
    const r = readability(t);
    stats.push({ id: it.id, type: it.type, title: it.title, slug: it.slug, words: wc, grade: r?.grade ?? null, ease: r?.ease ?? null, modified: it.modified });

    // placeholders
    for (const [re, label] of PLACEHOLDERS) {
      const m = (it.title + "\n" + t).match(re);
      if (m) add("high", "placeholder", it, `${label}: "${snippet(it.title + "\n" + t, m.index)}"`, "Replace or remove before launch; ask the client for the real text");
    }
    // thin
    if (wc < opts.thinWords && !LEGAL.test(it.title + " " + it.slug)) add("medium", "thin", it, `${wc} words`, "Merge into a related page, expand with the client's real information, or keep on purpose (contact, thank-you pages)");
    // readability
    if (r && r.grade > opts.grade) add("low", "readability", it, `grade ${r.grade} (ease ${r.ease}, ${r.wordsPerSentence} words/sentence, ${r.longSentences} sentence(s) over 30 words)`, "Shorter sentences and plainer words; keep every fact");
    // stale: modified age
    if (it.modified) {
      const d = new Date(it.modified);
      if (!Number.isNaN(d.getTime())) {
        const age = monthsBetween(d, today);
        if (LEGAL.test(it.title + " " + it.slug) && age >= opts.legalMonths) add("medium", "legal-age", it, `legal page last changed ${it.modified.slice(0, 10)} (${age} months)`, "Have the owner (or their lawyer) review it; wp2next never rewrites legal text");
        else if (age >= opts.staleMonths) add("low", "not-updated", it, `last changed ${it.modified.slice(0, 10)} (${age} months)`, "Check facts on this page are still true");
      }
    }
    // stale: dates and time-bound wording in the text
    const seen = new Set();
    for (const m of t.matchAll(/(©|copyright|\(c\))\s*(\d{4})(?!\s*[-–]\s*\d{4})/gi)) {
      if (Number(m[2]) < year) add("medium", "stale-date", it, `copyright year ${m[2]}`, "Use the current year, or a range that ends this year");
    }
    for (const m of t.matchAll(new RegExp(`\\b(in|for|since|as of|until|by|through|during|spring|summer|fall|autumn|winter|${MONTHS})\\s+(20\\d{2})\\b`, "gi"))) {
      const y = Number(m[2]);
      const key = `${m[1].toLowerCase()} ${y}`;
      if (y < year && !seen.has(key) && /^(for|as of|until|by|through|spring|summer|fall|autumn|winter|january|february|march|april|may|june|july|august|september|october|november|december)$/i.test(m[1])) {
        seen.add(key);
        add("medium", "stale-date", it, `"${snippet(t, m.index)}"`, "Past date in time-bound wording: confirm with the client whether it still applies");
      }
      if (y > year + 1) add("low", "stale-date", it, `future year ${y}: "${snippet(t, m.index)}"`, "Check the year is right");
    }
    for (const m of t.matchAll(/\b(new for|now open|opening soon|limited time|this year|this season|currently (offering|accepting|hiring)|special offer|promo(tion)? (ends|code))\b/gi)) {
      if (seen.has(m[0].toLowerCase())) continue;
      seen.add(m[0].toLowerCase());
      add("low", "time-bound", it, `"${snippet(t, m.index)}"`, "Time-bound claim: confirm it is still true");
    }
    // prices and staff (verify, not wrong)
    const prices = [...t.matchAll(/(?:[$£€]\s?\d[\d,]*(?:\.\d{2})?|\b\d[\d,]*(?:\.\d{2})?\s?(?:USD|EUR|GBP|dollars)\b)/g)].map((m) => m[0]);
    if (prices.length) add("low", "prices", it, `${prices.length} price(s): ${[...new Set(prices)].slice(0, 5).join(", ")}`, "Ask the client to confirm current prices");
    // missing alt
    const noAlt = it.images.filter((im) => im.alt === null || im.alt === undefined);
    if (noAlt.length) add("medium", "missing-alt", it, `${noAlt.length} of ${it.images.length} image(s) have no alt: ${noAlt.slice(0, 3).map((x) => x.where === "content" ? path.basename(x.src) : x.where).join(", ")}`, "Run `content alt`; decorative images get an empty alt on purpose");
    // links
    for (const href of it.links) {
      let u = null;
      try {
        u = new URL(href, "https://site.invalid/");
      } catch {
        add("medium", "broken-link", it, `unparseable href "${href.slice(0, 80)}"`, "Fix the link");
        continue;
      }
      if (/^(localhost|127\.0\.0\.1)$/.test(u.hostname) || u.hostname.endsWith(".local") || u.hostname.endsWith(".test")) add("high", "dev-link", it, `link to a development host: ${href.slice(0, 80)}`, "Point it at the real page");
      else if (/\/wp-(content|admin|login|json)\b|[?&](p|page_id)=\d+/.test(u.pathname + u.search) && (u.hostname === "site.invalid" || hosts.has(u.host))) add("medium", "wp-link", it, `WordPress-only URL: ${href.slice(0, 80)}`, "Point it at the new page or the Sanity asset; check a redirect covers it");
      else if (/^(javascript:|#$)/i.test(href)) add("low", "broken-link", it, `empty link "${href}"`, "Remove or point at a real target");
      else if ((u.hostname === "site.invalid" || hosts.has(u.host)) && u.protocol.startsWith("http")) {
        const seg = u.pathname.replace(/\/+$/, "").split("/").pop();
        if (seg && !/\.\w{2,5}$/.test(seg) && data.slugs.size && !data.slugs.has(seg)) add("medium", "broken-link", it, `internal link to unknown slug "${seg}" (${href.slice(0, 80)})`, "Possibly broken: check the target exists or a redirect covers it");
      }
    }
    for (const r of it.refs) add("high", "broken-reference", it, `reference to missing document ${r}`, "Re-link or remove the reference in Studio");
    for (const sc of new Set(it.shortcodes || [])) add(data.kind === "wp" ? "low" : "medium", "shortcode", it, `[${sc}] shortcode in text`, data.kind === "wp" ? "Needs a block or component in the new site" : "Unconverted WordPress shortcode: convert to a block");
    // AI-writing tells
    const tells = [];
    for (const [re, label] of AI_TELLS) {
      const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
      const ms = [...t.matchAll(g)];
      if (ms.length) tells.push(`${label} x${ms.length} ("${ms[0][0]}")`);
    }
    const dashes = (t.match(/—/g) || []).length;
    if (wc > 0 && dashes / wc > 0.01 && dashes >= 3) tells.push(`em dashes x${dashes}`);
    if (tells.length >= 2) add("low", "ai-tells", it, tells.join("; "), "Edit for a human reader (Humanizer, or references/content.md section 5); a hint, not proof");
  }

  // duplicates (titles and near-identical bodies)
  const audited = data.items.filter((it) => !opts.types || opts.types.has(it.type));
  const byTitle = new Map();
  for (const it of audited) {
    const k = it.title.trim().toLowerCase();
    if (!k) continue;
    byTitle.set(k, [...(byTitle.get(k) || []), it]);
  }
  for (const [, group] of byTitle) if (group.length > 1) add("medium", "duplicate-title", group[0], `same title on ${group.map((g) => `${g.type}:${g.slug || g.id}`).join(", ")}`, "Make titles unique or merge the pages");
  const sh = audited.filter((it) => words(it.text).length >= 80).slice(0, 1500).map((it) => [it, shingles(it.text)]);
  // one row per document (its closest match, plus how many others overlap), capped at 200 rows
  let dupRows = 0;
  let dupDocs = 0;
  for (let i = 0; i < sh.length; i++) {
    let best = null;
    let others = 0;
    for (let j = i + 1; j < sh.length; j++) {
      const s = jaccard(sh[i][1], sh[j][1]);
      if (s >= 0.6) {
        others++;
        if (!best || s > best.s) best = { s, it: sh[j][0] };
      }
    }
    if (!best) continue;
    dupDocs++;
    if (dupRows++ < 200) add("medium", "duplicate-body", sh[i][0], `${Math.round(best.s * 100)}% overlap with ${best.it.type}:${best.it.slug || best.it.id}${others > 1 ? ` (and ${others - 1} more)` : ""}`, "Merge, or make one canonical and redirect the other (optimize ia)");
  }
  if (dupDocs > 200) add("medium", "duplicate-body", null, `${dupDocs - 200} more documents overlap with others (rows capped at 200)`, "Look for a template or boilerplate repeated across pages");

  if (data.mediaNoAlt?.length) add("low", "media-library-alt", null, `${data.mediaNoAlt.length} image(s) in the WP media library have no alt text (${data.mediaNoAlt.slice(0, 5).map((a) => path.basename(a.file || String(a.id))).join(", ")})`, "Fill alt in Sanity after seeding (`content alt`)");
  if (data.pendingDrafts?.length) add("low", "pending-drafts", null, `${data.pendingDrafts.length} unpublished draft or release version(s) exist (${data.pendingDrafts.slice(0, 5).join(", ")})`, "Someone has edits waiting in Studio; `content` never writes over them");

  const order = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.check.localeCompare(b.check) || a.id.localeCompare(b.id));
  return { findings, stats };
}

// ---------------------------------------------------------------------------
// facts diff (guardrail for rewrites)
// ---------------------------------------------------------------------------
function factTokens(t) {
  const out = new Map();
  const put = (kind, v) => {
    const k = `${kind}:${v}`;
    if (!out.has(k)) out.set(k, { kind, value: v });
  };
  const s = String(t);
  for (const m of s.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) put("email", m[0].toLowerCase());
  for (const m of s.matchAll(/https?:\/\/[^\s)"'<>]+/g)) put("url", m[0].replace(/[.,;]+$/, ""));
  for (const m of s.matchAll(/(?:\+?\d[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g)) put("phone", m[0].replace(/\D/g, ""));
  for (const m of s.matchAll(/[$£€]\s?\d[\d,]*(?:\.\d+)?/g)) put("price", m[0].replace(/\s|,/g, ""));
  for (const m of s.matchAll(/\b\d+(?:\.\d+)?\s?%/g)) put("percent", m[0].replace(/\s/g, ""));
  // numbers already counted as email, URL, phone, price or percent are not repeated as bare numbers
  const stripped = s.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+|https?:\/\/[^\s)"'<>]+|(?:\+?\d[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b|[$£€]\s?\d[\d,]*(?:\.\d+)?|\b\d+(?:\.\d+)?\s?%/g, " ");
  for (const m of stripped.matchAll(/\b\d[\d,]*(?:\.\d+)?\b/g)) {
    const v = m[0].replace(/,/g, "");
    put(/^(19|20)\d{2}$/.test(v) ? "year" : "number", v);
  }
  const NUMWORDS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|dozens?|hundreds|thousands)\b/gi;
  for (const m of s.matchAll(NUMWORDS)) put("number-word", m[0].toLowerCase());
  // capitalized names: two or more capitalized words, or one inside a sentence
  for (const m of s.matchAll(/(?<![.!?]\s|^|\n)\b([A-Z][a-zA-Z&'’-]+(?:\s+(?:of|and|&|the|de|von)?\s*[A-Z][a-zA-Z&'’-]+)*)/g)) {
    const v = m[1].trim();
    if (v.length > 1 && !/^(I|I'm|I've|I'd|I'll|A|An|The|We|Our|You|Your|It|This|That|These|Those)$/.test(v)) put("name", v);
  }
  for (const m of s.matchAll(/\b(award(?:-winning|ed)?|certified|licensed|accredited|board[- ]certified|guarantee[ds]?|#1|number one|best in|top[- ]rated|voted|years? of experience|since \d{4}|founded)\b/gi)) put("claim", m[0].toLowerCase());
  return out;
}
function factsDiff(before, after) {
  const a = factTokens(before);
  const b = factTokens(after);
  const lowerBefore = before.toLowerCase();
  const added = [...b.entries()].filter(([k, v]) => !a.has(k) && !(v.kind === "name" && lowerBefore.includes(v.value.toLowerCase()))).map(([, v]) => v);
  const removed = [...a.entries()].filter(([k]) => !b.has(k)).map(([, v]) => v);
  return { added, removed };
}

// ---------------------------------------------------------------------------
// report
// ---------------------------------------------------------------------------
function mdEscape(s) {
  return String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}
function toMarkdown(result, meta) {
  const { findings, stats } = result;
  const count = (s) => findings.filter((f) => f.severity === s).length;
  const lines = [];
  lines.push(`# Content audit (${meta.date})`, "");
  lines.push(`Source: ${meta.source} (${meta.kind === "wp" ? "WordPress export" : "Sanity export"}). Documents audited: ${stats.length}. Read-only; nothing was changed.`, "");
  lines.push(`Findings: **${count("high")} high**, ${count("medium")} medium, ${count("low")} low.`, "");
  lines.push("Readability is a Flesch-Kincaid estimate. AI-writing tells are hints for an editor, not proof. Stale-date and price rows mean \"ask the client\", not \"wrong\".", "");
  lines.push("## Findings", "", "| Severity | Check | Document | Detail | Suggested fix |", "|---|---|---|---|---|");
  for (const f of findings) lines.push(`| ${f.severity} | ${f.check} | ${mdEscape(f.id ? `${f.type}:${f.slug || f.id}${f.title ? ` (${f.title.slice(0, 40)})` : ""}` : "(site)")} | ${mdEscape(f.detail)} | ${mdEscape(f.fix)} |`);
  if (!findings.length) lines.push("| - | - | - | No findings | - |");
  lines.push("", "## Readability by document (hardest first)", "", "| Document | Words | Grade | Ease | Last changed |", "|---|---|---|---|---|");
  for (const s of [...stats].sort((a, b) => (b.grade ?? -99) - (a.grade ?? -99)).slice(0, 50)) lines.push(`| ${mdEscape(`${s.type}:${s.slug || s.id}`)} | ${s.words} | ${s.grade ?? "n/a"} | ${s.ease ?? "n/a"} | ${String(s.modified || "").slice(0, 10)} |`);
  lines.push("");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------
const args = parseArgs(process.argv.slice(2));
const cmd = args._[0] || (args.before ? "facts" : "audit");
if (args.help || args.h) {
  process.stdout.write(fs.readFileSync(new URL(import.meta.url)).toString().split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n") + "\n");
  process.exit(0);
}

if (cmd === "facts") {
  if (!args.before || !args.after) die("facts needs --before FILE and --after FILE");
  const before = fs.readFileSync(args.before, "utf8");
  const after = fs.readFileSync(args.after, "utf8");
  const d = factsDiff(before, after);
  if (args.json && args.json !== true) fs.writeFileSync(args.json, JSON.stringify(d, null, 2) + "\n");
  const lines = [];
  if (d.added.length) {
    lines.push(`NEW in the rewrite (not in the original) - confirm each with the user or remove it:`);
    for (const f of d.added) lines.push(`  + ${f.kind}: ${f.value}`);
  } else lines.push("No new facts: every number, price, date, contact detail, name and claim in the rewrite is in the original.");
  if (d.removed.length) {
    lines.push(`Dropped from the original (check nothing important was lost):`);
    for (const f of d.removed) lines.push(`  - ${f.kind}: ${f.value}`);
  }
  process.stdout.write(lines.join("\n") + "\n");
  process.exit(d.added.length ? 3 : 0);
}

if (cmd !== "audit") die(`unknown command "${cmd}" (use audit or facts)`);
if (!args.input || args.input === true) die("audit needs --input FILE (export.json, data.ndjson or a sanity export .tar.gz)");
const todayStr = args.today && args.today !== true ? args.today : new Date().toISOString().slice(0, 10);
const today = new Date(`${todayStr}T00:00:00Z`);
if (Number.isNaN(today.getTime())) die(`bad --today ${todayStr}`);
const opts = {
  today,
  staleMonths: num(args["stale-months"], 24),
  legalMonths: num(args["legal-months"], 12),
  thinWords: num(args["thin-words"], 150),
  grade: num(args.grade, 10),
  includeDrafts: !!args["include-drafts"],
  types: args.types && args.types !== true ? new Set(String(args.types).split(",").map((s) => s.trim())) : null,
  siteHosts: args["site-host"] && args["site-host"] !== true ? String(args["site-host"]).split(",").map((s) => s.trim()) : [],
};
const input = readInput(args.input);
const data = input.kind === "wp" ? { kind: "wp", ...wpItems(input.json, opts) } : { kind: "sanity", ...sanityItems(input.text, opts) };
const result = audit(data, opts);
const md = toMarkdown(result, { date: todayStr, source: path.basename(args.input), kind: data.kind });
if (args.out && args.out !== true) {
  fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
  fs.writeFileSync(args.out, md);
} else process.stdout.write(md);
if (args.json && args.json !== true) {
  fs.mkdirSync(path.dirname(path.resolve(args.json)), { recursive: true });
  fs.writeFileSync(args.json, JSON.stringify({ date: todayStr, source: path.basename(args.input), kind: data.kind, ...result }, null, 2) + "\n");
}
const c = (s) => result.findings.filter((f) => f.severity === s).length;
process.stderr.write(`content-audit: ${result.stats.length} documents, ${c("high")} high / ${c("medium")} medium / ${c("low")} low\n`);

#!/usr/bin/env node
// wp2next redirect audit: checks that old URLs still land somewhere sensible on the new site.
// Read-only: it sends GET requests with redirects NOT followed automatically, records every hop,
// and writes a report. It never changes the site.
//
// Node 24, the toolchain baseline (built-in fetch). No dependencies.
//
// Usage:
//   node redirect-audit.mjs --base <url> [inputs...] [options]
//
// Inputs (any mix; repeat flags for several files). Absolute URLs are re-based onto --base (path + query):
//   --urls <file>        Text (one path or URL per line, # comments) or CSV with a URL column
//                        (content/urls.txt, a crawl, a GA4 landing-page export, ...)
//   --gsc <file>         Search Console CSV export: Performance → Pages ("Top pages, Clicks, ...") or
//                        Page indexing → Not found (404) ("URL, Last crawled"). Clicks are used as weight.
//   --redirects <file>   CSV of expected redirects: from,to[,status] (also source/target, origin/destination).
//                        Checks each "from" lands on "to" in one permanent hop. Regex rows are listed, not tested.
//   --wp-patterns        Generate legacy WordPress URLs from --wp-export: ?p=<id>, ?page_id=<id>, permalinks
//                        built from permalink_structure, /index.php/..., feeds, category/tag archives,
//                        /category/uncategorized/, date archives, /wp-content/uploads/... media, WP sitemaps.
//   --wp-export <file>   export.json from export-wp.py (default content/wordpress-site/export.json)
//   --old-slugs <file>   CSV/TSV "post_id,old_slug" from wp_postmeta _wp_old_slug (see optimize.md); with
//                        --wp-export each old permalink must reach the current one.
//
// Options:
//   --out <dir>          Report folder (default .wp2next/optimize)
//   --label <text>       Adds -<label> to the file names (e.g. preview, live)
//   --variants / --no-variants  Also test trailing-slash and upper-case variants of pages that answer 200
//                        (default on, max --max-variants pages, default 200)
//   --url-column <name>  CSV column holding the URL, when auto-detection guesses wrong
//   --follow-host <h>    Also follow redirects to this host (repeatable; e.g. the www/apex twin)
//   --max-hops <n>       Stop following after n hops (default 10)
//   --max <n>            Max URLs tested (default 5000)
//   --concurrency <n>    Parallel requests (default 4)
//   --timeout <ms>       Per-request timeout (default 15000)
//   --header 'Name: value' | 'Name: env:VAR'   Extra request header, sent to --base's origin only
//   --no-vercel-bypass   Don't send VERCEL_AUTOMATION_BYPASS_SECRET automatically
//   --ignore-https-errors  Accept self-signed certificates (Local .local sites)
//   --list-only          Print the combined URL list (with source and expectation) and exit; no requests
//   --json-only          Write only the JSON report
//   --crawl              Also crawl the site from the home page (same-origin <a href> links) for the IA checks:
//                        click depth, inbound links, pages in the inputs that nothing links to (orphans), pages
//                        deeper than 3 clicks, broken internal links, internal links that go through a redirect,
//                        nav links, titles, H1 count and a rough word count (thin/duplicate candidates)
//   --crawl-max <n>      Max pages crawled (default 2000)
//   --crawl-skip <list>  Comma list of path prefixes not crawled (default /api/,/studio/,/components/,/brand/,/_next/)
//
// Protected Vercel previews: when VERCEL_AUTOMATION_BYPASS_SECRET is set (run under `secrets.py run`), it is
// sent as x-vercel-protection-bypass to --base's own origin only. Header values are never printed or written.
//
// Exit codes: 0 = no blocker/high findings; 2 = blocker or high findings; 1 = audit failed (bad input,
// base unreachable, login wall).

import fs from 'node:fs';
import path from 'node:path';

const TOOL_VERSION = '2.0.0';
const UA = `wp2next-redirect-audit/${TOOL_VERSION}`;
const TEMPORARY = new Set([302, 303, 307]);
const SEVERITIES = ['blocker', 'high', 'medium', 'low', 'info'];

// ---------------------------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------------------------

function parseArgs(argv) {
  const a = {
    base: null, urls: [], gsc: [], redirects: [], wpPatterns: false, wpExport: null, oldSlugs: [],
    out: '.wp2next/optimize', label: '', variants: true, maxVariants: 200, urlColumn: null,
    followHosts: [], maxHops: 10, max: 5000, concurrency: 4, timeout: 15000,
    headers: {}, headerNames: [], vercelBypass: true, ignoreHttps: false, listOnly: false, jsonOnly: false,
    crawl: false, crawlMax: 2000, crawlSkip: ['/api/', '/studio/', '/components/', '/brand/', '/_next/'],
  };
  const need = (i, k) => { if (i + 1 >= argv.length) fail(`${k} needs a value`); return argv[i + 1]; };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    switch (k) {
      case '--base': a.base = need(i, k); i++; break;
      case '--urls': a.urls.push(need(i, k)); i++; break;
      case '--gsc': a.gsc.push(need(i, k)); i++; break;
      case '--redirects': a.redirects.push(need(i, k)); i++; break;
      case '--wp-patterns': a.wpPatterns = true; break;
      case '--wp-export': a.wpExport = need(i, k); i++; break;
      case '--old-slugs': a.oldSlugs.push(need(i, k)); i++; break;
      case '--out': a.out = need(i, k); i++; break;
      case '--label': a.label = need(i, k).replace(/[^A-Za-z0-9_.-]/g, '-'); i++; break;
      case '--variants': a.variants = true; break;
      case '--no-variants': a.variants = false; break;
      case '--max-variants': a.maxVariants = toInt(need(i, k), k); i++; break;
      case '--url-column': a.urlColumn = need(i, k); i++; break;
      case '--follow-host': a.followHosts.push(need(i, k).toLowerCase()); i++; break;
      case '--max-hops': a.maxHops = Math.max(1, toInt(need(i, k), k)); i++; break;
      case '--max': a.max = toInt(need(i, k), k); i++; break;
      case '--concurrency': a.concurrency = Math.max(1, toInt(need(i, k), k)); i++; break;
      case '--timeout': a.timeout = toInt(need(i, k), k); i++; break;
      case '--header': addHeader(a, need(i, k)); i++; break;
      case '--no-vercel-bypass': a.vercelBypass = false; break;
      case '--ignore-https-errors': a.ignoreHttps = true; break;
      case '--list-only': a.listOnly = true; break;
      case '--json-only': a.jsonOnly = true; break;
      case '--crawl': a.crawl = true; break;
      case '--crawl-max': a.crawlMax = toInt(need(i, k), k); i++; break;
      case '--crawl-skip': a.crawlSkip = need(i, k).split(',').map((x) => x.trim()).filter(Boolean); i++; break;
      case '-h': case '--help': process.stdout.write(HELP); process.exit(0); break;
      default: fail(`Unknown option ${k}. Run with --help.`);
    }
  }
  if (!a.base) fail('--base is required (e.g. --base http://localhost:3100)');
  try {
    const u = new URL(a.base);
    if (!/^https?:$/.test(u.protocol)) throw new Error('protocol');
    a.base = u.origin;
  } catch { fail(`--base must be an http(s) URL, got: ${a.base}`); }
  if (a.wpPatterns || a.oldSlugs.length) a.wpExport ||= 'content/wordpress-site/export.json';
  if (!a.urls.length && !a.gsc.length && !a.redirects.length && !a.wpPatterns && !a.oldSlugs.length && !a.crawl) {
    if (fs.existsSync('content/urls.txt')) { a.urls.push('content/urls.txt'); log('redirect-audit: no inputs given, using content/urls.txt'); }
    else fail('Give at least one input: --urls, --gsc, --redirects, --wp-patterns or --old-slugs');
  }
  // Vercel Protection Bypass for Automation:
  // https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (a.vercelBypass && bypass && !('x-vercel-protection-bypass' in a.headers)) {
    a.headers['x-vercel-protection-bypass'] = bypass;
    a.headerNames.push('x-vercel-protection-bypass (from VERCEL_AUTOMATION_BYPASS_SECRET)');
  }
  return a;
}

const HELP = `wp2next redirect audit (read-only)

  node redirect-audit.mjs --base <url> [--urls f] [--gsc f.csv] [--redirects f.csv]
       [--wp-patterns [--wp-export export.json]] [--old-slugs f.csv] [--out dir] [--label x]
       [--crawl] [--no-variants] [--follow-host h] [--header 'Name: env:VAR'] [--ignore-https-errors] [--list-only]

See the comment at the top of this file for every option.
`;

// --header 'Name: value' or 'Name: env:VAR'. The value stays in memory; reports list header NAMES only.
function addHeader(a, raw) {
  const i = raw.indexOf(':');
  if (i < 1) fail(`--header needs 'Name: value', got a value without a colon`);
  const name = raw.slice(0, i).trim().toLowerCase();
  let value = raw.slice(i + 1).trim();
  if (!/^[a-z0-9!#$%&'*+.^_`|~-]+$/.test(name)) fail(`--header: invalid header name "${name}"`);
  let source = 'command line';
  const m = /^(?:env:|\$)([A-Za-z_][A-Za-z0-9_]*)$/.exec(value);
  if (m) {
    value = process.env[m[1]];
    if (!value) fail(`--header ${name}: environment variable ${m[1]} is not set (run under secrets.py run, or export it)`);
    source = m[1];
  } else if (/bypass|token|secret|auth|key|cookie/.test(name)) {
    log(`redirect-audit: warning: ${name} was given on the command line, where shell history can see it; prefer env:VAR`);
  }
  a.headers[name] = value;
  a.headerNames.push(`${name} (from ${source})`);
}
function toInt(s, k) { const n = Number.parseInt(s, 10); if (!(n >= 0)) fail(`${k} needs a number`); return n; }
function fail(msg, code = 1) { process.stderr.write(`redirect-audit: ${msg}\n`); process.exit(code); }
function log(msg) { process.stderr.write(`${msg}\n`); }

// ---------------------------------------------------------------------------------------------
// Input parsing
// ---------------------------------------------------------------------------------------------

function readText(file) {
  if (!fs.existsSync(file)) fail(`File not found: ${file}`);
  return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
}

// Minimal RFC 4180 CSV (also TSV when the header has tabs and no commas).
function parseCsv(text) {
  const lines = text.split(/\r?\n/);
  const firstReal = lines.find((l) => l.trim() && !l.startsWith('#')) || '';
  const sep = firstReal.includes('\t') && !firstReal.includes(',') ? '\t' : ',';
  const rows = [];
  let row = [], field = '', q = false;
  const body = lines.filter((l) => !(l.startsWith('#') && !q)).join('\n');
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (q) {
      if (c === '"') { if (body[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"' && field === '') q = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const URL_COLS = ['url', 'urls', 'top pages', 'page', 'pages', 'landing page', 'landing page + query string',
  'page path', 'page path + query string', 'page path and screen class', 'address', 'loc', 'path', 'from', 'source'];
const WEIGHT_COLS = ['clicks', 'sessions', 'views', 'users', 'total users', 'pageviews', 'impressions', 'backlinks', 'referring domains'];

function looksLikeUrl(s) { return /^(https?:\/\/|\/)/i.test(s.trim()); }

// Returns [{ raw, weight, weightName }]
function readUrlList(file, urlColumn) {
  const text = readText(file);
  const isCsv = /\.(csv|tsv)$/i.test(file) || /^[^\n]*[,\t][^\n]*\n/.test(text) && !looksLikeUrl(text.split('\n')[0]);
  if (!isCsv) {
    return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
      .map((l) => ({ raw: l.split(/\s+/)[0], weight: 0, weightName: '' }));
  }
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  let ui = urlColumn ? header.indexOf(urlColumn.toLowerCase()) : -1;
  if (urlColumn && ui < 0) fail(`${file}: no column "${urlColumn}" (columns: ${rows[0].join(', ')})`);
  if (ui < 0) for (const c of URL_COLS) { ui = header.indexOf(c); if (ui >= 0) break; }
  let startRow = 1;
  if (ui < 0) {
    // No header we know: use the first column whose first value looks like a URL or path.
    ui = rows[0].findIndex(looksLikeUrl);
    if (ui < 0) fail(`${file}: can't find the URL column (columns: ${rows[0].join(', ')}). Pass --url-column <name>.`);
    startRow = 0;
  }
  let wi = -1, weightName = '';
  if (startRow === 1) for (const c of WEIGHT_COLS) { wi = header.indexOf(c); if (wi >= 0) { weightName = c; break; } }
  const out = [];
  for (const r of rows.slice(startRow)) {
    const raw = (r[ui] || '').trim();
    if (!raw || !looksLikeUrl(raw) && !/^[\w-]/.test(raw)) continue;
    const w = wi >= 0 ? Number(String(r[wi] || '0').replace(/[,\s%]/g, '')) || 0 : 0;
    out.push({ raw, weight: w, weightName });
  }
  return out;
}

// Expected redirects: [{ from, to, status, regex }]
function readRedirects(file) {
  const rows = parseCsv(readText(file));
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const find = (names) => header.findIndex((h) => names.includes(h));
  let fi = find(['from', 'source', 'origin', 'old', 'old url', 'source url', 'from url']);
  let ti = find(['to', 'target', 'destination', 'new', 'new url', 'target url', 'to url']);
  const si = find(['status', 'code', 'type', 'statuscode', 'status code']);
  const ri = find(['regex', 'is regex']);
  let start = 1;
  if (fi < 0 || ti < 0) { fi = 0; ti = 1; start = looksLikeUrl(rows[0][0] || '') ? 0 : 1; }
  return rows.slice(start).map((r) => {
    const from = (r[fi] || '').trim(), to = (r[ti] || '').trim();
    const regexFlag = ri >= 0 && /^(1|true|yes)$/i.test((r[ri] || '').trim());
    const fromPath = from.replace(/^https?:\/\/[^/]+/i, '');
    const regex = regexFlag || /[()^$*]|\.\*|:\w+\*?|\\/.test(fromPath);
    return { from, to, status: si >= 0 ? (r[si] || '').trim() : '', regex };
  }).filter((x) => x.from);
}

// ---------------------------------------------------------------------------------------------
// URL helpers
// ---------------------------------------------------------------------------------------------

// Re-base any input (absolute URL of the old site, or a path) onto --base: keep path + query.
function rebase(raw, base) {
  let s = raw.trim();
  if (!s) return null;
  try {
    if (/^https?:\/\//i.test(s)) { const u = new URL(s); s = u.pathname + u.search; }
    else if (!s.startsWith('/')) s = '/' + s;
    const u = new URL(s, base);
    u.hash = '';
    return u.href;
  } catch { return null; }
}
function pathOf(href) { try { const u = new URL(href); return u.pathname + u.search; } catch { return href; } }
function sameish(a, b) {
  // Compare two URLs ignoring a trailing-slash difference and percent-encoding case.
  const n = (h) => { try { const u = new URL(h); return (u.origin + decodeURI(u.pathname).replace(/\/+$/, '') + u.search).toLowerCase(); } catch { return h; } };
  return n(a) === n(b);
}
// Next.js redirects() pass the request's query through to the destination (/?p=12 → /new/?p=12).
// Drop query params carried over unchanged from the source before comparing with the expected target.
function stripCarried(finalHref, sourceHref) {
  try {
    const f = new URL(finalHref), src = new URL(sourceHref);
    for (const [k, v] of src.searchParams) if (f.searchParams.get(k) === v) f.searchParams.delete(k);
    return f.href;
  } catch { return finalHref; }
}
function hasExtension(p) { return /\.[a-z0-9]{1,5}$/i.test(p.split('?')[0]); }

// ---------------------------------------------------------------------------------------------
// WordPress legacy pattern generator
// ---------------------------------------------------------------------------------------------

function loadExport(file) {
  if (!fs.existsSync(file)) fail(`--wp-patterns/--old-slugs need ${file} (export-wp.py output). Pass --wp-export <file>.`);
  try { return JSON.parse(readText(file)); } catch (e) { fail(`${file}: not valid JSON (${e.message})`); }
}

// Builds a post's WP permalink from permalink_structure. Returns { path, approx } or null.
function makePermalinker(exp) {
  const opts = exp.options || {};
  const structure = (opts.permalink_structure || '').trim();
  const posts = exp.posts || [];
  const byId = new Map(posts.map((p) => [Number(p.id), p]));
  const terms = exp.terms || [];
  const termById = new Map(terms.map((t) => [Number(t.termId), t]));
  const catOf = new Map();
  for (const r of exp.relationships || []) {
    if (r.taxonomy === 'category' && !catOf.has(Number(r.postId))) catOf.set(Number(r.postId), termById.get(Number(r.termId)));
  }
  const pageOnFront = Number(opts.page_on_front || 0);
  function pagePath(p, slug) {
    const parts = [slug ?? p.slug];
    let parent = Number(p.parent || 0), guard = 0;
    while (parent && guard++ < 20) { const pp = byId.get(parent); if (!pp) break; parts.unshift(pp.slug); parent = Number(pp.parent || 0); }
    return '/' + parts.join('/') + '/';
  }
  return function permalink(p, slugOverride) {
    const slug = slugOverride ?? p.slug;
    if (!slug) return null;
    if (p.type === 'page') {
      if (Number(p.id) === pageOnFront && slugOverride === undefined) return { path: '/', approx: false };
      return { path: pagePath(p, slug), approx: false };
    }
    if (p.type !== 'post') return { path: `/${p.type}/${slug}/`, approx: true }; // CPT rewrite slug unknown
    if (!structure) return { path: `/?p=${p.id}`, approx: false };
    const d = p.date ? new Date(p.date) : null;
    const pad = (n) => String(n).padStart(2, '0');
    let approx = false;
    let s = structure
      .replace('%year%', d ? String(d.getUTCFullYear()) : '0000')
      .replace('%monthnum%', d ? pad(d.getUTCMonth() + 1) : '00')
      .replace('%day%', d ? pad(d.getUTCDate()) : '00')
      .replace('%hour%', d ? pad(d.getUTCHours()) : '00')
      .replace('%minute%', d ? pad(d.getUTCMinutes()) : '00')
      .replace('%second%', d ? pad(d.getUTCSeconds()) : '00')
      .replace('%post_id%', String(p.id))
      .replace('%postname%', slug);
    if (s.includes('%category%')) { const c = catOf.get(Number(p.id)); s = s.replace('%category%', c?.slug || 'uncategorized'); }
    if (/%[a-z_]+%/.test(s)) { s = s.replace(/%[a-z_]+%/g, 'x'); approx = true; } // %author% etc.
    if (d) {
      // WP stores post_date in site time; the export has GMT, so a date token can be a day off near midnight.
      if (/%(day|hour|minute|second)%/.test(structure)) approx = true;
    }
    return { path: s.startsWith('/') ? s : '/' + s, approx };
  };
}

function wpPatterns(exp) {
  const out = [];
  const add = (p, kind, expect, extra = {}) => out.push({ raw: p, source: 'wp-pattern', kind, expect, weight: 0, ...extra });
  const opts = exp.options || {};
  const permalink = makePermalinker(exp);
  const published = (exp.posts || []).filter((p) => p.status === 'publish');
  const catBase = (opts.category_base || 'category').replace(/^\/+|\/+$/g, '') || 'category';
  const tagBase = (opts.tag_base || 'tag').replace(/^\/+|\/+$/g, '') || 'tag';
  const structure = (opts.permalink_structure || '').trim();

  for (const p of published) {
    const pl = permalink(p);
    const target = pl && !pl.approx && !pl.path.startsWith('/?') ? pl.path : null;
    // The id URL must end where the WP permalink ends on the new site (targetVia).
    if (p.type === 'page') add(`/?page_id=${p.id}`, 'wp-page-id', target ? 'target' : 'resolve', { target, targetVia: true, note: `page "${p.slug}"` });
    else add(`/?p=${p.id}`, 'wp-post-id', target ? 'target' : 'resolve', { target, targetVia: true, note: `${p.type} "${p.slug}"` });
    if (pl && !pl.path.startsWith('/?')) {
      add(pl.path, pl.approx ? 'wp-permalink-approx' : 'wp-permalink', pl.approx ? 'any' : 'resolve',
        { note: pl.approx ? 'rebuilt from permalink_structure; check by hand' : 'WP permalink' });
      if (structure && !structure.startsWith('/index.php') && pl.path !== '/') add('/index.php' + pl.path, 'wp-index-php', 'any', { note: 'PATHINFO permalink' });
    }
  }
  const firstPost = published.find((p) => p.type === 'post');
  if (firstPost) { const pl = permalink(firstPost); if (pl && !pl.path.startsWith('/?')) add(pl.path + 'feed/', 'wp-feed', 'any', { note: 'per-post comment feed' }); }
  add('/feed/', 'wp-feed', 'resolve', { note: 'main RSS feed: keep it, or redirect to the new feed; subscribers and aggregators use it' });
  add('/comments/feed/', 'wp-feed', 'any', {});
  add('/?feed=rss2', 'wp-feed', 'any', {});

  for (const t of exp.terms || []) {
    if (t.taxonomy === 'category') {
      add(`/${catBase}/${t.slug}/`, t.slug === 'uncategorized' ? 'wp-uncategorized' : 'wp-category',
        t.slug === 'uncategorized' ? 'any' : (Number(t.count) > 0 ? 'resolve' : 'any'),
        { note: `${t.count ?? '?'} posts` });
    } else if (t.taxonomy === 'post_tag') {
      add(`/${tagBase}/${t.slug}/`, 'wp-tag', 'any', { note: `${t.count ?? '?'} posts; tag archives are often dropped (410/redirect)` });
    }
  }
  add('/?cat=1', 'wp-query-archive', 'any', {});
  add('/?author=1', 'wp-author', 'any', { note: 'author enumeration URL' });
  add('/?s=test', 'wp-search', 'any', { note: 'WP search URL' });
  add('/page/2/', 'wp-paged', 'any', {});

  const months = new Set();
  for (const p of published) if (p.type === 'post' && p.date) months.add(p.date.slice(0, 7));
  for (const ym of [...months].sort().slice(-3)) {
    const [y, m] = ym.split('-');
    add(`/${y}/${m}/`, 'wp-date-archive', 'any', {});
  }
  if (months.size) add(`/${[...months].sort().pop().slice(0, 4)}/`, 'wp-date-archive', 'any', {});

  // Media: every attachment file is a URL that may have backlinks or image-search traffic.
  for (const at of exp.attachments || []) {
    if (!at.file) continue;
    add(`/wp-content/uploads/${at.file}`, 'wp-upload', 'resolve', { note: at.mime || '' });
    add(`/?attachment_id=${at.id}`, 'wp-attachment', 'any', {});
  }
  for (const s of ['/sitemap_index.xml', '/wp-sitemap.xml', '/sitemap.xml', '/post-sitemap.xml', '/page-sitemap.xml']) {
    add(s, 'wp-sitemap', s === '/sitemap.xml' || s === '/sitemap_index.xml' ? 'resolve' : 'any', {});
  }
  for (const s of ['/wp-admin/', '/wp-login.php', '/xmlrpc.php', '/wp-json/']) add(s, 'wp-admin', 'any', { note: 'should not serve anything useful' });
  return out;
}

function oldSlugRows(file, exp) {
  const permalink = makePermalinker(exp);
  const byId = new Map((exp.posts || []).map((p) => [Number(p.id), p]));
  const rows = parseCsv(readText(file));
  const header = (rows[0] || []).map((h) => h.trim().toLowerCase());
  const hasHeader = header.includes('post_id') || header.includes('old_slug') || header.includes('meta_value');
  const ii = hasHeader ? Math.max(header.indexOf('post_id'), 0) : 0;
  const si = hasHeader ? (header.indexOf('old_slug') >= 0 ? header.indexOf('old_slug') : header.indexOf('meta_value')) : 1;
  const out = [];
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const id = Number((r[ii] || '').trim()), old = (r[si] || '').trim();
    const p = byId.get(id);
    if (!p || !old || p.status !== 'publish') continue;
    const from = permalink(p, old), to = permalink(p);
    if (!from || !to || from.path === to.path) continue;
    out.push({ raw: from.path, source: 'old-slug', kind: 'wp-old-slug', expect: from.approx ? 'resolve' : 'target',
      target: to.approx ? null : to.path, targetVia: true, weight: 0, note: `old slug of ${p.type} ${id}` });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------------------------

async function fetchHop(url, args, withBody) {
  const u = new URL(url);
  const headers = { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };
  if (u.origin === args.base) Object.assign(headers, args.headers); // extra headers: own origin only
  const res = await fetch(url, { method: 'GET', redirect: 'manual', headers, signal: AbortSignal.timeout(args.timeout) });
  let body = '';
  if (withBody && res.status === 200 && /html/i.test(res.headers.get('content-type') || '')) {
    body = (await res.text()).slice(0, 512 * 1024);
  } else {
    try { await res.body?.cancel(); } catch { /* ignore */ }
  }
  return { status: res.status, location: res.headers.get('location'), server: res.headers.get('server') || '', robots: res.headers.get('x-robots-tag') || '', body };
}

async function follow(url, args, withBody = false) {
  const chain = [];
  const seen = new Set();
  let cur = url, error = null, loop = false, offsite = false, stoppedAt = null;
  for (let i = 0; i <= args.maxHops; i++) {
    if (seen.has(cur)) { loop = true; break; }
    seen.add(cur);
    let r;
    try { r = await fetchHop(cur, args, withBody); }
    catch (e) { error = e.name === 'TimeoutError' ? `timeout after ${args.timeout} ms` : String(e.cause?.code || e.message || e); break; }
    chain.push({ url: cur, status: r.status, location: r.location || undefined });
    if (r.status >= 300 && r.status < 400 && r.status !== 304) {
      if (!r.location) { error = `${r.status} without a Location header`; break; }
      let next;
      try { next = new URL(r.location, cur); next.hash = ''; next = next.href; } catch { error = `bad Location: ${r.location}`; break; }
      chain[chain.length - 1].location = next;
      const nu = new URL(next);
      if (nu.origin !== args.base && !args.followHosts.includes(nu.host.toLowerCase())) {
        offsite = true; stoppedAt = next; break;
      }
      if (i === args.maxHops) { stoppedAt = next; error = `more than ${args.maxHops} hops`; break; }
      cur = next;
      continue;
    }
    chain[chain.length - 1].robots = r.robots || undefined;
    chain[chain.length - 1].server = r.server;
    chain[chain.length - 1].body = r.body;
    break;
  }
  const last = chain[chain.length - 1];
  const hops = chain.filter((h) => h.status >= 300 && h.status < 400).length;
  const finalUrl = offsite || error && stoppedAt ? stoppedAt : last?.url;
  const finalStatus = offsite ? null : (loop || error ? null : last?.status ?? null);
  return { chain, hops, loop, offsite, error, finalUrl, finalStatus };
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0, done = 0;
  const tick = () => { if (process.stderr.isTTY && (++done % 25 === 0 || done === items.length)) process.stderr.write(`\r  ${done}/${items.length}`); };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); tick(); }
  }));
  if (process.stderr.isTTY && items.length) process.stderr.write('\n');
  return out;
}

// ---------------------------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------------------------

function canonicalIn(body) {
  if (!body) return null;
  for (const m of body.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (/\brel\s*=\s*["']?canonical\b/i.test(tag)) { const h = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag); if (h) return h[1]; }
  }
  return null;
}

// Returns a list of issues [{ code, severity, message }]
// finals: Map(url → final URL that answered 200), used for targetVia ("end where the WP permalink ends").
function classify(item, r, base, finals) {
  const issues = [];
  const push = (code, severity, message) => issues.push({ code, severity, message });
  const important = item.weight > 0 || item.source === 'gsc-top';
  const statuses = r.chain.map((h) => h.status);
  const temp = statuses.filter((s) => TEMPORARY.has(s));
  const sourcePath = pathOf(item.url);
  const isVariant = item.kind?.startsWith('variant-');

  if (r.error && !r.chain.length) { push('error', 'high', `request failed: ${r.error}`); return issues; }
  if (r.loop) { push('loop', important ? 'blocker' : 'high', 'redirect loop'); return issues; }
  if (r.error) push('error', r.hops > 1 ? 'high' : 'medium', r.error);

  if (r.hops > 1) push('chain', isVariant ? 'medium' : 'high', `${r.hops} hops; collapse to one hop straight to the final URL`);
  if (temp.length) push('temporary', isVariant ? 'low' : 'medium', `temporary redirect (${temp.join(', ')}) for a moved page; use permanent (301/308)`);
  if (r.offsite) {
    push('off-site', 'info', `leaves the site: ${r.finalUrl} (not followed; add --follow-host to follow)`);
    return issues;
  }
  const fs_ = r.finalStatus;
  if (fs_ === 404 || fs_ === 410) {
    if (item.kind === 'variant-case') { /* a 404 for an upper-case variant is fine */ }
    else if (item.expect === 'any' || isVariant) push(fs_ === 410 ? 'gone' : 'not-found', isVariant ? 'low' : 'info', `${fs_}${fs_ === 410 ? ' (gone: fine if deliberate)' : ''}`);
    else if (item.source === 'gsc-404') push('not-found', 'medium', `still ${fs_}; Search Console already reported it. Redirect it if it has links or traffic, otherwise let it go (410 is fine)`);
    else push('not-found', important ? 'blocker' : 'high', `${fs_}${important ? ` (has ${item.weightName || 'traffic'}: ${item.weight})` : ''}`);
  } else if (fs_ >= 500) {
    push('server-error', important ? 'blocker' : 'high', `server error ${fs_}`);
  } else if (fs_ === 401 || fs_ === 403) {
    push('forbidden', item.expect === 'any' ? 'info' : 'high', `${fs_}`);
  } else if (fs_ && fs_ !== 200 && !(fs_ >= 300 && fs_ < 400)) {
    push('unexpected-status', 'medium', `final status ${fs_}`);
  }

  const final = r.finalUrl ? new URL(r.finalUrl) : null;
  if (fs_ === 200 && final) {
    if (r.hops >= 1 && final.pathname === '/' && !final.search && new URL(item.url).pathname !== '/' && !isVariant) {
      push('to-home', item.kind === 'wp-admin' ? 'info' : 'medium', 'redirects to the home page; search engines treat this as a soft 404. Point it at the closest matching page, or let it 404/410');
    }
    const src = new URL(item.url);
    const wpQuery = ['p', 'page_id', 'attachment_id', 'cat', 'author', 'feed'].find((k) => src.searchParams.has(k));
    const targetIsHome = item.target && new URL(wantedFinal(item, base, finals)).pathname === '/';
    if (r.hops === 0 && wpQuery && targetIsHome) {
      // e.g. ?page_id=<front page>: the home page answering is correct.
    } else if (r.hops === 0 && wpQuery && item.expect !== 'any') {
      push('query-ignored', 'high', `?${wpQuery}= is ignored: ${src.pathname} answers 200 with the wrong content. Add a redirect with a query condition (next.config redirects() "has")`);
    } else if (r.hops === 0 && wpQuery) {
      push('query-ignored', 'low', `?${wpQuery}= is ignored (${src.pathname} answers 200); a 404 or a redirect is cleaner`);
    }
    if (item.expect === 'target' && item.target && !(targetIsHome && final.pathname === '/')) {
      const want = wantedFinal(item, base, finals);
      if (!sameish(stripCarried(r.finalUrl, item.url), want)) push('wrong-target', 'high', `lands on ${pathOf(r.finalUrl)}, expected ${pathOf(want)}`);
    }
    if (item.kind === 'wp-admin' || item.kind === 'wp-search' || item.kind === 'wp-author') {
      if (!issues.length) push('serves-200', 'info', 'answers 200; check that it is not a duplicate of another page');
    }
    if (isVariant) {
      const canon = canonicalIn(r.chain[r.chain.length - 1].body);
      const canonical = item.canonical;
      if (r.hops === 0) {
        if (canon && new URL(canon, base).href === canonical) {
          push('duplicate-variant', 'low', `${item.kind === 'variant-slash' ? 'slash' : 'case'} variant answers 200, but its canonical tag points at ${pathOf(canonical)}`);
        } else {
          push('duplicate-variant', 'medium', `${item.kind === 'variant-slash' ? 'slash' : 'case'} variant answers 200 with no redirect${canon ? ` (canonical: ${canon})` : ' and no canonical tag'}: duplicate URL. Redirect it to ${pathOf(canonical)}`);
        }
      } else if (!sameish(r.finalUrl, canonical)) {
        push('variant-elsewhere', 'medium', `variant redirects to ${pathOf(r.finalUrl)}, not ${pathOf(canonical)}`);
      }
    }
  }
  if (r.chain.length && item.expect === 'target' && item.target && fs_ !== 200 && !issues.some((x) => x.code === 'not-found' || x.code === 'server-error')) {
    const want = wantedFinal(item, base, finals);
    if (!r.finalUrl || !sameish(stripCarried(r.finalUrl, item.url), want)) push('wrong-target', 'high', `expected ${pathOf(want)}`);
  }
  if (item.source === 'redirects' && r.hops === 0 && fs_ === 200 && item.target && !sameish(item.url, new URL(item.target, base).href)) {
    if (!issues.some((x) => x.code === 'wrong-target')) push('missing-redirect', 'high', `expected a redirect to ${item.target}; the old URL answers 200 itself`);
  }
  if (sourcePath !== '/' && fs_ === 200 && r.chain.at(-1)?.robots && /noindex/i.test(r.chain.at(-1).robots) && item.expect !== 'any' && !isVariant) {
    push('noindex', important ? 'high' : 'low', `final page sends X-Robots-Tag: ${r.chain.at(-1).robots}`);
  }
  return issues;
}

function wantedFinal(item, base, finals) {
  const t = new URL(item.target, base).href;
  return item.targetVia ? (finals.get(t) || t) : t;
}

function worst(issues) {
  let w = 'ok';
  for (const i of issues) if (w === 'ok' || SEVERITIES.indexOf(i.severity) < SEVERITIES.indexOf(w)) w = i.severity;
  return w;
}

// Vercel Deployment Protection answers 401/403 from Vercel or redirects to a Vercel login page.
function loginWall(r) {
  const h = r.chain[0];
  if (!h) return false;
  if ((h.status === 401 || h.status === 403) && /vercel/i.test(h.server || '')) return true;
  return r.chain.some((x) => x.location && /^https:\/\/(vercel\.com|[^/]*\.vercel\.com)\/(sso-api|login|sso)/i.test(x.location));
}

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.ignoreHttps) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

  // Gather inputs. Later duplicates merge into the first (keeping the strictest expectation + max weight).
  const items = new Map();
  const inputs = [];
  const skipped = [];
  const rank = { target: 3, resolve: 2, any: 1 };
  const addItem = (it) => {
    const url = rebase(it.raw, args.base);
    if (!url) { skipped.push({ raw: it.raw, reason: 'not a URL or path' }); return; }
    const prev = items.get(url);
    if (!prev) { items.set(url, { url, source: it.source, sources: [it.source], kind: it.kind || '', expect: it.expect || 'resolve', target: it.target || null, targetVia: !!it.targetVia, weight: it.weight || 0, weightName: it.weightName || '', note: it.note || '' }); return; }
    if (!prev.sources.includes(it.source)) prev.sources.push(it.source);
    if ((rank[it.expect] || 0) > (rank[prev.expect] || 0)) { prev.expect = it.expect; prev.target = it.target || prev.target; prev.targetVia = !!it.targetVia; prev.kind = it.kind || prev.kind; }
    if ((it.weight || 0) > prev.weight) { prev.weight = it.weight; prev.weightName = it.weightName; }
    if (it.source === 'gsc-top' && prev.source !== 'gsc-top') prev.source = 'gsc-top';
  };

  for (const f of args.urls) {
    const list = readUrlList(f, args.urlColumn);
    inputs.push({ file: f, kind: 'urls', count: list.length });
    for (const x of list) addItem({ ...x, source: 'urls', expect: 'resolve' });
  }
  for (const f of args.gsc) {
    const list = readUrlList(f, args.urlColumn);
    const text = readText(f).split(/\r?\n/)[0].toLowerCase();
    const is404 = /last crawled/.test(text) || /404|not.?found/i.test(path.basename(f));
    inputs.push({ file: f, kind: is404 ? 'gsc-404' : 'gsc-top', count: list.length });
    for (const x of list) addItem({ ...x, source: is404 ? 'gsc-404' : 'gsc-top', expect: is404 ? 'any' : 'resolve', weightName: x.weightName || 'clicks' });
  }
  const regexRules = [];
  for (const f of args.redirects) {
    const list = readRedirects(f);
    inputs.push({ file: f, kind: 'redirects', count: list.length });
    for (const r of list) {
      if (r.regex) { regexRules.push(r); continue; }
      const to = /^https?:\/\//i.test(r.to) ? r.to : (r.to ? (r.to.startsWith('/') ? r.to : '/' + r.to) : '');
      const gone = /^(404|410)$/.test(r.status) || !to;
      addItem({ raw: r.from, source: 'redirects', kind: 'expected-redirect', expect: gone ? 'any' : 'target', target: gone ? null : to, note: gone ? `planned ${r.status || 'no target'}` : '' });
    }
  }
  let exp = null;
  if (args.wpPatterns || args.oldSlugs.length) exp = loadExport(args.wpExport);
  if (args.wpPatterns) {
    const list = wpPatterns(exp);
    inputs.push({ file: args.wpExport, kind: 'wp-patterns', count: list.length });
    for (const x of list) addItem(x);
  }
  for (const f of args.oldSlugs) {
    const list = oldSlugRows(f, exp);
    inputs.push({ file: f, kind: 'old-slugs', count: list.length });
    for (const x of list) addItem(x);
  }

  let list = [...items.values()];
  if (list.length > args.max) {
    list.sort((a, b) => (rank[b.expect] - rank[a.expect]) || (b.weight - a.weight));
    log(`redirect-audit: ${list.length} URLs, testing the first ${args.max} (raise --max to test all)`);
    list = list.slice(0, args.max);
  }

  if (args.listOnly) {
    for (const it of list) process.stdout.write(`${pathOf(it.url)}\t${it.sources.join('+')}\t${it.expect}${it.target ? ` -> ${it.target}` : ''}${it.kind ? `\t${it.kind}` : ''}\n`);
    log(`redirect-audit: ${list.length} URLs (list only, nothing requested)`);
    return 0;
  }

  // Reachability + login wall check on the home page first.
  const home = await follow(args.base + '/', args);
  if (home.error && !home.chain.length) fail(`${args.base} is not reachable: ${home.error}${/CERT|SELF_SIGNED|certificate/i.test(home.error) ? ' (self-signed certificate? add --ignore-https-errors)' : ''}`);
  if (loginWall(home)) {
    const sent = 'x-vercel-protection-bypass' in args.headers;
    fail(`${args.base} is behind Vercel Deployment Protection. Auditing it would test the login page, not the site.
${sent ? 'The bypass header was sent but not accepted: check the secret belongs to THIS project.\n' : ''}Fix one of:
  1. Vercel → Project → Settings → Deployment Protection → Protection Bypass for Automation → create a secret.
     Store it with secrets.py put VERCEL_AUTOMATION_BYPASS_SECRET, then rerun under
     secrets.py run -- node redirect-audit.mjs --base ${args.base} ...   (sent to this origin only)
  2. Or audit a local production build (next build && next start) or the production domain.`);
  }

  log(`redirect-audit: testing ${list.length} URLs against ${args.base}${args.headerNames.length ? ` (headers: ${args.headerNames.map((h) => h.split(' ')[0]).join(', ')})` : ''}`);
  const results = await pool(list, args.concurrency, async (it) => ({ item: it, r: await follow(it.url, args) }));

  // Variants of pages that answer 200 directly.
  let variantResults = [];
  if (args.variants) {
    const pages = results.filter(({ item, r }) => r.finalStatus === 200 && r.hops === 0 && !r.offsite
      && !hasExtension(new URL(item.url).pathname) && !new URL(item.url).search && new URL(item.url).pathname !== '/');
    pages.sort((a, b) => b.item.weight - a.item.weight);
    const vItems = [];
    const known = new Set(items.keys());
    for (const { item } of pages.slice(0, args.maxVariants)) {
      const u = new URL(item.url);
      const p = u.pathname;
      const slash = p.endsWith('/') ? p.replace(/\/+$/, '') : p + '/';
      if (slash && slash !== p) {
        const href = new URL(slash, args.base).href;
        if (!known.has(href)) vItems.push({ url: href, source: 'variant', sources: ['variant'], kind: 'variant-slash', expect: 'any', canonical: item.url, weight: 0, weightName: '' });
      }
      const upper = p.replace(/\/([^/])/, (m, c) => '/' + c.toUpperCase()); // first letter of the first segment
      const upper2 = upper === p ? p.toUpperCase() : upper;
      if (upper2 !== p) {
        const href = new URL(upper2, args.base).href;
        if (!known.has(href)) vItems.push({ url: href, source: 'variant', sources: ['variant'], kind: 'variant-case', expect: 'any', canonical: item.url, weight: 0, weightName: '' });
      }
    }
    variantResults = await pool(vItems, args.concurrency, async (it) => ({ item: it, r: await follow(it.url, args, true) }));
  }

  // Crawl (IA checks).
  let crawl = null;
  if (args.crawl) {
    log(`redirect-audit: crawling ${args.base}/ (max ${args.crawlMax} pages)`);
    crawl = await crawlSite(args);
    const reached = new Set(crawl.pages.map((p) => p.url));
    crawl.orphans = results.filter(({ item, r }) => r.finalStatus === 200 && r.hops === 0 && !r.offsite
      && !hasExtension(new URL(item.url).pathname) && !new URL(item.url).search && !reached.has(pathOf(item.url)))
      .map(({ item }) => ({ url: pathOf(item.url), weight: item.weight || undefined }));
  }

  // Classify + build report rows.
  const finals = new Map();
  for (const { item, r } of results) if (r.finalStatus === 200 && r.finalUrl) finals.set(item.url, r.finalUrl);
  const rows = [...results, ...variantResults].map(({ item, r }) => {
    const issues = classify(item, r, args.base, finals);
    return {
      url: pathOf(item.url), sources: item.sources, kind: item.kind || undefined, expect: item.expect,
      target: item.target || undefined,
      expected: item.target ? pathOrUrl(wantedFinal(item, args.base, finals), args.base) : undefined,
      canonical: item.canonical ? pathOf(item.canonical) : undefined,
      weight: item.weight || undefined, weightName: item.weight ? item.weightName : undefined, note: item.note || undefined,
      status: r.chain[0]?.status ?? null, finalStatus: r.finalStatus, finalUrl: r.finalUrl ? (new URL(r.finalUrl).origin === args.base ? pathOf(r.finalUrl) : r.finalUrl) : null,
      hops: r.hops, chain: r.chain.map((h) => ({ url: new URL(h.url).origin === args.base ? pathOf(h.url) : h.url, status: h.status, ...(h.location ? { location: new URL(h.location).origin === args.base ? pathOf(h.location) : h.location } : {}) })),
      loop: r.loop || undefined, offsite: r.offsite || undefined, error: r.error || undefined,
      severity: worst(issues), issues,
    };
  });
  rows.sort((a, b) => sevRank(a.severity) - sevRank(b.severity) || (b.weight || 0) - (a.weight || 0) || a.url.localeCompare(b.url));

  const counts = Object.fromEntries([...SEVERITIES, 'ok'].map((s) => [s, rows.filter((r) => r.severity === s).length]));
  const byCode = {};
  for (const r of rows) for (const i of r.issues) byCode[i.code] = (byCode[i.code] || 0) + 1;
  const date = new Date().toISOString().slice(0, 10);
  const report = {
    tool: 'wp2next redirect-audit', version: TOOL_VERSION, date: new Date().toISOString(), base: args.base,
    headersSent: args.headerNames.map((h) => h.split(' ')[0]),
    inputs, skipped: skipped.slice(0, 50), regexRules: regexRules.map((r) => ({ from: r.from, to: r.to, status: r.status })),
    counts, byCode, tested: results.length, variantsTested: variantResults.length,
    crawl,
    pass: counts.blocker === 0 && counts.high === 0 && !(crawl && crawl.brokenLinks.length),
    rows,
  };

  fs.mkdirSync(args.out, { recursive: true });
  const stem = path.join(args.out, `redirect-audit-${date}${args.label ? '-' + args.label : ''}`);
  fs.writeFileSync(stem + '.json', JSON.stringify(report, null, 2) + '\n');
  if (!args.jsonOnly) {
    fs.writeFileSync(stem + '.md', markdown(report));
    fs.writeFileSync(path.join(args.out, `redirects-${date}${args.label ? '-' + args.label : ''}-draft.csv`), draftCsv(rows));
  }
  log(`redirect-audit: ${rows.length} checked: ${SEVERITIES.map((s) => `${counts[s]} ${s}`).join(', ')}, ${counts.ok} ok${crawl ? `; crawl: ${crawl.pages.length} pages, ${crawl.brokenLinks.length} broken internal links` : ''}`);
  log(`redirect-audit: wrote ${stem}.json${args.jsonOnly ? '' : `, ${stem}.md and the draft CSV`}`);
  return report.pass ? 0 : 2;
}

function pathOrUrl(href, base) { try { return new URL(href).origin === base ? pathOf(href) : href; } catch { return href; } }
// ---------------------------------------------------------------------------------------------
// Crawl
// ---------------------------------------------------------------------------------------------

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)));
}
function linksIn(html) {
  const out = [];
  for (const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) out.push(decodeEntities(m[1] ?? m[2] ?? m[3] ?? ''));
  return out;
}
function pageFacts(html) {
  const title = decodeEntities((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '').replace(/\s+/g, ' ').trim());
  const h1 = (html.match(/<h1\b/gi) || []).length;
  const main = /<main\b[\s\S]*?<\/main>/i.exec(html)?.[0] || /<body\b[\s\S]*<\/body>/i.exec(html)?.[0] || html;
  const text = main.replace(/<(script|style|noscript|svg|nav|header|footer|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  const words = decodeEntities(text).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const navHtml = [...html.matchAll(/<(nav|header)\b[\s\S]*?<\/\1>/gi)].map((m) => m[0]).join(' ');
  return { title, h1, words, nav: linksIn(navHtml) };
}

async function crawlSite(args) {
  const start = args.base + '/';
  const depth = new Map([[start, 0]]);
  const inlinks = new Map();
  const queue = [start];
  const pages = [], brokenLinks = [], linksToRedirects = [];
  const status = new Map();
  let navLinks = [];
  const linkTargets = new Map(); // target → Set(from)
  const skip = (p) => args.crawlSkip.some((x) => p.startsWith(x));
  while (queue.length && pages.length < args.crawlMax) {
    const batch = queue.splice(0, args.concurrency);
    const got = await Promise.all(batch.map(async (u) => ({ u, r: await follow(u, args, true) })));
    for (const { u, r } of got) {
      const last = r.chain[r.chain.length - 1];
      status.set(u, { status: r.finalStatus, hops: r.hops, final: r.finalUrl });
      if (r.hops > 0 || r.finalStatus !== 200 || !last?.body) continue;
      const facts = pageFacts(last.body);
      if (u === start) navLinks = facts.nav;
      pages.push({ url: pathOf(u), depth: depth.get(u), title: facts.title, h1: facts.h1, words: facts.words, robots: last.robots || undefined });
      for (const raw of linksIn(last.body)) {
        let t;
        try { t = new URL(raw, u); } catch { continue; }
        if (t.origin !== args.base || !/^https?:$/.test(t.protocol)) continue;
        t.hash = ''; t.search = '';
        if (hasExtension(t.pathname) || skip(t.pathname)) continue;
        const href = t.href;
        if (href === u) continue; // self links don't count
        if (!linkTargets.has(href)) linkTargets.set(href, new Set());
        linkTargets.get(href).add(pathOf(u));
        if (!depth.has(href)) { depth.set(href, depth.get(u) + 1); queue.push(href); }
      }
    }
  }
  for (const [t, froms] of linkTargets) {
    inlinks.set(pathOf(t), froms.size);
    const st = status.get(t);
    if (!st) continue;
    const sample = [...froms].slice(0, 5);
    if (st.status === 404 || st.status === 410 || (st.status && st.status >= 500)) brokenLinks.push({ to: pathOf(t), status: st.status, from: sample, fromCount: froms.size });
    else if (st.hops > 0) linksToRedirects.push({ to: pathOf(t), final: st.final ? pathOrUrl(st.final, args.base) : null, hops: st.hops, from: sample, fromCount: froms.size });
  }
  for (const p of pages) p.inlinks = inlinks.get(p.url) || 0;
  const titles = new Map();
  for (const p of pages) if (p.title) titles.set(p.title, [...(titles.get(p.title) || []), p.url]);
  const nav = [...new Set(navLinks.map((h) => { try { const t = new URL(h, start); return t.origin === args.base ? t.pathname : null; } catch { return null; } }).filter(Boolean))];
  return {
    pages: pages.sort((a, b) => a.depth - b.depth || a.url.localeCompare(b.url)),
    truncated: queue.length > 0,
    deep: pages.filter((p) => p.depth > 3).map((p) => p.url),
    thin: pages.filter((p) => p.words < 150 && p.url !== '/').map((p) => ({ url: p.url, words: p.words })),
    duplicateTitles: [...titles].filter(([, urls]) => urls.length > 1).map(([title, urls]) => ({ title, urls })),
    h1Problems: pages.filter((p) => p.h1 !== 1).map((p) => ({ url: p.url, h1: p.h1 })),
    nav, brokenLinks, linksToRedirects, orphans: [],
  };
}

function crawlMarkdown(c) {
  const L = ['', '## Site structure (crawl)', ''];
  const byDepth = {};
  for (const p of c.pages) byDepth[p.depth] = (byDepth[p.depth] || 0) + 1;
  L.push(`Crawled ${c.pages.length} pages from the home page${c.truncated ? ' (stopped at --crawl-max; raise it to crawl everything)' : ''}.`, '');
  L.push('| Clicks from home | Pages |', '|---|---|');
  for (const [d, n] of Object.entries(byDepth)) L.push(`| ${d} | ${n} |`);
  const list = (title, items, fmt) => {
    L.push('', `### ${title} (${items.length})`, '');
    if (!items.length) { L.push('None.'); return; }
    for (const x of items.slice(0, 100)) L.push(`- ${fmt(x)}`);
    if (items.length > 100) L.push(`- … ${items.length - 100} more in the JSON report`);
  };
  list('Broken internal links (high)', c.brokenLinks, (x) => `\`${mdEsc(x.to)}\` (${x.status}) linked from ${x.fromCount} page(s), e.g. ${x.from.map((f) => `\`${mdEsc(f)}\``).join(', ')}`);
  list('Internal links that go through a redirect (update the link)', c.linksToRedirects, (x) => `\`${mdEsc(x.to)}\` → \`${mdEsc(x.final)}\` (${x.hops} hop${x.hops > 1 ? 's' : ''}) from ${x.fromCount} page(s)`);
  list('Orphans: in the URL inputs but not linked from any crawled page', c.orphans, (x) => `\`${mdEsc(x.url)}\`${x.weight ? ` (${x.weight})` : ''}`);
  list('Deeper than 3 clicks', c.deep, (x) => `\`${mdEsc(x)}\``);
  list('Thin pages (under 150 words in the main content; merge or improve candidates)', c.thin, (x) => `\`${mdEsc(x.url)}\` (${x.words} words)`);
  list('Duplicate titles', c.duplicateTitles, (x) => `"${mdEsc(x.title)}": ${x.urls.map((u) => `\`${mdEsc(u)}\``).join(', ')}`);
  list('Pages without exactly one H1', c.h1Problems, (x) => `\`${mdEsc(x.url)}\` (${x.h1})`);
  L.push('', `Main navigation links (home page \`<nav>\`/\`<header>\`): ${c.nav.map((n) => `\`${mdEsc(n)}\``).join(', ') || 'none found'}`);
  return L;
}

function sevRank(s) { const i = SEVERITIES.indexOf(s); return i < 0 ? SEVERITIES.length : i; }
function mdEsc(s) { return String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }
function chainText(r) {
  if (!r.chain.length) return r.error || '';
  return r.chain.map((h) => `${h.status}`).join(' → ') + (r.loop ? ' → (loop)' : '') + (r.offsite ? ' → (off-site)' : '');
}

function markdown(rep) {
  const L = [];
  L.push(`# Redirect audit (${rep.date.slice(0, 10)})`, '');
  L.push(`Base: ${rep.base}  `, `Tool: ${rep.tool} ${rep.version}  `);
  if (rep.headersSent.length) L.push(`Extra headers sent to the base origin (values not shown): ${rep.headersSent.join(', ')}  `);
  L.push(`Result: **${rep.pass ? 'PASS' : 'FAIL'}** (pass = no blocker or high findings${rep.crawl ? ' and no broken internal links' : ''})`, '');
  L.push('| Severity | Count |', '|---|---|');
  for (const s of [...SEVERITIES, 'ok']) L.push(`| ${s} | ${rep.counts[s]} |`);
  L.push('', `Tested ${rep.tested} URLs and ${rep.variantsTested} slash/case variants.`, '');
  L.push('## Inputs', '', '| Input | Kind | URLs |', '|---|---|---|');
  for (const i of rep.inputs) L.push(`| ${mdEsc(i.file)} | ${i.kind} | ${i.count} |`);
  if (rep.skipped.length) L.push('', `Skipped ${rep.skipped.length} lines that were not URLs or paths.`);
  if (rep.regexRules.length) {
    L.push('', '### Pattern rules (not tested; check by hand)', '', '| From | To | Status |', '|---|---|---|');
    for (const r of rep.regexRules) L.push(`| \`${mdEsc(r.from)}\` | \`${mdEsc(r.to)}\` | ${mdEsc(r.status)} |`);
  }
  if (rep.crawl) L.push(...crawlMarkdown(rep.crawl));
  if (Object.keys(rep.byCode).length) {
    L.push('', '## Findings by type', '', '| Code | Count | Meaning |', '|---|---|---|');
    const meaning = {
      chain: 'more than one hop', loop: 'redirect loop', temporary: '302/303/307 used for a moved page',
      'not-found': '404', gone: '410', 'server-error': '5xx', error: 'request failed or too many hops', 'off-site': 'redirects to another site',
      'to-home': 'redirect to the home page (soft 404)', 'query-ignored': 'WordPress ?p=/?page_id= query ignored, page answers 200',
      'wrong-target': 'lands somewhere other than expected', 'missing-redirect': 'expected redirect is missing',
      'duplicate-variant': 'slash or case variant answers 200 (duplicate URL)', 'variant-elsewhere': 'variant redirects to a different page',
      forbidden: '401/403', 'unexpected-status': 'other final status', noindex: 'final page is noindex', 'serves-200': 'admin/search URL answers 200',
    };
    for (const [c, n] of Object.entries(rep.byCode).sort((a, b) => b[1] - a[1])) L.push(`| ${c} | ${n} | ${meaning[c] || ''} |`);
  }
  for (const sev of SEVERITIES) {
    const rows = rep.rows.filter((r) => r.severity === sev);
    if (!rows.length) continue;
    L.push('', `## ${sev[0].toUpperCase() + sev.slice(1)} (${rows.length})`, '');
    L.push('| URL | From | Weight | Chain | Final | Issues |', '|---|---|---|---|---|---|');
    const shown = sev === 'info' || sev === 'low' ? rows.slice(0, 100) : rows;
    for (const r of shown) {
      L.push(`| \`${mdEsc(r.url)}\` | ${mdEsc(r.sources.join('+'))}${r.kind ? ` (${r.kind})` : ''} | ${r.weight ? `${r.weight} ${r.weightName || ''}` : ''} | ${mdEsc(chainText(r))} | ${mdEsc(r.finalUrl ?? '')} | ${mdEsc(r.issues.map((i) => `${i.code}: ${i.message}`).join('; '))} |`);
    }
    if (shown.length < rows.length) L.push('', `… ${rows.length - shown.length} more in the JSON report.`);
  }
  L.push('', '## How to read this', '',
    '- Every old URL should answer 200, or reach a 200 in exactly one permanent hop (301 or 308; Next.js `permanent: true` sends 308).',
    '- Pages with search clicks or backlinks must never 404 (those rows are **blocker**).',
    '- `redirects-<date>-draft.csv` lists rows that need a decision: fill in or check `to`, then add the approved rows to `next.config.ts` `redirects()` and run this audit again.',
    '- 404 or 410 on WordPress leftovers (author, tag, date archives, admin URLs) is fine when it is a deliberate choice.', '');
  return L.join('\n');
}

function csvCell(s) { const v = String(s ?? ''); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }
function draftCsv(rows) {
  const out = [['from', 'to', 'status', 'reason', 'risk'].join(',')];
  for (const r of rows) {
    if (r.severity === 'ok' || r.severity === 'info') continue;
    const codes = r.issues.map((i) => i.code);
    let to = '', reason = '';
    if (codes.includes('chain') || codes.includes('temporary')) { to = r.finalStatus === 200 ? r.finalUrl : ''; reason = codes.includes('chain') ? 'collapse chain to one hop' : 'make permanent'; }
    else if (codes.includes('wrong-target') || codes.includes('missing-redirect')) { to = r.expected || ''; reason = 'expected target'; }
    else if (codes.includes('not-found')) { to = r.expected || ''; reason = r.expected ? 'add redirect to expected target' : '404: choose the closest page, or 410'; }
    else if (codes.includes('query-ignored')) { to = r.expected || ''; reason = 'query redirect (has: query)'; }
    else if (codes.includes('duplicate-variant') || codes.includes('variant-elsewhere')) { to = r.canonical || ''; reason = 'variant → canonical'; }
    else if (codes.includes('to-home')) { to = ''; reason = 'redirects to home: pick a closer page or 410'; }
    else if (codes.includes('loop')) { reason = 'loop: fix the rules'; }
    else if (codes.includes('server-error')) { reason = 'server error: fix the page'; }
    else continue;
    out.push([r.url, to, to ? '308' : '', reason, r.severity].map(csvCell).join(','));
  }
  return out.join('\n') + '\n';
}

main().then((code) => process.exit(code)).catch((e) => { process.stderr.write(`redirect-audit: ${e.stack || e}\n`); process.exit(1); });

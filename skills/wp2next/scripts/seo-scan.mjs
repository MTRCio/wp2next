#!/usr/bin/env node
// wp2next seo scan: read-only SEO extraction and WordPress-vs-Next parity check.
//
// No dependencies (Node 24, the toolchain baseline; standard library only). It fetches pages over HTTP(S), follows
// redirects by hand (recording every hop), parses the whole document with a small in-script HTML
// tokenizer (Next 16 may stream metadata into <body>, so nothing assumes tags sit in <head>), pulls
// out head tags, JSON-LD, H1s and image alt coverage, and fetches each Next page a second time with
// the HTML-limited bot user agent `facebookexternalhit/1.1` to confirm those bots get the tags in
// <head>. It never submits forms, never writes to either site and never prints header values.
//
// Usage:
//   node seo-scan.mjs --extract --base <url> [--urls <file|sitemap url>] [--label next]
//   node seo-scan.mjs --compare --wp-base <url> --next-base <url> [--urls <file|sitemap url>] [--prelaunch]
//   Common: [--out .wp2next/seo] [--max 500] [--concurrency 4] [--timeout 20000] [--insecure]
//           [--site-url https://example.com] [--config wp2next.json] [--allow <file>]
//           [--internal-routes /brand/,/components/] [--ai-policy allow-all|search-only|block-all|undecided]
//           [--header 'x-vercel-protection-bypass: env:VERCEL_AUTOMATION_BYPASS_SECRET'] [--no-vercel-bypass]
//           [--wp-header 'Name: env:VAR'] [--no-bot-fetch]
//
// Protected Vercel deployments: when VERCEL_AUTOMATION_BYPASS_SECRET is in the environment (run under
// `secrets.py run -- node ...`), it is sent as x-vercel-protection-bypass, ONLY to the Next base's own
// origin (--next-base, or --base in --extract mode). Values are never printed or written to reports;
// reports list header names only.
//
// Output: <out>/parity-<YYYY-MM-DD>[-label].{json,md} (--compare) or
//         <out>/extract-<YYYY-MM-DD>[-label].{json,md} (--extract).
// Exit codes: 0 = report written, no blockers; 2 = report written, blockers present;
//             1 = scan failed (bad arguments, base unreachable, login wall).

import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const TOOL_VERSION = '2.0.0';
const DEFAULT_UA = `Mozilla/5.0 (compatible; wp2next-seo-scan/${TOOL_VERSION}; +https://github.com/MTRCio/wp2next)`;
const BOT_UA = 'facebookexternalhit/1.1';
const MAX_BODY = 15 * 1024 * 1024;

// ---------------------------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------------------------

const HELP = `wp2next seo scan (read-only)

Modes (pick one):
  --extract               Extract SEO data from one site (--base) and run single-site audit checks
  --compare               Compare WordPress (--wp-base) with Next (--next-base): the parity gate

Targets:
  --base <url>            Site for --extract
  --wp-base <url>         WordPress site, e.g. https://acme.local (add --insecure) or the live domain
  --next-base <url>       Next production build, e.g. http://localhost:3000 or a Vercel deployment
  --urls <file|url>       File with one path or URL per line (# comments ok), or a sitemap URL.
                          Default: ./content/urls.txt if present, else the WordPress sitemap
                          (--compare) or the site's sitemap (--extract), else just "/".
  --max <n>               Max pages (default 500)

Checks:
  --site-url <url>        Production origin the Next canonicals, og:url and sitemap should use
                          (--compare default: https://<domain> from wp2next.json; --extract
                          checks hosts only when this is given)
  --prelaunch             Next is deliberately noindex + disallow-all (NEXT_PUBLIC_SITE_INDEXABLE
                          unset): report that as info and skip per-page robots comparison
  --internal-routes <l>   Unlinked internal routes that must be noindex and absent from the
                          sitemap (default /brand/,/components/)
  --ai-policy <p>         Expected AI crawler policy: allow-all | search-only | block-all | undecided
                          (default: wp2next.json seo.aiCrawlers)
  --allow <file>          Approved departures, one per line: "<path|*> <field>" (field as in the
                          report, e.g. "/about/ description" or "* og:locale"). Matching blockers
                          and warnings are reported as "approved".
  --no-bot-fetch          Skip the second fetch with User-Agent facebookexternalhit/1.1

Network:
  --insecure              Accept self-signed certificates (Local .local sites)
  --timeout <ms>          Per-request timeout (default 20000)
  --concurrency <n>       Parallel requests (default 4)
  --header '<Name>: <value>'
                          Extra header for the Next base (--next-base / --base) only; repeatable.
                          Write the value as env:VAR so secrets never appear in the command line.
  --wp-header '<Name>: <value>'
                          Extra header for the WordPress base only (e.g. basic auth on staging)
  --no-vercel-bypass      Don't send VERCEL_AUTOMATION_BYPASS_SECRET automatically

Output:
  --out <dir>             Report folder (default .wp2next/seo)
  --label <text>          Adds -<label> to the file names
  --config <file>         wp2next.json to read domain / seo.aiCrawlers from (default ./wp2next.json)

Exit: 0 no blockers, 2 blockers present, 1 failed.
`;

function fail(msg) { process.stderr.write(`seo-scan: ${msg}\n`); process.exit(1); }
function log(msg) { process.stderr.write(`${msg}\n`); }
function toInt(v, k) { const n = Number.parseInt(v, 10); if (!Number.isFinite(n) || n < 1) fail(`${k} needs a positive number`); return n; }
function splitList(v) { return v.split(',').map((s) => s.trim()).filter(Boolean); }

function parseArgs(argv) {
  const a = { mode: null, base: null, wpBase: null, nextBase: null, urls: null, max: 500, concurrency: 4,
    timeout: 20000, insecure: false, out: '.wp2next/seo', label: '', config: null, siteUrl: null,
    prelaunch: false, internalRoutes: ['/brand/', '/components/'], aiPolicy: null, allow: null,
    botFetch: true, vercelBypass: true, nextHeaders: {}, wpHeaders: {}, headerNames: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) fail(`Missing value for ${k}`); return v; };
    switch (k) {
      case '--extract': a.mode = a.mode && a.mode !== 'extract' ? fail('Pick one of --extract / --compare') : 'extract'; break;
      case '--compare': a.mode = a.mode && a.mode !== 'compare' ? fail('Pick one of --extract / --compare') : 'compare'; break;
      case '--base': a.base = next(); break;
      case '--wp-base': a.wpBase = next(); break;
      case '--next-base': a.nextBase = next(); break;
      case '--urls': a.urls = next(); break;
      case '--max': a.max = toInt(next(), k); break;
      case '--concurrency': a.concurrency = Math.min(16, toInt(next(), k)); break;
      case '--timeout': a.timeout = toInt(next(), k); break;
      case '--insecure': case '--ignore-https-errors': a.insecure = true; break;
      case '--out': a.out = next(); break;
      case '--label': a.label = next().replace(/[^a-z0-9._-]+/gi, '-'); break;
      case '--config': a.config = next(); break;
      case '--site-url': a.siteUrl = next(); break;
      case '--prelaunch': a.prelaunch = true; break;
      case '--internal-routes': a.internalRoutes = splitList(next()).map(normRoute); break;
      case '--ai-policy': a.aiPolicy = next(); break;
      case '--allow': a.allow = next(); break;
      case '--no-bot-fetch': a.botFetch = false; break;
      case '--no-vercel-bypass': a.vercelBypass = false; break;
      case '--header': addHeader(a, a.nextHeaders, next(), 'next'); break;
      case '--wp-header': addHeader(a, a.wpHeaders, next(), 'wp'); break;
      case '-h': case '--help': process.stdout.write(HELP); process.exit(0);
      default: fail(`Unknown argument: ${k}\n\n${HELP}`);
    }
  }
  if (!a.mode) fail(`Pick a mode: --extract or --compare\n\n${HELP}`);
  if (a.mode === 'extract') {
    if (!a.base) fail('--extract needs --base');
    a.nextBase = originOf(a.base, '--base');
  } else {
    if (!a.wpBase || !a.nextBase) fail('--compare needs --wp-base and --next-base');
    a.wpBase = originOf(a.wpBase, '--wp-base');
    a.nextBase = originOf(a.nextBase, '--next-base');
  }
  if (a.aiPolicy && !AI_POLICIES.includes(a.aiPolicy)) fail(`--ai-policy must be one of ${AI_POLICIES.join(', ')}`);
  // Vercel Protection Bypass for Automation:
  // https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (a.vercelBypass && bypass && !('x-vercel-protection-bypass' in a.nextHeaders)) {
    a.nextHeaders['x-vercel-protection-bypass'] = bypass;
    a.headerNames.push('x-vercel-protection-bypass (from VERCEL_AUTOMATION_BYPASS_SECRET, Next base only)');
  }
  return a;
}
const AI_POLICIES = ['allow-all', 'search-only', 'block-all', 'undecided'];

function originOf(v, flag) {
  try {
    const u = new URL(v);
    if (!/^https?:$/.test(u.protocol)) throw new Error('protocol');
    return u.origin;
  } catch { return fail(`${flag} must be an http(s) URL, got: ${v}`); }
}
function normRoute(r) { let s = r.startsWith('/') ? r : `/${r}`; if (!s.endsWith('/')) s += '/'; return s; }

// --header 'Name: value' or 'Name: env:VAR'. Values stay in memory; reports list names only.
function addHeader(a, target, raw, side) {
  const i = raw.indexOf(':');
  if (i < 1) fail('--header needs \'Name: value\'');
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
    log(`seo-scan: warning: ${name} was given on the command line, where shell history and process lists can see it; prefer env:VAR`);
  }
  target[name] = value;
  a.headerNames.push(`${name} (from ${source}, ${side === 'wp' ? 'WordPress' : 'Next'} base only)`);
}

// ---------------------------------------------------------------------------------------------
// HTTP: one request at a time per call, redirects followed by hand
// ---------------------------------------------------------------------------------------------

let ARGS;

// Node's dual-stack connect (localhost → ::1 and 127.0.0.1) fails with an AggregateError whose
// message is '', so fall back to its code or its first inner error.
function errText(e) {
  return e?.message || e?.code || (e?.errors && e.errors[0] && (e.errors[0].code || e.errors[0].message)) || String(e) || 'request failed';
}

function rawRequest(url, { ua, headers = {}, method = 'GET' }) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(url); } catch { resolve({ error: `bad URL ${url}` }); return; }
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, {
      method,
      headers: { 'user-agent': ua, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5', 'accept-encoding': 'gzip, deflate, br', ...headers },
      rejectUnauthorized: !ARGS.insecure,
      timeout: ARGS.timeout,
    }, (res) => {
      const chunks = []; let size = 0; let truncated = false;
      res.on('data', (c) => { size += c.length; if (size <= MAX_BODY) chunks.push(c); else truncated = true; });
      res.on('end', () => {
        let buf = Buffer.concat(chunks);
        const enc = String(res.headers['content-encoding'] || '').toLowerCase();
        try {
          if (enc.includes('br')) buf = zlib.brotliDecompressSync(buf);
          else if (enc.includes('gzip')) buf = zlib.gunzipSync(buf);
          else if (enc.includes('deflate')) buf = zlib.inflateSync(buf);
          else if (/\.gz$/i.test(u.pathname) && buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
        } catch { /* keep raw bytes */ }
        resolve({ status: res.statusCode, headers: res.headers, body: buf.toString('utf8'), truncated });
      });
      res.on('error', (e) => resolve({ error: errText(e) }));
    });
    req.on('timeout', () => { req.destroy(new Error(`timeout after ${ARGS.timeout}ms`)); });
    req.on('error', (e) => resolve({ error: e.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || e.code === 'SELF_SIGNED_CERT_IN_CHAIN' ? `${errText(e)} (add --insecure for Local .local sites)` : errText(e) }));
    req.end();
  });
}

// Follows up to 10 redirects manually. Extra headers go only to the origin they belong to.
async function fetchPage(url, { ua = DEFAULT_UA, headersFor } = {}) {
  const chain = [];
  let current = url;
  const seen = new Set();
  for (let hop = 0; hop <= 10; hop++) {
    const origin = new URL(current).origin;
    const res = await rawRequest(current, { ua, headers: headersFor ? headersFor(origin) : {} });
    if ('error' in res || !res.headers) return { url, finalUrl: current, chain, error: res.error || 'not reachable' };
    const loc = res.headers.location;
    if (res.status >= 300 && res.status < 400 && loc) {
      let target;
      try { target = new URL(loc, current).href; } catch { return { url, finalUrl: current, chain, status: res.status, error: `bad Location header: ${loc}` }; }
      chain.push({ url: current, status: res.status, location: target });
      if (seen.has(target)) return { url, finalUrl: target, chain, status: res.status, error: 'redirect loop' };
      seen.add(current);
      current = target;
      continue;
    }
    return { url, finalUrl: current, chain, status: res.status, headers: res.headers, body: res.body, truncated: res.truncated };
  }
  return { url, finalUrl: current, chain, error: 'more than 10 redirects' };
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length || 1) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  });
  await Promise.all(workers);
  return out;
}

// ---------------------------------------------------------------------------------------------
// HTML tokenizer + extraction (whole document; tags recorded with head/body location)
// ---------------------------------------------------------------------------------------------

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', vert: '|', verbar: '|', sdot: '⋅',
  rarr: '→', larr: '←', times: '×', eacute: 'é', egrave: 'è', aacute: 'á', agrave: 'à',
  ouml: 'ö', uuml: 'ü', auml: 'ä', ccedil: 'ç', ntilde: 'ñ', iacute: 'í', oacute: 'ó', uacute: 'ú' };
function decodeEntities(s) {
  if (!s || s.indexOf('&') < 0) return s || '';
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);?/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number.parseInt(e.slice(1), 10);
      try { return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : m; } catch { return m; }
    }
    const v = NAMED[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}
const clean = (s) => decodeEntities(s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title', 'noscript', 'template', 'xmp', 'iframe', 'noembed', 'noframes']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function* tokenize(html) {
  const lower = html.toLowerCase();
  const n = html.length;
  let i = 0;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { yield { t: 'text', v: html.slice(i) }; return; }
    if (lt > i) yield { t: 'text', v: html.slice(i, lt) };
    if (html.startsWith('<!--', lt)) { const e = html.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue; }
    const c1 = html[lt + 1];
    if (c1 === '!' || c1 === '?') { const e = html.indexOf('>', lt); i = e < 0 ? n : e + 1; continue; }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)/.exec(html.slice(lt, lt + 80));
    if (!m) { yield { t: 'text', v: '<' }; i = lt + 1; continue; }
    const closing = m[1] === '/';
    const name = m[2].toLowerCase();
    let j = lt + m[0].length;
    const attrs = {};
    let selfClosing = false;
    while (j < n) {
      while (j < n && /\s/.test(html[j])) j++;
      if (html[j] === '>') { j++; break; }
      if (html[j] === '/' && html[j + 1] === '>') { selfClosing = true; j += 2; break; }
      if (html[j] === '/') { j++; continue; }
      const an = /^[^\s"'>/=]+/.exec(html.slice(j, j + 200));
      if (!an) { j++; continue; }
      const aname = an[0].toLowerCase();
      j += an[0].length;
      while (j < n && /\s/.test(html[j])) j++;
      let val = '';
      if (html[j] === '=') {
        j++;
        while (j < n && /\s/.test(html[j])) j++;
        const q = html[j];
        if (q === '"' || q === "'") {
          const e = html.indexOf(q, j + 1);
          val = html.slice(j + 1, e < 0 ? n : e);
          j = e < 0 ? n : e + 1;
        } else {
          const uv = /^[^\s>]+/.exec(html.slice(j, j + 2000));
          val = uv ? uv[0] : '';
          j += val.length;
        }
      }
      if (!(aname in attrs)) attrs[aname] = decodeEntities(val);
    }
    if (closing) { yield { t: 'end', name }; i = j; continue; }
    yield { t: 'start', name, attrs, selfClosing };
    i = j;
    if (RAW_TEXT.has(name) && !selfClosing) {
      const close = lower.indexOf(`</${name}`, i);
      const end = close < 0 ? n : close;
      yield { t: 'raw', name, v: html.slice(i, end) };
      yield { t: 'end', name };
      const gt = close < 0 ? n : html.indexOf('>', close);
      i = gt < 0 ? n : gt + 1;
    }
  }
}

function extractHtml(html, pageUrl) {
  const r = { lang: '', title: null, titles: [], metas: [], links: [], jsonld: [], h1: [], images: { total: 0, missingAlt: 0, emptyAlt: 0, missingSamples: [] }, bodyStartIndex: -1 };
  let inHead = false; let seenBody = false; let svgDepth = 0; let h1Depth = 0; let h1Text = '';
  let tokenIndex = 0;
  for (const tk of tokenize(html)) {
    tokenIndex++;
    const loc = inHead && !seenBody ? 'head' : 'body';
    if (tk.t === 'start') {
      const { name, attrs } = tk;
      if (name === 'html' && attrs.lang) r.lang = attrs.lang;
      else if (name === 'head') inHead = true;
      else if (name === 'body') { seenBody = true; inHead = false; }
      else if (name === 'svg' && !tk.selfClosing) svgDepth++;
      else if (name === 'meta') {
        const key = (attrs.name || attrs.property || attrs['http-equiv'] || attrs.itemprop || '').toLowerCase().trim();
        if (key && 'content' in attrs) r.metas.push({ key, content: clean(attrs.content), loc });
      } else if (name === 'link' && attrs.rel) {
        r.links.push({ rel: attrs.rel.toLowerCase().split(/\s+/).filter(Boolean), href: absUrl(attrs.href, pageUrl), hreflang: (attrs.hreflang || '').toLowerCase(), type: (attrs.type || '').toLowerCase(), loc });
      } else if (name === 'h1') { h1Depth++; if (h1Depth === 1) h1Text = ''; }
      else if (name === 'img' && svgDepth === 0) {
        const w = attrs.width; const h = attrs.height;
        if (w === '1' && h === '1') continue; // tracking pixel
        r.images.total++;
        if (!('alt' in attrs)) { r.images.missingAlt++; if (r.images.missingSamples.length < 5) r.images.missingSamples.push(shortUrl(absUrl(attrs.src || attrs['data-src'] || '', pageUrl))); }
        else if (!attrs.alt.trim()) r.images.emptyAlt++;
        if (h1Depth > 0 && attrs.alt) h1Text += ` ${attrs.alt}`;
      }
      if (name === 'script' && /ld\+json/i.test(tk.attrs.type || '')) r._ldPending = { loc };
      if (name === 'title') r._titlePending = { loc, inSvg: svgDepth > 0 };
    } else if (tk.t === 'end') {
      if (tk.name === 'head') inHead = false;
      else if (tk.name === 'svg' && svgDepth > 0) svgDepth--;
      else if (tk.name === 'h1' && h1Depth > 0) { h1Depth--; if (h1Depth === 0) r.h1.push(clean(h1Text)); }
    } else if (tk.t === 'raw') {
      if (tk.name === 'script' && r._ldPending) { r.jsonld.push({ loc: r._ldPending.loc, raw: tk.v }); r._ldPending = null; }
      else if (tk.name === 'title' && r._titlePending) {
        if (!r._titlePending.inSvg) r.titles.push({ text: clean(tk.v), loc: r._titlePending.loc });
        r._titlePending = null;
      }
      if (tk.name === 'script') r._ldPending = null;
    } else if (tk.t === 'text') {
      if (h1Depth > 0) h1Text += ` ${tk.v}`;
    }
  }
  delete r._ldPending; delete r._titlePending;
  const headTitle = r.titles.find((t) => t.loc === 'head');
  r.title = headTitle ? headTitle.text : (r.titles[0] ? r.titles[0].text : null);
  return r;
}

function absUrl(href, base) { if (!href) return ''; try { return new URL(href.trim(), base).href; } catch { return href; } }
function shortUrl(u) { return u.length > 100 ? `${u.slice(0, 97)}...` : u; }

// ---------------------------------------------------------------------------------------------
// JSON-LD
// ---------------------------------------------------------------------------------------------

const HELPER_TYPES = new Set(['ListItem', 'EntryPoint', 'PropertyValueSpecification', 'SearchAction', 'ReadAction', 'PostalAddress',
  'GeoCoordinates', 'OpeningHoursSpecification', 'ContactPoint', 'ImageObject', 'Rating', 'Offer', 'Answer', 'Question', 'Place',
  'Country', 'Language', 'CreativeWork', 'Thing', 'WPHeader', 'WPFooter', 'SiteNavigationElement', 'MonetaryAmount', 'QuantitativeValue', 'Brand', 'DefinedTerm']);
const IMPORTANT_TYPES = new Set(['Organization', 'LocalBusiness', 'WebSite', 'WebPage', 'BreadcrumbList', 'Article', 'BlogPosting', 'NewsArticle',
  'Person', 'Product', 'Event', 'Service', 'JobPosting', 'VideoObject', 'Recipe', 'Course', 'SoftwareApplication', 'ProfilePage', 'ItemPage',
  'CollectionPage', 'AboutPage', 'ContactPage', 'FAQPage', 'QAPage', 'Review', 'AggregateRating']);
// Common LocalBusiness subtypes (schema.org). Anything else with address + opening hours/geo also counts.
const LOCAL_TYPES = new Set(['LocalBusiness', 'ProfessionalService', 'LegalService', 'Attorney', 'Notary', 'Dentist', 'Physician', 'MedicalBusiness',
  'MedicalClinic', 'Optician', 'Pharmacy', 'Plumber', 'Electrician', 'HVACBusiness', 'RoofingContractor', 'GeneralContractor', 'Locksmith',
  'HousePainter', 'MovingCompany', 'HomeAndConstructionBusiness', 'AutoRepair', 'AutomotiveBusiness', 'AutoDealer', 'Restaurant',
  'FoodEstablishment', 'CafeOrCoffeeShop', 'Bakery', 'BarOrPub', 'Store', 'ClothingStore', 'HardwareStore', 'HealthAndBeautyBusiness',
  'BeautySalon', 'HairSalon', 'DaySpa', 'SportsActivityLocation', 'ExerciseGym', 'LodgingBusiness', 'Hotel', 'RealEstateAgent',
  'FinancialService', 'AccountingService', 'InsuranceAgency', 'ChildCare', 'Library', 'EmploymentAgency', 'TravelAgency', 'VeterinaryCare',
  'AnimalShelter', 'EntertainmentBusiness', 'DryCleaningOrLaundry', 'EmergencyService', 'GovernmentOffice', 'SelfStorage', 'ShoppingCenter']);
const ORG_LIKE = (types) => types.some((t) => t === 'Organization' || LOCAL_TYPES.has(t) || /Organization$|Corporation$/.test(t));
// Minimal required-property rules (Google feature docs). Local sanity check only; the Rich Results Test is manual.
const REQUIRED = {
  Organization: [['name']],
  LocalBusiness: [['name'], ['address']],
  BreadcrumbList: [['itemListElement']],
  Article: [['headline']], BlogPosting: [['headline']], NewsArticle: [['headline']],
  Product: [['name'], ['offers', 'review', 'aggregateRating']],
  Event: [['name'], ['startDate'], ['location']],
  JobPosting: [['title'], ['description'], ['datePosted'], ['hiringOrganization']],
  VideoObject: [['name'], ['thumbnailUrl'], ['uploadDate']],
  Recipe: [['name'], ['image']],
  Person: [['name']],
  WebSite: [['name', 'url']],
};

function typesOf(node) { const t = node && node['@type']; return (Array.isArray(t) ? t : t ? [t] : []).map((x) => String(x).replace(/^https?:\/\/schema\.org\//, '')); }

function analyzeJsonLd(blocks) {
  const out = { blocks: blocks.length, parseErrors: [], nodes: [], types: [], topTypes: [], ids: [], unresolvedRefs: [], issues: [] };
  const defined = new Set(); const refs = new Set();
  const walk = (v, depth, top) => {
    if (Array.isArray(v)) { v.forEach((x) => walk(x, depth, top)); return; }
    if (!v || typeof v !== 'object') return;
    const keys = Object.keys(v);
    if (keys.length === 1 && keys[0] === '@id') { refs.add(v['@id']); return; }
    if (v['@id'] && keys.length > 1) defined.add(v['@id']);
    const t = typesOf(v);
    if (t.length) out.nodes.push({ types: t, depth, top, node: v });
    for (const k of keys) if (k !== '@context' && k !== '@graph') walk(v[k], depth + 1, false);
    if (v['@graph']) walk(v['@graph'], depth, true);
  };
  blocks.forEach((b, i) => {
    let txt = b.raw.trim().replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').replace(/^<!--/, '').replace(/-->$/, '').trim();
    if (!txt) { out.parseErrors.push({ block: i + 1, loc: b.loc, error: 'empty block' }); return; }
    let data;
    try { data = JSON.parse(txt); } catch (e) { out.parseErrors.push({ block: i + 1, loc: b.loc, error: e.message.slice(0, 120) }); return; }
    walk(data, 0, true);
  });
  for (const r of refs) if (!defined.has(r)) out.unresolvedRefs.push(r);
  out.ids = [...defined];
  const all = new Set(); const top = new Set();
  for (const n of out.nodes) for (const t of n.types) { all.add(t); if (n.top) top.add(t); }
  out.types = [...all].sort(); out.topTypes = [...top].sort();
  // Validation
  for (const n of out.nodes) {
    for (const t of n.types) {
      const key = LOCAL_TYPES.has(t) && t !== 'LocalBusiness' ? 'LocalBusiness' : t;
      const rules = REQUIRED[key];
      if (rules && (n.top || n.depth <= 1)) {
        for (const alts of rules) if (!alts.some((p) => n.node[p] !== undefined && n.node[p] !== '' && n.node[p] !== null)) {
          // An @id reference node (only @type + @id) is not the full definition: skip.
          if (Object.keys(n.node).every((k) => k === '@type' || k === '@id')) continue;
          out.issues.push({ severity: 'warning', field: `jsonld:${t}`, msg: `${t} lacks ${alts.join(' or ')} (Google required property)` });
        }
      }
      if (t === 'FAQPage') out.issues.push({ severity: 'info', field: 'jsonld:FAQPage', msg: 'FAQPage markup earns no rich result since May 2026; keep it only if the Q&A is visible on the page' });
      if (t === 'HowTo') out.issues.push({ severity: 'info', field: 'jsonld:HowTo', msg: 'HowTo rich results were retired in 2023; markup is harmless but earns nothing' });
      if (t === 'SearchAction') out.issues.push({ severity: 'info', field: 'jsonld:SearchAction', msg: 'Sitelinks search box retired Nov 2024; keep WebSite.potentialAction only if the site has search' });
    }
    if (ORG_LIKE(n.types) && (n.node.aggregateRating || n.node.review)) {
      out.issues.push({ severity: 'warning', field: 'jsonld:self-serving-review', msg: `${n.types.join('/')} carries ${n.node.aggregateRating ? 'aggregateRating' : 'review'} about itself: Google ignores self-serving review markup on LocalBusiness/Organization; remove it (seo fix)` });
    }
  }
  if (out.unresolvedRefs.length) out.issues.push({ severity: 'info', field: 'jsonld:@id', msg: `@id references not defined on this page: ${out.unresolvedRefs.slice(0, 5).join(', ')}` });
  for (const e of out.parseErrors) out.issues.push({ severity: 'blocker', field: 'jsonld:parse', msg: `JSON-LD block ${e.block} does not parse: ${e.error}` });
  return out;
}

function pickKey(nodes, pred) { return nodes.filter((n) => pred(n.types)).map((n) => n.node); }
function nap(node) {
  const a = node.address && typeof node.address === 'object' ? (Array.isArray(node.address) ? node.address[0] : node.address) : null;
  return {
    name: clean(String(node.name || '')),
    telephone: String(node.telephone || '').replace(/[^\d+]/g, ''),
    street: a ? clean(String(a.streetAddress || '')).toLowerCase() : '',
    postalCode: a ? String(a.postalCode || '').trim() : '',
    locality: a ? clean(String(a.addressLocality || '')).toLowerCase() : '',
    sameAs: [].concat(node.sameAs || []).map(String).sort(),
  };
}

// ---------------------------------------------------------------------------------------------
// Page record
// ---------------------------------------------------------------------------------------------

function metaVal(x, key) { const m = x.metas.find((mm) => mm.key === key); return m ? m.content : null; }
function metaAll(x, key) { return x.metas.filter((mm) => mm.key === key).map((mm) => mm.content); }
function linkRel(x, rel) { return x.links.filter((l) => l.rel.includes(rel)); }

function robotsOf(x, headers) {
  const parts = [];
  for (const k of ['robots', 'googlebot']) for (const v of metaAll(x, k)) parts.push(...v.toLowerCase().split(',').map((s) => s.trim()).filter(Boolean));
  const hdr = headers ? [].concat(headers['x-robots-tag'] || []).join(',') : '';
  // X-Robots-Tag may be prefixed with a crawler name ("googlebot: noindex"); other bots' rules are ignored.
  const hdrParts = hdr.toLowerCase().split(',').map((s) => s.trim().replace(/^(googlebot|bingbot|otherbot)\s*:\s*/, '')).filter(Boolean).filter((p) => !/^[a-z-]+bot\s*:/.test(p));
  const all = new Set([...parts, ...hdrParts]);
  const noindex = all.has('noindex') || all.has('none');
  const nofollow = all.has('nofollow') || all.has('none');
  return { meta: metaVal(x, 'robots'), googlebot: metaVal(x, 'googlebot'), header: hdr || null, noindex, nofollow, directives: [...all].sort() };
}

async function scanPage(base, p, side) {
  const url = new URL(p, base).href;
  const headersFor = (origin) => (origin === base ? (side === 'wp' ? ARGS.wpHeaders : ARGS.nextHeaders) : {});
  const res = await fetchPage(url, { headersFor });
  const rec = { path: p, url, status: res.status ?? null, finalUrl: res.finalUrl, finalPath: pathKey(res.finalUrl, base), redirects: res.chain, error: res.error || null };
  if (res.error || !res.body) return rec;
  const ct = String(res.headers['content-type'] || '');
  rec.contentType = ct.split(';')[0];
  if (!/html/i.test(ct) && !/^\s*</.test(res.body)) return rec;
  const x = extractHtml(res.body, res.finalUrl);
  rec.lang = x.lang;
  rec.title = x.title;
  rec.titleCount = x.titles.length;
  rec.titleLoc = x.titles[0] ? x.titles[0].loc : null;
  rec.description = metaVal(x, 'description');
  rec.canonical = linkRel(x, 'canonical')[0]?.href || null;
  rec.canonicalCount = linkRel(x, 'canonical').length;
  rec.robots = robotsOf(x, res.headers);
  rec.og = {}; rec.twitter = {};
  for (const m of x.metas) {
    if (m.key.startsWith('og:') || m.key.startsWith('article:')) (rec.og[m.key] ||= []).push(m.content);
    else if (m.key.startsWith('twitter:')) (rec.twitter[m.key] ||= []).push(m.content);
  }
  rec.hreflang = linkRel(x, 'alternate').filter((l) => l.hreflang).map((l) => ({ hreflang: l.hreflang, href: l.href })).sort((a, b) => a.hreflang.localeCompare(b.hreflang));
  rec.feeds = linkRel(x, 'alternate').filter((l) => /rss|atom/.test(l.type)).map((l) => l.href);
  rec.verification = x.metas.filter((m) => /verification|^msvalidate|^p:domain_verify|^yandex-verification|^facebook-domain-verification/.test(m.key)).map((m) => m.key);
  rec.h1 = x.h1;
  rec.images = x.images;
  const ld = analyzeJsonLd(x.jsonld);
  rec.jsonld = { blocks: ld.blocks, types: ld.types, topTypes: ld.topTypes, parseErrors: ld.parseErrors, unresolvedRefs: ld.unresolvedRefs, issues: ld.issues };
  rec._ldNodes = ld.nodes;
  // Where did metadata land? (Next 16 streams it into <body> for JS-capable bots on dynamic pages.)
  const metaLocs = x.metas.filter((m) => ['description', 'robots', 'og:title'].includes(m.key)).map((m) => m.loc);
  rec.metadataInBody = (rec.titleLoc === 'body') || metaLocs.includes('body') || linkRel(x, 'canonical').some((l) => l.loc === 'body');
  return rec;
}

async function botCheck(base, rec) {
  if (!rec || rec.error || rec.status !== 200) return null;
  const res = await fetchPage(rec.finalUrl, { ua: BOT_UA, headersFor: (o) => (o === base ? ARGS.nextHeaders : {}) });
  if (res.error || !res.body) return { error: res.error || 'no body', status: res.status ?? null };
  const x = extractHtml(res.body, res.finalUrl);
  const inHead = (key) => x.metas.some((m) => m.key === key && m.loc === 'head');
  return {
    status: res.status,
    titleInHead: x.titles.some((t) => t.loc === 'head'),
    descriptionInHead: inHead('description'),
    canonicalInHead: linkRel(x, 'canonical').some((l) => l.loc === 'head'),
    ogTitleInHead: inHead('og:title'),
    ogImageInHead: inHead('og:image'),
    title: x.title,
    description: metaVal(x, 'description'),
  };
}

// ---------------------------------------------------------------------------------------------
// Sitemaps and robots.txt
// ---------------------------------------------------------------------------------------------

function pathKey(u, base) {
  try { const x = new URL(u, base); return decodeURI(x.pathname) + x.search; } catch { return u; }
}

function parseRobots(txt) {
  const groups = []; const sitemaps = []; let cur = null; let lastWasAgent = false;
  for (const line0 of (txt || '').split(/\r?\n/)) {
    const line = line0.replace(/#.*/, '').trim();
    if (!line) continue;
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const k = m[1].toLowerCase(); const v = m[2].trim();
    if (k === 'sitemap') { sitemaps.push(v); continue; }
    if (k === 'user-agent') {
      if (!lastWasAgent || !cur) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(v.toLowerCase()); lastWasAgent = true; continue;
    }
    lastWasAgent = false;
    if (cur && (k === 'allow' || k === 'disallow')) cur.rules.push({ type: k, path: v });
  }
  return { groups, sitemaps };
}
// RFC 9309: the most specific matching group applies; within it, the longest matching rule wins (allow on ties).
function robotsAllows(robots, agent, p) {
  const a = agent.toLowerCase();
  let group = robots.groups.find((g) => g.agents.some((x) => x !== '*' && a.includes(x)));
  if (!group) group = robots.groups.find((g) => g.agents.includes('*'));
  if (!group) return true;
  let best = null;
  for (const r of group.rules) {
    if (r.type === 'disallow' && r.path === '') continue;
    const re = new RegExp(`^${r.path.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*').replace(/\\\$$/, '$')}`);
    if (re.test(p)) {
      if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.type === 'allow')) best = r;
    }
  }
  return !best || best.type === 'allow';
}
const TRAINING_BOTS = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Meta-ExternalAgent', 'Bytespider'];
const RETRIEVAL_BOTS = ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User'];
function aiPolicyOf(robots) {
  const blockedTrain = TRAINING_BOTS.filter((b) => !robotsAllows(robots, b, '/'));
  const blockedRetr = RETRIEVAL_BOTS.filter((b) => !robotsAllows(robots, b, '/'));
  let policy = 'custom';
  if (!blockedTrain.length && !blockedRetr.length) policy = 'allow-all';
  else if (blockedTrain.length === TRAINING_BOTS.length && !blockedRetr.length) policy = 'search-only';
  else if (blockedTrain.length === TRAINING_BOTS.length && blockedRetr.length === RETRIEVAL_BOTS.length) policy = 'block-all';
  return { policy, blockedTraining: blockedTrain, blockedRetrieval: blockedRetr };
}

async function fetchRobots(base, side) {
  const headersFor = (o) => (o === base ? (side === 'wp' ? ARGS.wpHeaders : ARGS.nextHeaders) : {});
  const res = await fetchPage(`${base}/robots.txt`, { headersFor });
  if (res.error || res.status !== 200) return { status: res.status ?? null, error: res.error || null, groups: [], sitemaps: [], raw: '' };
  const parsed = parseRobots(res.body);
  return { status: 200, ...parsed, raw: res.body.slice(0, 4000) };
}

async function readSitemaps(base, side, robots) {
  const headersFor = (o) => (o === base ? (side === 'wp' ? ARGS.wpHeaders : ARGS.nextHeaders) : {});
  const starts = (robots?.sitemaps || []).map((s) => absUrl(s, base));
  for (const s of ['/sitemap_index.xml', '/sitemap.xml', '/wp-sitemap.xml']) starts.push(`${base}${s}`);
  const urls = new Set(); const files = []; const queue = []; const visited = new Set(); let images = 0;
  for (const s of starts) {
    // Robots sitemaps on a different host (e.g. the live domain) are mapped onto this base.
    let u = s; try { const x = new URL(s); if (x.origin !== base) u = base + x.pathname + x.search; } catch { continue; }
    if (visited.has(u)) continue;
    const res = await fetchPage(u, { headersFor });
    visited.add(u);
    if (!res.error && res.status === 200 && /<(urlset|sitemapindex)\b/i.test(res.body)) { queue.push({ u: res.finalUrl, body: res.body }); break; }
  }
  while (queue.length && files.length < 200) {
    const { u, body } = queue.shift();
    files.push(pathKey(u, base));
    const isIndex = /<sitemapindex\b/i.test(body);
    for (const m of body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/gi)) {
      const loc = decodeEntities(m[1].trim());
      if (isIndex) {
        let child = loc; try { const x = new URL(loc); if (x.origin !== base) child = base + x.pathname + x.search; } catch { continue; }
        if (visited.has(child)) continue;
        visited.add(child);
        const r = await fetchPage(child, { headersFor });
        if (!r.error && r.status === 200) queue.push({ u: r.finalUrl, body: r.body });
      } else urls.add(loc);
    }
    if (!isIndex) images += (body.match(/<image:loc>/gi) || []).length;
  }
  const hosts = new Set([...urls].map((u) => { try { return new URL(u).origin; } catch { return ''; } }));
  return { files, paths: [...new Set([...urls].map((u) => pathKey(u, base)))].sort(), hosts: [...hosts], images };
}

// ---------------------------------------------------------------------------------------------
// Comparison and checks
// ---------------------------------------------------------------------------------------------

const FINDINGS = [];
let ALLOW = [];
function add(severity, p, field, msg, extra = {}) {
  let sev = severity;
  if ((sev === 'blocker' || sev === 'warning') && ALLOW.some((a) => (a.path === '*' || a.path === p) && (a.field === field || field.startsWith(`${a.field}:`)))) sev = 'approved';
  FINDINGS.push({ severity: sev, path: p, field, msg, ...extra });
}
const loose = (s) => (s || '').toLowerCase().replace(/[–—−]/g, '-').replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/…/g, '...').replace(/\s*([|\-:·•»])\s*/g, '$1').replace(/\s+/g, ' ').trim();
const firstOf = (o, k) => (o && o[k] ? o[k][0] : null);
const trunc = (s, n = 140) => (s == null ? s : (String(s).length > n ? `${String(s).slice(0, n - 3)}...` : String(s)));

function compareText(p, field, wpv, nxv, { missingSev = 'blocker', changedSev = 'blocker' } = {}) {
  if (wpv && !nxv) return add(missingSev, p, field, `Missing on Next (WordPress has it)`, { wp: trunc(wpv), next: null });
  if (!wpv && nxv) return add('info', p, field, 'Added on Next (WordPress had none)', { wp: null, next: trunc(nxv) });
  if (!wpv && !nxv) return;
  if (wpv === nxv) return;
  if (changedSev === 'none') return;
  if (loose(wpv) === loose(nxv)) return add('info', p, field, 'Same text, only typography or spacing differs (e.g. WordPress turns - into an en dash)', { wp: trunc(wpv), next: trunc(nxv) });
  add(changedSev, p, field, 'Changed', { wp: trunc(wpv), next: trunc(nxv) });
}

function samePath(a, b, baseA, baseB) {
  if (!a || !b) return false;
  return pathKey(a, baseA) === pathKey(b, baseB);
}

function comparePage(wp, nx, ctx) {
  const p = wp.path;
  if (wp.error && !nx.error) add('info', p, 'status', `WordPress fetch failed (${wp.error}); compared Next only`);
  if (nx.error) { add('blocker', p, 'status', `Next fetch failed: ${nx.error}`); return; }
  const wpOk = wp.status === 200; const nxOk = nx.status === 200;
  if (nx.redirects.length > 1) add('warning', p, 'redirects', `Next answers with a ${nx.redirects.length}-hop redirect chain; make it one hop`, { next: nx.redirects.map((r) => `${r.status} ${pathKey(r.location, ctx.nextBase)}`).join(' -> ') });
  if (nx.redirects.some((r) => r.status === 302 || r.status === 307)) add('warning', p, 'redirects', 'Next uses a temporary redirect (302/307) for a moved page; use permanent (308/301)');
  if (wpOk && !nxOk) { add('blocker', p, 'status', `WordPress 200, Next ${nx.status}`, { wp: 200, next: nx.status }); return; }
  if (!wpOk && nxOk && !wp.error) add('info', p, 'status', `WordPress ${wp.status}, Next 200`);
  if (!wpOk || !nxOk) return;
  if (nx.redirects.length === 1 && wp.redirects.length === 0) add('info', p, 'redirects', `Next redirects to ${nx.finalPath} (one hop); compared against that page`);
  if (wp.contentType && !/html/.test(wp.contentType)) return;

  compareText(p, 'title', wp.title, nx.title);
  compareText(p, 'description', wp.description, nx.description);

  // Canonical: compare as paths (hosts differ between Local/live WP and the Next build).
  const wpSelf = !wp.canonical || samePath(wp.canonical, wp.finalUrl, ctx.wpBase, ctx.wpBase);
  // A page Next moved on purpose (one redirect) should be self-canonical at its new URL.
  const moved = nx.redirects.length > 0 && wpSelf;
  const expectCanon = (u, base) => (moved && pathKey(u, base) === wp.finalPath ? nx.finalPath : pathKey(u, base));
  nx.canonicalCheck = !wp.canonical && !nx.canonical ? '-' : (!nx.canonical ? 'missing' : (!wp.canonical ? 'added' : (expectCanon(wp.canonical, ctx.wpBase) === pathKey(nx.canonical, ctx.nextBase) ? 'same' : 'differs')));
  if (wp.canonical && !nx.canonical) add('blocker', p, 'canonical', 'Missing on Next', { wp: pathKey(wp.canonical, ctx.wpBase), next: null });
  else if (wp.canonical && nx.canonical && expectCanon(wp.canonical, ctx.wpBase) !== pathKey(nx.canonical, ctx.nextBase)) {
    add('blocker', p, 'canonical', wpSelf ? 'Canonical path differs (WordPress was self-canonical)' : 'Canonical target differs', { wp: pathKey(wp.canonical, ctx.wpBase), next: pathKey(nx.canonical, ctx.nextBase) });
  }
  if (nx.canonicalCount > 1) add('blocker', p, 'canonical', `${nx.canonicalCount} canonical links on the Next page`);

  // Robots
  if (!ctx.nextSitewideNoindex && !ctx.wpSitewideNoindex) {
    if (!wp.robots.noindex && nx.robots.noindex) add('blocker', p, 'robots', 'WordPress indexable, Next noindex', { wp: wp.robots.directives.join(', ') || '(default)', next: nx.robots.directives.join(', ') });
    if (wp.robots.noindex && !nx.robots.noindex) add('blocker', p, 'robots', 'WordPress noindex, Next indexable', { wp: wp.robots.directives.join(', '), next: nx.robots.directives.join(', ') || '(default)' });
    if (wp.robots.nofollow !== nx.robots.nofollow) add('warning', p, 'robots', `nofollow differs (WordPress ${wp.robots.nofollow ? 'nofollow' : 'follow'}, Next ${nx.robots.nofollow ? 'nofollow' : 'follow'})`);
  }
  const lost = wp.robots.directives.filter((d) => /^max-(image-preview|snippet|video-preview)/.test(d) && !nx.robots.directives.includes(d));
  if (lost.length && !nx.robots.noindex) add('warning', p, 'robots', `Directives lost: ${lost.join(', ')} (Yoast/Rank Math add these by default; set robots.googleBot in metadata)`);

  // Open Graph / Twitter
  for (const k of ['og:title', 'og:description', 'og:image']) compareText(p, k, firstOf(wp.og, k), firstOf(nx.og, k), { missingSev: 'blocker', changedSev: k === 'og:image' ? 'none' : 'warning' });
  if (firstOf(wp.og, 'og:image') && firstOf(nx.og, 'og:image') && firstOf(wp.og, 'og:image') !== firstOf(nx.og, 'og:image')) {
    const dims = (o) => [firstOf(o, 'og:image:width'), firstOf(o, 'og:image:height')].filter(Boolean).join('x');
    if (dims(wp.og) && dims(nx.og) && dims(wp.og) !== dims(nx.og)) add('info', p, 'og:image', 'og:image dimensions differ (the file moved to the Sanity CDN; check it is the same picture)', { wp: dims(wp.og), next: dims(nx.og) });
    if (firstOf(wp.og, 'og:image:alt') && !firstOf(nx.og, 'og:image:alt')) add('warning', p, 'og:image:alt', 'Missing on Next', { wp: trunc(firstOf(wp.og, 'og:image:alt')) });
  }
  for (const k of ['og:type', 'og:site_name', 'og:locale']) compareText(p, k, firstOf(wp.og, k), firstOf(nx.og, k), { missingSev: 'warning', changedSev: 'warning' });
  const wpOgUrl = firstOf(wp.og, 'og:url'); const nxOgUrl = firstOf(nx.og, 'og:url');
  if (wpOgUrl && !nxOgUrl) add('warning', p, 'og:url', 'Missing on Next');
  else if (wpOgUrl && nxOgUrl && expectCanon(wpOgUrl, ctx.wpBase) !== pathKey(nxOgUrl, ctx.nextBase)) add('warning', p, 'og:url', 'Path differs', { wp: pathKey(wpOgUrl, ctx.wpBase), next: pathKey(nxOgUrl, ctx.nextBase) });
  for (const k of ['twitter:card']) compareText(p, k, firstOf(wp.twitter, k), firstOf(nx.twitter, k), { missingSev: 'warning', changedSev: 'warning' });
  for (const k of ['twitter:site', 'twitter:creator']) compareText(p, k, firstOf(wp.twitter, k), firstOf(nx.twitter, k), { missingSev: 'warning', changedSev: 'warning' });

  // hreflang
  const wpLangs = new Set(wp.hreflang.map((h) => h.hreflang)); const nxLangs = new Set(nx.hreflang.map((h) => h.hreflang));
  const missingLangs = [...wpLangs].filter((l) => !nxLangs.has(l));
  if (missingLangs.length) add('blocker', p, 'hreflang', `hreflang alternates missing on Next: ${missingLangs.join(', ')}`);

  // Verification tags and feeds (usually the home page)
  const missingVer = wp.verification.filter((v) => !nx.verification.includes(v));
  if (missingVer.length) add('warning', p, 'verification', `Verification meta tags missing on Next: ${missingVer.join(', ')} (fine if the property is verified by DNS instead)`);
  if (wp.feeds.length && !nx.feeds.length) add('warning', p, 'feed', 'WordPress advertises an RSS feed; Next has none (add a feed route or redirect /feed/)');
  if (wp.lang && nx.lang && wp.lang.toLowerCase() !== nx.lang.toLowerCase()) add(wp.lang.slice(0, 2).toLowerCase() === nx.lang.slice(0, 2).toLowerCase() ? 'info' : 'warning', p, 'lang', 'html lang differs', { wp: wp.lang, next: nx.lang });

  // H1
  if (wp.h1.length && !nx.h1.length) add('blocker', p, 'h1', 'No H1 on Next (WordPress has one)', { wp: trunc(wp.h1[0]) });
  else if (wp.h1.length && nx.h1.length && loose(wp.h1[0]) !== loose(nx.h1[0])) add('warning', p, 'h1', 'H1 text differs', { wp: trunc(wp.h1[0]), next: trunc(nx.h1[0]) });

  // Images: alt coverage must not regress
  if (nx.images.missingAlt > wp.images.missingAlt) add('warning', p, 'img-alt', `Images without alt: WordPress ${wp.images.missingAlt}/${wp.images.total}, Next ${nx.images.missingAlt}/${nx.images.total}`, { next: nx.images.missingSamples.join(' ') });

  // JSON-LD types and key fields
  const wpTypes = wp.jsonld.types.filter((t) => !HELPER_TYPES.has(t)); const nxTypes = new Set(nx.jsonld.types);
  const nxHasLocal = [...nxTypes].some((t) => LOCAL_TYPES.has(t));
  const nxHasOrg = ORG_LIKE([...nxTypes]);
  const isHome = p === '/';
  const siteLevelOnHome = [];
  for (const t of wpTypes) {
    if (nxTypes.has(t)) continue;
    if (LOCAL_TYPES.has(t) && nxHasLocal) continue;
    if (t === 'Organization' && nxHasOrg) continue;
    // Yoast repeats the site entities on every page; Google only needs Organization/WebSite on the home page.
    if (!isHome && (t === 'WebSite' || t === 'Organization' || LOCAL_TYPES.has(t))) { siteLevelOnHome.push(t); continue; }
    if (t === 'AggregateRating' || t === 'Review') {
      const wasSelf = (wp.jsonld.issues || []).some((i) => i.field === 'jsonld:self-serving-review');
      if (wasSelf) { add('info', p, 'jsonld:types', `${t} dropped on Next (was self-serving review markup; correct)`); continue; }
    }
    if (t === 'SearchAction') { add('info', p, 'jsonld:types', 'SearchAction dropped (fine unless the site has search)'); continue; }
    const imp = (IMPORTANT_TYPES.has(t) || LOCAL_TYPES.has(t)) && t !== 'Person';
    add(imp ? 'blocker' : 'warning', p, 'jsonld:types', `JSON-LD type ${t} missing on Next`, { wp: wpTypes.join(', '), next: [...nxTypes].filter((x) => !HELPER_TYPES.has(x)).join(', ') });
  }
  if (siteLevelOnHome.length) add('info', p, 'jsonld:site-entities', `Site-level types not repeated on this page (${siteLevelOnHome.join(', ')}); fine when the home page carries them`);
  const wpOrg = pickKey(wp._ldNodes || [], ORG_LIKE)[0]; const nxOrg = pickKey(nx._ldNodes || [], ORG_LIKE)[0];
  if (wpOrg && nxOrg) {
    const a = nap(wpOrg); const b = nap(nxOrg);
    for (const k of ['name', 'telephone', 'street', 'postalCode', 'locality']) {
      if (a[k] && b[k] && loose(a[k]) !== loose(b[k])) add('warning', p, `jsonld:nap:${k}`, `Organization/LocalBusiness ${k} differs (NAP must match the footer and Google Business Profile)`, { wp: a[k], next: b[k] });
      else if (a[k] && !b[k]) add('warning', p, `jsonld:nap:${k}`, `Organization/LocalBusiness ${k} missing on Next`, { wp: a[k] });
    }
    const lostSame = a.sameAs.filter((s) => !b.sameAs.includes(s));
    if (lostSame.length) add('warning', p, 'jsonld:sameAs', `sameAs profiles missing on Next: ${lostSame.slice(0, 5).join(', ')}`);
  }
  const crumbs = (r) => {
    const bl = pickKey(r._ldNodes || [], (t) => t.includes('BreadcrumbList'))[0];
    if (!bl || !Array.isArray(bl.itemListElement)) return null;
    return bl.itemListElement.map((li) => clean(String(li.name || (li.item && li.item.name) || ''))).filter(Boolean);
  };
  const wc = crumbs(wp); const nc = crumbs(nx);
  if (wc && nc && loose(wc.join(' > ')) !== loose(nc.join(' > '))) add('warning', p, 'jsonld:breadcrumb', 'Breadcrumb trail differs', { wp: wc.join(' > '), next: nc.join(' > ') });
  const art = (r) => pickKey(r._ldNodes || [], (t) => t.some((x) => /Article|BlogPosting/.test(x)))[0];
  const wa = art(wp); const na = art(nx);
  if (wa && na) {
    const d = (v) => String(v || '').slice(0, 10);
    if (d(wa.datePublished) && d(wa.datePublished) !== d(na.datePublished)) add('warning', p, 'jsonld:datePublished', 'Article datePublished differs', { wp: d(wa.datePublished), next: d(na.datePublished) || null });
  }
}

function auditPage(rec, ctx, side) {
  // Single-site checks (run on the Next side in --compare, on --base in --extract).
  const p = rec.path;
  if (rec.error) { add('blocker', p, 'status', `Fetch failed: ${rec.error}`); return; }
  if (rec.status !== 200) { if (side === 'extract') add(rec.status >= 400 ? 'warning' : 'info', p, 'status', `Status ${rec.status}`); return; }
  if (!rec.contentType || !/html/.test(rec.contentType)) return;
  if (!rec.title) add('blocker', p, 'title', 'No <title>');
  else if (rec.title.length > 65) add('info', p, 'title', `Title is ${rec.title.length} characters; Google usually truncates around 60`);
  if (rec.titleCount > 1) add('warning', p, 'title', `${rec.titleCount} <title> elements outside SVG`);
  if (!rec.description) add(side === 'extract' ? 'warning' : 'info', p, 'description', 'No meta description');
  else if (rec.description.length > 160) add('info', p, 'description', `Description is ${rec.description.length} characters; snippets usually cut around 155-160`);
  if (!rec.canonical) add('warning', p, 'canonical', 'No canonical link');
  else if (ctx.siteUrl) {
    try { if (new URL(rec.canonical).origin !== ctx.siteUrl) add('blocker', p, 'canonical', `Canonical host is ${new URL(rec.canonical).origin}, expected ${ctx.siteUrl} (set metadataBase)`); } catch { /* ignore */ }
  }
  if (rec.canonical && !samePath(rec.canonical, rec.finalUrl, ctx.nextBase, ctx.nextBase)) add('info', p, 'canonical', `Canonical points elsewhere: ${pathKey(rec.canonical, ctx.nextBase)}`);
  const ogUrl = firstOf(rec.og, 'og:url');
  if (ogUrl && ctx.siteUrl) { try { if (new URL(ogUrl).origin !== ctx.siteUrl) add('warning', p, 'og:url', `og:url host is ${new URL(ogUrl).origin}, expected ${ctx.siteUrl}`); } catch { /* ignore */ } }
  const ogImg = firstOf(rec.og, 'og:image');
  if (ogImg && !/^https?:\/\//.test(ogImg)) add('warning', p, 'og:image', 'og:image is not an absolute URL (social scrapers need https://...)', { next: ogImg });
  if (!rec.h1.length) { if (side !== 'next') add('warning', p, 'h1', 'No H1'); }
  else if (rec.h1.length > 1) add('info', p, 'h1', `${rec.h1.length} H1 elements`);
  if (rec.images.missingAlt && side !== 'next') add('info', p, 'img-alt', `${rec.images.missingAlt} of ${rec.images.total} images have no alt attribute`, { next: rec.images.missingSamples.join(' ') });
  for (const i of rec.jsonld.issues) add(i.severity, p, i.field, i.msg);
  if (rec.metadataInBody) add('info', p, 'streaming', 'Metadata appears in <body> for a normal user agent (Next 16 streams it for JS-capable bots on dynamic pages; Google renders it). Checked separately for HTML-limited bots.');
  if (rec.bot) {
    if (rec.bot.error) add('warning', p, 'bot-head', `Second fetch as ${BOT_UA} failed: ${rec.bot.error}`);
    else {
      const miss = ['titleInHead', 'descriptionInHead', 'canonicalInHead', 'ogTitleInHead'].filter((k) => !rec.bot[k] && (k !== 'descriptionInHead' || rec.description) && (k !== 'canonicalInHead' || rec.canonical) && (k !== 'ogTitleInHead' || firstOf(rec.og, 'og:title')));
      if (miss.length) add('blocker', p, 'bot-head', `As ${BOT_UA}, these are not in <head>: ${miss.map((m) => m.replace('InHead', '')).join(', ')}. Social previews will break; check htmlLimitedBots in next.config`);
      if (rec.bot.title && rec.title && rec.bot.title !== rec.title) add('warning', p, 'bot-head', 'Title differs between the normal and the bot fetch', { wp: trunc(rec.title), next: trunc(rec.bot.title) });
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------

function readConfig(file) {
  const f = file || 'wp2next.json';
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { if (file) log(`seo-scan: warning: could not read ${file}`); return {}; }
}

async function resolvePaths(args, primaryBase, primarySide, sitemap) {
  let list = [];
  let source = '';
  const fromLines = (txt) => txt.split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean).map((l) => (/^https?:\/\//i.test(l) ? pathKey(l, primaryBase) : (l.startsWith('/') ? l : `/${l}`)));
  if (args.urls && /^https?:\/\//i.test(args.urls)) {
    const res = await fetchPage(args.urls, { headersFor: (o) => (o === primaryBase ? (primarySide === 'wp' ? args.wpHeaders : args.nextHeaders) : {}) });
    if (res.error || res.status !== 200) fail(`--urls ${args.urls}: ${res.error || `status ${res.status}`}`);
    if (/<sitemapindex\b/i.test(res.body)) {
      const sm = await readSitemaps(new URL(args.urls).origin, primarySide, { sitemaps: [args.urls] });
      list = sm.paths; source = `sitemap index ${args.urls}`;
    } else if (/<urlset\b/i.test(res.body)) {
      list = [...res.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/gi)].map((m) => pathKey(decodeEntities(m[1].trim()), primaryBase));
      source = `sitemap ${args.urls}`;
    } else { list = [pathKey(args.urls, primaryBase)]; source = 'single URL'; }
  } else if (args.urls) {
    try { list = fromLines(fs.readFileSync(args.urls, 'utf8')); source = args.urls; } catch (e) { fail(`--urls ${args.urls}: ${e.message}`); }
  } else if (fs.existsSync('content/urls.txt')) {
    list = fromLines(fs.readFileSync('content/urls.txt', 'utf8')); source = 'content/urls.txt';
  } else if (sitemap && sitemap.paths.length) {
    list = sitemap.paths; source = `${primarySide === 'wp' ? 'WordPress' : 'site'} sitemap`;
  } else source = 'home page only (no --urls, no content/urls.txt, no sitemap found)';
  list = ['/', ...list];
  list = [...new Set(list)];
  const total = list.length;
  if (list.length > args.max) list = list.slice(0, args.max);
  return { paths: list, source, truncated: total > list.length, total };
}

function isInternal(p, routes) { return routes.some((r) => p === r.slice(0, -1) || p.startsWith(r)); }

async function checkInternalRoutes(ctx, nextSitemap, nextRobots) {
  const out = [];
  for (const r of ARGS.internalRoutes) {
    const inSitemap = nextSitemap.paths.filter((p) => isInternal(p, [r]));
    if (inSitemap.length) add('blocker', r, 'internal-route', `Internal route is in the sitemap (${inSitemap.slice(0, 3).join(', ')}); build sitemap.ts from CMS content only`);
    // /components/ must be disallowed. /brand/ must NOT be: Google only sees a noindex on a page it may
    // fetch, and the guide can be shared outside (references/brand/brand-guide-routes.md).
    if (nextRobots.status === 200) {
      const allowed = robotsAllows(nextRobots, 'Googlebot', r);
      if (r === '/brand/' && !allowed) add('warning', r, 'internal-route', 'robots.txt disallows /brand/: remove it so crawlers can see the noindex (a blocked URL that is linked from outside can still be indexed)');
      else if (r !== '/brand/' && allowed) add('warning', r, 'internal-route', `robots.txt does not disallow ${r} (process rule: disallow /components/; /brand/ stays crawlable so its noindex is seen)`);
    }
    const rec = await scanPage(ctx.nextBase, r, 'next');
    const row = { route: r, status: rec.status, finalPath: rec.finalPath, error: rec.error, noindexMeta: false, noindexHeader: false };
    if (rec.status === 200) {
      row.noindexMeta = /noindex|\bnone\b/i.test(`${rec.robots?.meta || ''} ${rec.robots?.googlebot || ''}`);
      row.noindexHeader = /noindex/i.test(rec.robots?.header || '');
      if (!row.noindexMeta && !row.noindexHeader) add('blocker', r, 'internal-route', `${r} is reachable (200${rec.redirects.length ? ` via ${rec.finalPath}` : ''}) with no noindex: add robots metadata in its layout and the X-Robots-Tag header in next.config headers()`);
      else if (!row.noindexHeader) add('warning', r, 'internal-route', `${r} has noindex metadata but no X-Robots-Tag header (the header also covers downloadable files)`);
      else if (!row.noindexMeta) add('info', r, 'internal-route', `${r} sends X-Robots-Tag noindex; robots metadata in the layout is missing (belt and braces)`);
      else add('info', r, 'internal-route', `${r} is switched on and carries noindex (meta + header)`);
    } else if (rec.status === 404) add('info', r, 'internal-route', `${r} answers 404 (switched off)`);
    else add('info', r, 'internal-route', `${r} answers ${rec.status ?? rec.error}`);
    out.push(row);
  }
  return out;
}

function detectLoginWall(rec) {
  if (!rec) return false;
  const vercel = rec.status === 401 || rec.status === 403;
  const toLogin = (rec.chain || rec.redirects || []).some((r) => /vercel\.com\/(login|sso)|_vercel_sso|sso-api/i.test(r.location));
  return vercel || toLogin;
}

async function main() {
  ARGS = parseArgs(process.argv.slice(2));
  const cfg = readConfig(ARGS.config);
  // --extract may be pointed at the WordPress baseline, so it only checks hosts when --site-url is given.
  const cfgSite = cfg.domain ? `https://${String(cfg.domain).replace(/^https?:\/\//, '').replace(/\/.*$/, '')}` : null;
  const siteUrl = ARGS.siteUrl ? originOf(ARGS.siteUrl, '--site-url') : (ARGS.mode === 'compare' ? cfgSite : null);
  const aiExpected = ARGS.aiPolicy || cfg.seo?.aiCrawlers || null;
  if (ARGS.allow) {
    try {
      ALLOW = fs.readFileSync(ARGS.allow, 'utf8').split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean).map((l) => { const [p, ...f] = l.split(/\s+/); return { path: p, field: f.join(' ') }; }).filter((a) => a.field);
    } catch (e) { fail(`--allow ${ARGS.allow}: ${e.message}`); }
  }
  const compare = ARGS.mode === 'compare';
  const ctx = { wpBase: ARGS.wpBase, nextBase: ARGS.nextBase, siteUrl };
  if (ARGS.headerNames.length) log(`seo-scan: sending ${ARGS.headerNames.join('; ')} (values hidden)`);

  // Reachability + login wall
  const homeProbe = await fetchPage(`${ARGS.nextBase}/`, { headersFor: (o) => (o === ARGS.nextBase ? ARGS.nextHeaders : {}) });
  if (homeProbe.error) fail(`${ARGS.nextBase} is not reachable: ${homeProbe.error}`);
  const isVercel = homeProbe.headers && (String(homeProbe.headers.server || '').toLowerCase().includes('vercel') || homeProbe.headers['x-vercel-id']);
  if (detectLoginWall(homeProbe) && !(isVercel || homeProbe.chain.length)) {
    fail(`${ARGS.nextBase} answers ${homeProbe.status}: the site needs authentication. Pass the needed header with --header 'Name: env:VAR'.`);
  }
  if (detectLoginWall(homeProbe)) {
    const sent = 'x-vercel-protection-bypass' in ARGS.nextHeaders;
    fail(`${ARGS.nextBase} answers ${homeProbe.status} / a login redirect: Vercel Deployment Protection is on.
${sent ? 'The bypass header was sent but not accepted: check the secret belongs to THIS project.\n' : ''}Fix one of:
  1. Store the project's Protection Bypass for Automation secret: secrets.py put VERCEL_AUTOMATION_BYPASS_SECRET,
     then run: secrets.py run -- node seo-scan.mjs ... (sent to the Next base only, never printed)
  2. Scan a local production build instead: next build && next start, --next-base http://localhost:3000`);
  }
  if (compare) {
    const wpProbe = await fetchPage(`${ARGS.wpBase}/`, { headersFor: (o) => (o === ARGS.wpBase ? ARGS.wpHeaders : {}) });
    if (wpProbe.error) fail(`${ARGS.wpBase} is not reachable: ${wpProbe.error}`);
  }

  log('seo-scan: robots.txt and sitemaps...');
  const nextRobots = await fetchRobots(ARGS.nextBase, 'next');
  const nextSitemap = await readSitemaps(ARGS.nextBase, 'next', nextRobots);
  let wpRobots = null; let wpSitemap = null;
  if (compare) { wpRobots = await fetchRobots(ARGS.wpBase, 'wp'); wpSitemap = await readSitemaps(ARGS.wpBase, 'wp', wpRobots); }

  const primaryBase = compare ? ARGS.wpBase : ARGS.nextBase;
  const urlSet = await resolvePaths(ARGS, primaryBase, compare ? 'wp' : 'next', compare ? wpSitemap : nextSitemap);
  const paths = urlSet.paths.filter((p) => !isInternal(p, ARGS.internalRoutes));
  log(`seo-scan: ${paths.length} page(s) from ${urlSet.source}${urlSet.truncated ? ` (first ${ARGS.max} of ${urlSet.total})` : ''}`);

  const nextPages = await pool(paths, ARGS.concurrency, (p) => scanPage(ARGS.nextBase, p, 'next'));
  if (ARGS.botFetch) {
    await pool(nextPages, ARGS.concurrency, async (r) => { r.bot = await botCheck(ARGS.nextBase, r); });
  }
  let wpPages = [];
  if (compare) wpPages = await pool(paths, ARGS.concurrency, (p) => scanPage(ARGS.wpBase, p, 'wp'));

  // Site-wide noindex detection
  const ok = (arr) => arr.filter((r) => r.status === 200 && r.robots);
  const sitewide = (arr, robots) => {
    const o = ok(arr);
    const allNoindex = o.length > 0 && o.filter((r) => r.robots.noindex).length / o.length >= 0.9;
    const disallowAll = robots && robots.status === 200 && !robotsAllows(robots, 'Googlebot', '/');
    return { allNoindex, disallowAll, on: allNoindex || disallowAll };
  };
  const nxSW = sitewide(nextPages, nextRobots);
  ctx.nextSitewideNoindex = nxSW.on;
  if (nxSW.on) {
    const what = [nxSW.allNoindex && 'every page is noindex', nxSW.disallowAll && 'robots.txt blocks Googlebot from /'].filter(Boolean).join(' and ');
    if (ARGS.prelaunch) add('info', '*', 'prelaunch', `Next build is not indexable (${what}): expected before launch (NEXT_PUBLIC_SITE_INDEXABLE unset). Per-page robots comparison skipped; for a full robots check, build locally with NEXT_PUBLIC_SITE_INDEXABLE=true and rerun without --prelaunch.`);
    else add('blocker', '*', 'robots', `Next build is not indexable: ${what}. If this is the pre-launch gate, rerun with --prelaunch; otherwise set NEXT_PUBLIC_SITE_INDEXABLE=true and redeploy.`);
  }
  if (compare) {
    const wpSW = sitewide(wpPages, wpRobots);
    ctx.wpSitewideNoindex = wpSW.on;
    if (wpSW.on) add('warning', '*', 'robots', 'WordPress baseline is noindex site-wide (Settings → Reading → "Discourage search engines" is often on in Local copies). Per-page robots comparison skipped; compare against the live site (--wp-base https://<domain>) to check per-page robots.');
  }

  // Page checks
  if (compare) for (let i = 0; i < paths.length; i++) comparePage(wpPages[i], nextPages[i], ctx);
  for (const r of nextPages) auditPage(r, ctx, compare ? 'next' : 'extract');

  // Duplicate titles/descriptions (Next/extract side)
  const dup = (field) => {
    const m = new Map();
    for (const r of nextPages) if (r.status === 200 && r[field] && !r.robots?.noindex && !r.redirects.length) (m.get(r[field]) || m.set(r[field], []).get(r[field])).push(r.path);
    for (const [v, ps] of m) if (ps.length > 1) add('warning', ps[0], `duplicate-${field}`, `Same ${field} on ${ps.length} pages: ${ps.slice(0, 5).join(', ')}`, { next: trunc(v) });
  };
  if (!nxSW.on) { dup('title'); dup('description'); }

  // hreflang reciprocity within the scanned set (Next side)
  const byPath = new Map(nextPages.map((r) => [r.finalPath, r]));
  for (const r of nextPages) for (const h of r.hreflang || []) {
    const target = byPath.get(pathKey(h.href, ARGS.nextBase));
    if (target && target !== r && !(target.hreflang || []).some((x) => pathKey(x.href, ARGS.nextBase) === r.finalPath)) add('warning', r.path, 'hreflang', `hreflang ${h.hreflang} → ${target.path} is not reciprocated`);
  }

  // Sitemaps
  const sitemapReport = { next: { files: nextSitemap.files, count: nextSitemap.paths.length, images: nextSitemap.images, hosts: nextSitemap.hosts } };
  if (!nextSitemap.paths.length) add(nxSW.on && ARGS.prelaunch ? 'warning' : 'blocker', '/sitemap.xml', 'sitemap', 'No sitemap found on Next (tried robots.txt Sitemap lines, /sitemap_index.xml, /sitemap.xml, /wp-sitemap.xml)');
  if (siteUrl && nextSitemap.hosts.some((h) => h && h !== siteUrl)) add('warning', '/sitemap.xml', 'sitemap', `Sitemap URLs use ${nextSitemap.hosts.filter((h) => h !== siteUrl).join(', ')}, expected ${siteUrl}`);
  const nextSmSet = new Set(nextSitemap.paths);
  // Every indexable 200 page we scanned should be in the sitemap, and nothing noindex/redirecting should be.
  if (nextSitemap.paths.length && !nxSW.on) {
    for (const r of nextPages) {
      if (r.status === 200 && !r.redirects.length && r.robots && !r.robots.noindex && !nextSmSet.has(r.path) && !(compare && wpSitemap.paths.includes(r.path)) && (!r.canonical || samePath(r.canonical, r.finalUrl, ARGS.nextBase, ARGS.nextBase))) add('warning', r.path, 'sitemap', 'Indexable page is not in the Next sitemap');
      if (nextSmSet.has(r.path) && (r.status !== 200 || r.redirects.length || r.robots?.noindex)) add('warning', r.path, 'sitemap', `In the sitemap but ${r.redirects.length ? `redirects to ${r.finalPath}` : r.status !== 200 ? `answers ${r.status}` : 'is noindex'}`);
    }
  }
  if (compare) {
    sitemapReport.wp = { files: wpSitemap.files, count: wpSitemap.paths.length, images: wpSitemap.images };
    // Expected = WP sitemap paths that are indexable on WP, minus internal routes.
    const wpNoindex = new Set(wpPages.filter((r) => r.robots?.noindex).map((r) => r.path));
    const expected = wpSitemap.paths.filter((p) => !isInternal(p, ARGS.internalRoutes) && !wpNoindex.has(p));
    const missing = expected.filter((p) => !nextSmSet.has(p));
    const scannedNext = new Map(nextPages.map((r) => [r.path, r]));
    const toProbe = missing.filter((p) => !scannedNext.has(p)).slice(0, 200);
    const probed = await pool(toProbe, ARGS.concurrency, (p) => scanPage(ARGS.nextBase, p, 'next'));
    probed.forEach((r) => scannedNext.set(r.path, r));
    const missingRows = [];
    if (nextSitemap.paths.length) {
      for (const p of missing) {
        const r = scannedNext.get(p);
        if (!r) { missingRows.push({ path: p, next: 'not probed (over 200)' }); continue; }
        if (r.status === 200 && !r.redirects.length) { add(nxSW.on ? 'warning' : 'blocker', p, 'sitemap', 'In the WordPress sitemap, answers 200 on Next, but missing from the Next sitemap'); missingRows.push({ path: p, next: '200, not in sitemap' }); }
        else if (r.redirects.length && r.status === 200) { add('info', p, 'sitemap', `Not in the Next sitemap; redirects to ${r.finalPath} (correct)`); missingRows.push({ path: p, next: `redirect → ${r.finalPath}` }); }
        else { if (!paths.includes(p)) add('blocker', p, 'status', `In the WordPress sitemap but answers ${r.status ?? r.error} on Next`); missingRows.push({ path: p, next: String(r.status ?? r.error) }); }
      }
    }
    const extra = nextSitemap.paths.filter((p) => !wpSitemap.paths.includes(p));
    sitemapReport.missingFromNext = missingRows;
    sitemapReport.extraOnNext = extra;
    if (extra.length) add('info', '/sitemap.xml', 'sitemap', `${extra.length} URL(s) in the Next sitemap that WordPress did not list: ${extra.slice(0, 5).join(', ')}${extra.length > 5 ? ', ...' : ''}`);
    if (wpSitemap.images && !nextSitemap.images) add('info', '/sitemap.xml', 'sitemap', `WordPress sitemap lists ${wpSitemap.images} image entries; the Next sitemap lists none (add images to sitemap.ts entries)`);
    if (!wpSitemap.paths.length) add('warning', '/sitemap.xml', 'sitemap', 'No WordPress sitemap found; the URL set came from --urls / content/urls.txt only');
  }

  // robots.txt
  const robotsReport = { next: { status: nextRobots.status, sitemaps: nextRobots.sitemaps, groups: nextRobots.groups } };
  if (nextRobots.status !== 200) add('warning', '/robots.txt', 'robots.txt', `Next robots.txt answers ${nextRobots.status ?? nextRobots.error}`);
  else {
    if (!nxSW.disallowAll) {
      for (const bot of ['Googlebot', 'Bingbot']) if (!robotsAllows(nextRobots, bot, '/')) add('blocker', '/robots.txt', 'robots.txt', `robots.txt blocks ${bot}`);
      for (const asset of ['/_next/static/x.css', '/_next/image']) if (!robotsAllows(nextRobots, 'Googlebot', asset)) add('blocker', '/robots.txt', 'robots.txt', `robots.txt blocks ${asset.replace('/x.css', '/')} (Google needs CSS/JS/images to render)`);
    }
    if (!nextRobots.sitemaps.length) add('warning', '/robots.txt', 'robots.txt', 'No Sitemap: line');
    else if (siteUrl && nextRobots.sitemaps.some((s) => { try { return new URL(s).origin !== siteUrl; } catch { return true; } })) add('warning', '/robots.txt', 'robots.txt', `Sitemap line is not on ${siteUrl}: ${nextRobots.sitemaps.join(', ')}`);
    const ai = aiPolicyOf(nextRobots);
    robotsReport.next.aiPolicy = ai;
    if (aiExpected && aiExpected !== 'undecided' && !nxSW.disallowAll && ai.policy !== aiExpected) add('warning', '/robots.txt', 'ai-crawlers', `robots.txt AI crawler policy looks like "${ai.policy}", wp2next.json seo.aiCrawlers says "${aiExpected}"`, { next: `training blocked: ${ai.blockedTraining.join(', ') || 'none'}; retrieval blocked: ${ai.blockedRetrieval.join(', ') || 'none'}` });
    else if (!aiExpected || aiExpected === 'undecided') add('info', '/robots.txt', 'ai-crawlers', `AI crawler policy detected: ${ai.policy}. The user has not chosen one yet (seo.aiCrawlers); ask, never decide for them.`);
  }
  if (compare) {
    robotsReport.wp = { status: wpRobots.status, sitemaps: wpRobots.sitemaps, groups: wpRobots.groups, aiPolicy: wpRobots.status === 200 ? aiPolicyOf(wpRobots) : null };
    if (wpRobots.status === 200 && nextRobots.status === 200 && !nxSW.disallowAll) {
      const wpStar = (wpRobots.groups.find((g) => g.agents.includes('*'))?.rules || []).filter((r) => r.type === 'disallow' && r.path && !/^\/wp-(admin|includes|json|login)|xmlrpc|\?s=|\/feed/.test(r.path));
      for (const r of wpStar) if (robotsAllows(nextRobots, 'Googlebot', r.path.replace(/\*.*$/, '').replace(/\$$/, '') || '/')) add('warning', '/robots.txt', 'robots.txt', `WordPress disallowed ${r.path}; Next allows it (intended?)`);
    }
  }

  // Internal routes
  const internal = await checkInternalRoutes(ctx, nextSitemap, nextRobots);

  // Strip private fields and write reports
  for (const r of [...nextPages, ...wpPages]) delete r._ldNodes;
  const date = new Date().toISOString().slice(0, 10);
  const stem = `${compare ? 'parity' : 'extract'}-${date}${ARGS.label ? `-${ARGS.label}` : ''}`;
  fs.mkdirSync(ARGS.out, { recursive: true });
  collapseRepeats();
  const counts = { blocker: 0, warning: 0, info: 0, approved: 0 };
  for (const f of FINDINGS) counts[f.severity] = (counts[f.severity] || 0) + 1;
  const report = {
    tool: 'wp2next seo-scan', version: TOOL_VERSION, mode: ARGS.mode, date: new Date().toISOString(),
    wpBase: ARGS.wpBase, nextBase: ARGS.nextBase, siteUrl, prelaunch: ARGS.prelaunch,
    urlSource: urlSet.source, pagesScanned: paths.length, truncated: urlSet.truncated,
    extraHeaders: ARGS.headerNames, internalRoutes: ARGS.internalRoutes, aiPolicyExpected: aiExpected,
    counts, findings: FINDINGS.sort((a, b) => sevRank(a.severity) - sevRank(b.severity) || a.path.localeCompare(b.path)),
    sitemaps: sitemapReport, robots: robotsReport, internal,
    pages: compare ? paths.map((p, i) => ({ path: p, wp: wpPages[i], next: nextPages[i] })) : nextPages,
  };
  const jsonFile = path.join(ARGS.out, `${stem}.json`);
  const mdFile = path.join(ARGS.out, `${stem}.md`);
  fs.writeFileSync(jsonFile, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(mdFile, renderMd(report));
  log(`seo-scan: ${counts.blocker} blocker(s), ${counts.warning} warning(s), ${counts.info} info, ${counts.approved} approved`);
  process.stdout.write(`${mdFile}\n${jsonFile}\n`);
  process.exit(counts.blocker ? 2 : 0);
}
// The same finding on 3+ pages (e.g. a site-wide metadata default) becomes one row listing the pages.
function collapseRepeats() {
  const groups = new Map();
  for (const f of FINDINGS) {
    const k = JSON.stringify([f.severity, f.field, f.msg, f.wp ?? null, f.next ?? null]);
    (groups.get(k) || groups.set(k, []).get(k)).push(f);
  }
  const out = [];
  for (const fs2 of groups.values()) {
    if (fs2.length < 3) { out.push(...fs2); continue; }
    const ps = fs2.map((f) => f.path);
    out.push({ ...fs2[0], path: `${ps.length} pages: ${ps.slice(0, 6).join(', ')}${ps.length > 6 ? ', ...' : ''}`, paths: ps });
  }
  FINDINGS.length = 0; FINDINGS.push(...out);
}
function sevRank(s) { return { blocker: 0, warning: 1, approved: 2, info: 3 }[s] ?? 4; }

const esc = (s) => (s == null ? '' : String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' '));
function renderMd(r) {
  const L = [];
  const compare = r.mode === 'compare';
  L.push(`# SEO ${compare ? 'parity' : 'extract'} report: ${r.date.slice(0, 10)}`, '');
  if (compare) L.push(`- WordPress: ${r.wpBase}`, `- Next: ${r.nextBase}`); else L.push(`- Site: ${r.nextBase}`);
  L.push(`- Production origin expected in canonicals/sitemap: ${r.siteUrl || '(not set: pass --site-url or set domain in wp2next.json)'}`);
  L.push(`- Pages: ${r.pagesScanned} from ${r.urlSource}${r.truncated ? ' (truncated by --max)' : ''}`);
  if (r.prelaunch) L.push('- Pre-launch mode: site-wide noindex on Next is expected');
  if (r.extraHeaders.length) L.push(`- Extra request headers (values hidden): ${r.extraHeaders.join('; ')}`);
  L.push(`- Result: **${r.counts.blocker} blocker(s)**, ${r.counts.warning} warning(s), ${r.counts.approved} approved departure(s), ${r.counts.info} info`, '');
  L.push(compare
    ? 'A blocker stops launch until it is fixed or approved as a departure (wp2next.json `departures` + `--allow`). Read-only scan: nothing on either site was changed.'
    : 'Single-site checks. Read-only scan: nothing on the site was changed.', '');
  const HEADINGS = { blocker: 'Blockers', warning: 'Warnings', approved: 'Approved departures', info: 'Info' };
  for (const sev of ['blocker', 'warning', 'approved', 'info']) {
    const rows = r.findings.filter((f) => f.severity === sev);
    if (!rows.length) continue;
    L.push(`## ${HEADINGS[sev]} (${rows.length})`, '');
    L.push(compare ? '| Path | Field | Finding | WordPress | Next |' : '| Path | Field | Finding | Value |', compare ? '|---|---|---|---|---|' : '|---|---|---|---|');
    for (const f of rows.slice(0, 400)) L.push(compare ? `| ${esc(f.path)} | ${esc(f.field)} | ${esc(f.msg)} | ${esc(f.wp)} | ${esc(f.next)} |` : `| ${esc(f.path)} | ${esc(f.field)} | ${esc(f.msg)} | ${esc(f.next)} |`);
    if (rows.length > 400) L.push('', `(${rows.length - 400} more in the JSON report)`);
    L.push('');
  }
  L.push('## Sitemaps', '');
  const sm = r.sitemaps;
  L.push(`- Next: ${sm.next.count} URL(s) in ${sm.next.files.length} file(s) (${sm.next.files.slice(0, 5).join(', ') || 'none found'}); ${sm.next.images} image entries`);
  if (sm.wp) L.push(`- WordPress: ${sm.wp.count} URL(s) in ${sm.wp.files.length} file(s); ${sm.wp.images} image entries`);
  if (sm.missingFromNext?.length) {
    L.push('', '| WordPress sitemap URL missing from the Next sitemap | On Next |', '|---|---|');
    for (const m of sm.missingFromNext.slice(0, 200)) L.push(`| ${esc(m.path)} | ${esc(m.next)} |`);
  }
  if (sm.extraOnNext?.length) L.push('', `New on Next: ${sm.extraOnNext.slice(0, 30).map(esc).join(', ')}${sm.extraOnNext.length > 30 ? ', ...' : ''}`);
  L.push('', '## robots.txt', '');
  const rn = r.robots.next;
  L.push(`- Next: status ${rn.status}; Sitemap lines: ${rn.sitemaps.join(', ') || 'none'}; AI crawler policy: ${rn.aiPolicy ? rn.aiPolicy.policy : 'n/a'}${r.aiPolicyExpected ? ` (expected ${r.aiPolicyExpected})` : ''}`);
  if (r.robots.wp) L.push(`- WordPress: status ${r.robots.wp.status}; AI crawler policy: ${r.robots.wp.aiPolicy ? r.robots.wp.aiPolicy.policy : 'n/a'}`);
  L.push('', '## Internal routes', '', '| Route | Status | Final path | noindex meta | X-Robots-Tag noindex |', '|---|---|---|---|---|');
  for (const i of r.internal) L.push(`| ${esc(i.route)} | ${esc(i.status ?? i.error)} | ${esc(i.finalPath)} | ${i.status === 200 ? (i.noindexMeta ? 'yes' : 'no') : '-'} | ${i.status === 200 ? (i.noindexHeader ? 'yes' : 'no') : '-'} |`);
  L.push('', '## Pages', '');
  if (compare) {
    L.push('| Path | WP | Next | Title | Description | Canonical | Robots (WP → Next) | JSON-LD types (Next) | H1 | Alt missing (WP/Next) |', '|---|---|---|---|---|---|---|---|---|---|');
    for (const pg of r.pages) {
      const w = pg.wp; const n = pg.next;
      const eq = (a, b) => (a === b ? 'same' : (a && b ? (loose(a) === loose(b) ? 'typography' : 'differs') : (a ? 'missing' : (b ? 'added' : '-'))));
      if (w.status !== 200 || n.status !== 200) { L.push(`| ${esc(pg.path)} | ${w.status ?? 'err'} | ${n.status ?? 'err'} | - | - | - | - | - | - | - |`); continue; }
      L.push(`| ${esc(pg.path)} | ${w.status ?? 'err'} | ${n.status ?? 'err'}${n.redirects?.length ? ` → ${esc(n.finalPath)}` : ''} | ${eq(w.title, n.title)} | ${eq(w.description, n.description)} | ${n.canonicalCheck || '-'} | ${w.robots ? (w.robots.noindex ? 'noindex' : 'index') : '-'} → ${n.robots ? (n.robots.noindex ? 'noindex' : 'index') : '-'} | ${esc((n.jsonld?.types || []).filter((t) => !HELPER_TYPES.has(t)).join(', '))} | ${w.h1?.length ?? '-'}/${n.h1?.length ?? '-'} | ${w.images ? w.images.missingAlt : '-'}/${n.images ? n.images.missingAlt : '-'} |`);
    }
  } else {
    L.push('| Path | Status | Title | Description | Canonical | Robots | JSON-LD types | H1 | Alt missing | Bot head ok |', '|---|---|---|---|---|---|---|---|---|---|');
    for (const n of r.pages) {
      const bot = n.bot ? (n.bot.error ? 'err' : (n.bot.titleInHead && (n.bot.ogTitleInHead || !n.og?.['og:title']) ? 'yes' : 'no')) : '-';
      L.push(`| ${esc(n.path)} | ${n.status ?? 'err'}${n.redirects?.length ? ` → ${esc(n.finalPath)}` : ''} | ${esc(trunc(n.title, 60))} | ${n.description ? `${n.description.length} chars` : '-'} | ${n.canonical ? esc(pathKey(n.canonical, r.nextBase)) : '-'} | ${n.robots ? (n.robots.directives.join(', ') || 'default') : '-'} | ${esc((n.jsonld?.types || []).filter((t) => !HELPER_TYPES.has(t)).join(', '))} | ${n.h1?.length ?? '-'} | ${n.images ? `${n.images.missingAlt}/${n.images.total}` : '-'} | ${bot} |`);
    }
  }
  L.push('', 'Manual checks this scan cannot do: Google Rich Results Test (https://search.google.com/test/rich-results) on one page per template; Search Console "Search generative AI features" setting; Bing Webmaster Tools verification. See references/seo.md.', '');
  return `${L.join('\n')}\n`;
}

main().catch((e) => { process.stderr.write(`seo-scan: ${e.stack || e.message}\n`); process.exit(1); });

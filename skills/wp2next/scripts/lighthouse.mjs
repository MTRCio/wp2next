#!/usr/bin/env node
// wp2next lighthouse: lab scores for a list of pages, mobile and desktop, median of N runs.
//
//   node lighthouse.mjs --base https://acme.local --label wp            # WordPress baseline (phase 4)
//   node lighthouse.mjs --base http://localhost:3000 --label next       # Next prod build (next build && next start)
//   node lighthouse.mjs --base https://example.com --label next --psi   # + real-visitor field data (public sites only)
//
// Options:
//   --base URL          site root; page paths are joined to it (required unless every URL is absolute)
//   --label NAME        wp | next | any lowercase name (next-preview, next-prod ...)   [required]
//   --pages-ts FILE     read PAGES from apps/web/scripts/pages.ts (default when it exists)
//   --urls FILE         one path or URL per line; # comments allowed (instead of --pages-ts)
//   --runs N            runs per page and form factor; the median is kept (default 3)
//   --form LIST         mobile,desktop (default both)
//   --out DIR           output folder (default <repo>/.wp2next/lighthouse)
//   --psi               also fetch PageSpeed Insights field data (CrUX p75 LCP/CLS/INP). Key: env
//                       PSI_API_KEY (optional; inject with scripts/secrets.py run). Never printed.
//   --chrome PATH       Chrome/Chromium binary (else CHROME_PATH, an installed Chrome, or Playwright's Chromium)
//   --insecure          accept self-signed certificates (automatic for *.local, *.test and localhost)
//   --include-404       also measure the 404 probe page (/does-not-exist/), skipped by default
//   --no-vercel-bypass  don't use VERCEL_AUTOMATION_BYPASS_SECRET even when it is set (see below)
//   --dry-run           print the plan and exit; nothing is launched
//
// Protected Vercel deployments: when VERCEL_AUTOMATION_BYPASS_SECRET is in the environment (run the
// script under `secrets.py run --`), the script sends it once, as the x-vercel-protection-bypass header
// with x-vercel-set-bypass-cookie, to --base's own origin only. Vercel answers with a bypass cookie,
// which is set in the measuring Chrome for that exact host (host-only), so fonts, CDNs and trackers
// never see it. The value is never printed or written to the report. Not used for wp* labels.
//
// Writes <out>/<label>-<YYYY-MM-DD>.json:
//   { tool, version, label, date, base, runs, forms, lighthouseVersion, pages: { "/path/": { mobile: {perf, a11y,
//     bp, seo, lcp, cls, inp, tbt, runs, error?, field?}, desktop: {...} } }, medians: { mobile: {...}, desktop: {...} } }
// Scores 0-100; lcp, tbt, inp in ms; cls unitless. Lab runs cannot measure INP (it needs real interactions),
// so inp is the PageSpeed field value when --psi found one, else null.
//
// Needs `lighthouse` and `chrome-launcher` in the project (pnpm add -D -w lighthouse chrome-launcher).
// Exit codes: 0 ok, 1 every page failed, 2 usage error, 3 dependencies or Chrome missing.

import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const VERSION = 1;
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const CATS = { performance: 'perf', accessibility: 'a11y', 'best-practices': 'bp', seo: 'seo' };
const AUDITS = { 'largest-contentful-paint': 'lcp', 'cumulative-layout-shift': 'cls', 'total-blocking-time': 'tbt', 'interaction-to-next-paint': 'inp' };
const KEYS = ['perf', 'a11y', 'bp', 'seo', 'lcp', 'cls', 'inp', 'tbt'];

const log = (...a) => process.stderr.write(`${a.join(' ')}\n`);
const die = (msg, code = 2) => { log(`lighthouse: ${msg}`); process.exit(code); };

// ---------------------------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------------------------
function parseArgs(argv) {
  const a = { runs: 3, form: ['mobile', 'desktop'], psi: false, insecure: false, include404: false, dryRun: false, vercelBypass: true };
  const takes = new Set(['--base', '--label', '--pages-ts', '--urls', '--runs', '--form', '--out', '--chrome']);
  for (let i = 0; i < argv.length; i++) {
    let k = argv[i];
    let v;
    if (k.includes('=')) [k, v] = [k.slice(0, k.indexOf('=')), k.slice(k.indexOf('=') + 1)];
    if (takes.has(k) && v === undefined) {
      v = argv[++i];
      if (v === undefined || v.startsWith('--')) die(`${k} needs a value`);
    }
    switch (k) {
      case '-h': case '--help': a.help = true; break;
      case '--base': a.base = v; break;
      case '--label': a.label = v; break;
      case '--pages-ts': a.pagesTs = v; break;
      case '--urls': a.urls = v; break;
      case '--runs': a.runs = Number(v); break;
      case '--form': a.form = v.split(',').map((s) => s.trim()).filter(Boolean); break;
      case '--out': a.out = v; break;
      case '--chrome': a.chrome = v; break;
      case '--psi': a.psi = true; break;
      case '--insecure': a.insecure = true; break;
      case '--include-404': a.include404 = true; break;
      case '--no-vercel-bypass': a.vercelBypass = false; break;
      case '--dry-run': a.dryRun = true; break;
      default: die(`unknown option ${k} (see --help)`);
    }
  }
  return a;
}

function usage() {
  const src = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  const end = src.findIndex((l) => l.startsWith('import '));
  process.stdout.write(`${src.slice(1, end).map((l) => l.replace(/^\/\/ ?/, '')).join('\n').trim()}\n`);
}

function findRepoRoot(start) {
  let d = resolve(start);
  for (;;) {
    if (existsSync(join(d, 'wp2next.json')) || existsSync(join(d, 'pnpm-workspace.yaml'))) return d;
    const p = dirname(d);
    if (p === d) return resolve(start);
    d = p;
  }
}

// ---------------------------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------------------------
export function pagesFromTs(text) {
  const m = text.match(/export\s+const\s+PAGES[^=]*=\s*\[([\s\S]*?)\]/);
  if (!m) return [];
  const body = m[1].replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
  return [...body.matchAll(/(["'`])((?:(?!\1).)*)\1/g)].map((x) => x[2]).filter(Boolean);
}

function pagesFromFile(text) {
  return text.split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean);
}

function toUrl(base, p) {
  if (/^https?:\/\//i.test(p)) return new URL(p);
  if (!base) die(`"${p}" is a path; pass --base`);
  return new URL(p.startsWith('/') ? p : `/${p}`, base.endsWith('/') ? base : `${base}/`);
}

const localHost = (h) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || /\.(local|test|localhost)$/i.test(h);

// ---------------------------------------------------------------------------------------------
// Dependencies
// ---------------------------------------------------------------------------------------------
function candidateDirs(root) {
  const dirs = [];
  const up = (start) => { let d = resolve(start); for (;;) { dirs.push(d); const p = dirname(d); if (p === d) break; d = p; } };
  up(process.cwd());
  dirs.push(join(root, 'apps', 'web'));
  up(SCRIPT_DIR);
  for (const p of (process.env.NODE_PATH || '').split(platform() === 'win32' ? ';' : ':').filter(Boolean)) dirs.push(resolve(p, '..'));
  return [...new Set(dirs)];
}

async function importPkg(name, root) {
  for (const d of candidateDirs(root)) {
    const pj = join(d, 'node_modules', name, 'package.json');
    if (!existsSync(pj)) continue;
    const pkg = JSON.parse(readFileSync(pj, 'utf8'));
    let entry = pkg.main || 'index.js';
    const ex = pkg.exports?.['.'] ?? pkg.exports;
    if (typeof ex === 'string') entry = ex;
    else if (ex && typeof ex === 'object') entry = ex.import?.default || ex.import || ex.default || entry;
    if (typeof entry !== 'string') entry = pkg.main || 'index.js';
    const dir = join(d, 'node_modules', name);
    return { mod: await import(pathToFileURL(join(dir, entry)).href), dir, version: pkg.version };
  }
  return null;
}

function playwrightChromium() {
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH,
    platform() === 'darwin' ? join(homedir(), 'Library', 'Caches', 'ms-playwright') : null,
    platform() === 'linux' ? join(homedir(), '.cache', 'ms-playwright') : null,
    platform() === 'win32' && process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : null].filter(Boolean);
  const rel = {
    darwin: [['chrome-mac-arm64', 'Chromium.app/Contents/MacOS/Chromium'], ['chrome-mac', 'Chromium.app/Contents/MacOS/Chromium'],
      ['chrome-mac-arm64', 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'],
      ['chrome-mac-x64', 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing']],
    linux: [['chrome-linux', 'chrome'], ['chrome-linux64', 'chrome']],
    win32: [['chrome-win', 'chrome.exe'], ['chrome-win64', 'chrome.exe']],
  }[platform()] || [];
  for (const r of roots) {
    let entries = [];
    try { entries = readdirSync(r).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse(); } catch { continue; }
    for (const e of entries) for (const [a, b] of rel) { const p = join(r, e, a, b); if (existsSync(p)) return p; }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Measuring
// ---------------------------------------------------------------------------------------------
const median = (xs) => {
  const v = xs.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((p, q) => p - q);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const round = (k, v) => (v == null ? null : k === 'cls' ? Math.round(v * 1000) / 1000 : Math.round(v));

function pick(lhr) {
  const out = {};
  for (const [id, k] of Object.entries(CATS)) out[k] = lhr.categories?.[id]?.score == null ? null : lhr.categories[id].score * 100;
  for (const [id, k] of Object.entries(AUDITS)) {
    const n = lhr.audits?.[id]?.numericValue;
    out[k] = typeof n === 'number' && Number.isFinite(n) ? n : null;
  }
  return out;
}

const scrub = (s, key) => (key ? String(s).split(key).join('[key]') : String(s));

async function psiField(url, strategy, key) {
  const api = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  api.searchParams.set('url', url);
  api.searchParams.set('strategy', strategy);
  api.searchParams.set('category', 'performance');
  // The key goes in a header, not the URL, so it never lands in logs or error messages.
  const headers = key ? { 'X-Goog-Api-Key': key } : {};
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 90_000);
  try {
    const res = await fetch(api, { headers, signal: ctl.signal });
    if (!res.ok) return { error: `PageSpeed API HTTP ${res.status}${res.status === 429 ? ' (quota: set PSI_API_KEY)' : ''}` };
    const j = await res.json();
    const pickExp = (exp) => {
      const m = exp?.metrics;
      if (!m) return null;
      const p = (n) => (typeof m[n]?.percentile === 'number' ? m[n].percentile : null);
      const cls = p('CUMULATIVE_LAYOUT_SHIFT_SCORE');
      return { lcp: p('LARGEST_CONTENTFUL_PAINT_MS'), cls: cls == null ? null : cls / 100, inp: p('INTERACTION_TO_NEXT_PAINT'), category: exp.overall_category || null };
    };
    const own = j.loadingExperience && !j.loadingExperience.origin_fallback ? pickExp(j.loadingExperience) : null;
    if (own) return { ...own, scope: 'url' };
    const origin = pickExp(j.originLoadingExperience);
    if (origin) return { ...origin, scope: 'origin' };
    return { error: 'no field data (not enough real-visitor traffic in CrUX)' };
  } catch (e) {
    return { error: scrub(e.name === 'AbortError' ? 'PageSpeed API timed out' : e.message, key) };
  } finally {
    clearTimeout(t);
  }
}

// ---------------------------------------------------------------------------------------------
// Vercel Protection Bypass for Automation (checked 2026-12):
// https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation
// The secret goes out once, as a header, to the target origin. The cookie Vercel returns is set in
// Chrome as a host-only cookie for that origin, so no other host ever receives the secret or cookie.
// ---------------------------------------------------------------------------------------------
export function parseSetCookie(line, origin) {
  const parts = String(line).split(';');
  const pair = parts.shift() || '';
  const eq = pair.indexOf('=');
  if (eq < 1) return null;
  const c = { name: pair.slice(0, eq).trim(), value: pair.slice(eq + 1).trim(), url: `${origin}/`, path: '/' };
  for (const raw of parts) {
    const i = raw.indexOf('=');
    const k = (i < 0 ? raw : raw.slice(0, i)).trim().toLowerCase();
    const v = i < 0 ? '' : raw.slice(i + 1).trim();
    if (k === 'path' && v.startsWith('/')) c.path = v;
    else if (k === 'secure') c.secure = true;
    else if (k === 'httponly') c.httpOnly = true;
    else if (k === 'samesite' && /^(strict|lax|none)$/i.test(v)) c.sameSite = v[0].toUpperCase() + v.slice(1).toLowerCase();
    else if (k === 'max-age' && /^-?\d+$/.test(v)) c.expires = Math.floor(Date.now() / 1000) + Number(v);
    else if (k === 'expires' && c.expires === undefined && !Number.isNaN(Date.parse(v))) c.expires = Math.floor(Date.parse(v) / 1000);
    // Domain= is ignored on purpose: the cookie stays host-only (the target host, nothing wider).
  }
  return c;
}

async function vercelBypassCookies(url, secret) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 30_000);
  try {
    const res = await fetch(url, {
      headers: { 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' },
      redirect: 'manual', signal: ctl.signal,
    });
    const lines = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    const origin = new URL(url).origin;
    return { status: res.status, cookies: lines.map((l) => parseSetCookie(l, origin)).filter(Boolean) };
  } catch (e) {
    return { error: scrub(e.name === 'AbortError' ? 'timed out' : (e.cause?.code || e.message), secret) };
  } finally {
    clearTimeout(t);
  }
}

async function setChromeCookies(lhDir, port, cookies) {
  // puppeteer-core is a dependency of lighthouse; resolve it from lighthouse's own folder (npm or pnpm).
  let pptr;
  try {
    const req = createRequire(join(realpathSync(lhDir), 'package.json'));
    const mod = await import(pathToFileURL(req.resolve('puppeteer-core')).href);
    pptr = mod.connect ? mod : mod.default;
  } catch {
    return 'puppeteer-core (a lighthouse dependency) could not be loaded';
  }
  let browser;
  try {
    browser = await pptr.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null });
    const session = await browser.target().createCDPSession();
    await session.send('Storage.setCookies', { cookies });
    return null;
  } catch (e) {
    return `could not set the cookie in Chrome (${String(e.message || e).slice(0, 120)})`;
  } finally {
    try { await browser?.disconnect(); } catch { /* ignore */ }
  }
}

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------
async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.help) { usage(); return 0; }
  if (!a.label) die('--label is required (wp, next, ...)');
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(a.label)) die('--label: lowercase letters, digits and dashes');
  if (!Number.isInteger(a.runs) || a.runs < 1 || a.runs > 9) die('--runs must be 1-9');
  for (const f of a.form) if (!['mobile', 'desktop'].includes(f)) die(`--form: mobile and/or desktop, got "${f}"`);
  if (a.urls && a.pagesTs) die('pass --urls or --pages-ts, not both');
  if (a.base && !/^https?:\/\//i.test(a.base)) die('--base must start with http:// or https://');

  const root = findRepoRoot(process.cwd());
  let source; let list;
  if (a.urls) {
    if (!existsSync(a.urls)) die(`${a.urls} not found`);
    list = pagesFromFile(readFileSync(a.urls, 'utf8')); source = a.urls;
  } else {
    const ts = a.pagesTs || join(root, 'apps', 'web', 'scripts', 'pages.ts');
    if (existsSync(ts)) { list = pagesFromTs(readFileSync(ts, 'utf8')); source = ts; }
    else if (a.pagesTs) die(`${a.pagesTs} not found`);
    else { list = ['/']; source = 'default (home page only)'; }
  }
  if (!list.length) die(`no pages found in ${source}`);
  const skipped = [];
  const targets = [];
  for (const p of [...new Set(list)]) {
    const u = toUrl(a.base, p);
    const key = /^https?:/i.test(p) ? u.pathname + u.search : (p.startsWith('/') ? p : `/${p}`);
    if (!a.include404 && /does-not-exist/.test(key)) { skipped.push({ path: key, reason: '404 probe' }); continue; }
    targets.push({ key, url: u.href });
  }
  const hosts = new Set(targets.map((t) => new URL(t.url).hostname));
  const insecure = a.insecure || [...hosts].every(localHost);
  const outDir = resolve(a.out || join(root, '.wp2next', 'lighthouse'));
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const outFile = join(outDir, `${a.label}-${date}.json`);
  const psiKey = process.env.PSI_API_KEY || '';
  const psiOk = a.psi && ![...hosts].some(localHost);
  const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET || '';
  const baseOrigin = a.base ? new URL(a.base).origin : null;
  const wpRun = /^wp(-|$)/.test(a.label);
  let bypassPlan = 'off (VERCEL_AUTOMATION_BYPASS_SECRET not set)';
  if (bypassSecret) {
    if (!a.vercelBypass) bypassPlan = 'off (--no-vercel-bypass)';
    else if (wpRun) bypassPlan = 'off (never sent on a WordPress run)';
    else if (!baseOrigin) bypassPlan = 'off (needs --base: it is only sent to that origin)';
    else bypassPlan = `on: sent to ${baseOrigin} only (value hidden)`;
  }
  const bypassOn = bypassPlan.startsWith('on');
  const bypassTarget = bypassOn ? (targets.find((t) => new URL(t.url).origin === baseOrigin)?.url || `${baseOrigin}/`) : null;

  if (a.dryRun) {
    process.stdout.write(`${JSON.stringify({
      label: a.label, base: a.base || null, source, runs: a.runs, forms: a.form, insecure, out: outFile,
      psi: a.psi ? (psiOk ? `on (${psiKey ? 'API key set' : 'no API key: low shared quota'})` : 'skipped: local hosts have no field data') : 'off',
      vercelBypass: bypassPlan,
      pages: targets.map((t) => t.key), skipped,
    }, null, 2)}\n`);
    return 0;
  }

  const lh = await importPkg('lighthouse', root);
  const cl = await importPkg('chrome-launcher', root);
  if (!lh || !cl) {
    die([
      `${!lh ? 'lighthouse' : ''}${!lh && !cl ? ' and ' : ''}${!cl ? 'chrome-launcher' : ''} not found in this project's node_modules.`,
      'Install them as dev dependencies, from the repo root:',
      '  pnpm add -D -w lighthouse chrome-launcher',
      '(no pnpm workspace: npm i -D lighthouse chrome-launcher). Then run this script again.',
      'Details: references/lighthouse.md',
    ].join('\n'), 3);
  }
  const lighthouse = lh.mod.default || lh.mod;
  const launcher = cl.mod.launch ? cl.mod : cl.mod.default;
  let desktopConfig = null;
  if (a.form.includes('desktop')) {
    const p = join(lh.dir, 'core', 'config', 'desktop-config.js');
    if (existsSync(p)) desktopConfig = (await import(pathToFileURL(p).href)).default;
    else die(`this lighthouse version (${lh.version}) has no core/config/desktop-config.js; use lighthouse 10 or newer`, 3);
  }

  let chromePath = a.chrome || process.env.CHROME_PATH || undefined;
  if (!chromePath) {
    let found = [];
    try { found = launcher.Launcher?.getInstallations?.() || []; } catch { found = []; }
    if (!found.length) chromePath = playwrightChromium() || undefined;
  }
  const chromeFlags = ['--headless=new', '--no-first-run', '--disable-gpu'];
  if (insecure) chromeFlags.push('--ignore-certificate-errors');
  let chrome;
  try {
    chrome = await launcher.launch({ chromeFlags, ...(chromePath ? { chromePath } : {}) });
  } catch (e) {
    die(`could not start Chrome (${e.message}). Install Google Chrome, or pass --chrome /path/to/chrome, or run \`pnpm exec playwright install chromium\`.`, 3);
  }

  let bypassResult = bypassOn ? 'not set' : bypassPlan;
  if (bypassOn) {
    const pre = await vercelBypassCookies(bypassTarget, bypassSecret);
    if (pre.error) {
      bypassResult = `failed: ${pre.error}`;
      log(`lighthouse: Vercel bypass request to ${baseOrigin} failed (${pre.error}); measuring without it`);
    } else if (pre.status === 401 || pre.status === 403) {
      bypassResult = `not accepted (HTTP ${pre.status})`;
      log(`lighthouse: ${baseOrigin} rejected the bypass secret (HTTP ${pre.status}). Check that VERCEL_AUTOMATION_BYPASS_SECRET belongs to this Vercel project and was not regenerated. Measuring anyway; protected pages will show as errors.`);
    } else if (!pre.cookies.length) {
      bypassResult = `no cookie returned (HTTP ${pre.status}); the deployment may not be protected`;
      log(`lighthouse: ${baseOrigin} returned no bypass cookie (HTTP ${pre.status}); it may not be protected. Continuing.`);
    } else {
      const err = await setChromeCookies(lh.dir, chrome.port, pre.cookies);
      bypassResult = err ? `failed: ${err}` : `cookie set for ${baseOrigin} only`;
      log(err ? `lighthouse: Vercel bypass: ${err}; protected pages will show as errors` : `lighthouse: Vercel bypass cookie set for ${baseOrigin} only (value hidden)`);
    }
  }

  log(`lighthouse ${lh.version}: ${targets.length} page(s) x ${a.form.join('+')} x ${a.runs} run(s), label "${a.label}"${insecure && targets.some((t) => t.url.startsWith('https:')) ? ', self-signed certs accepted' : ''}`);
  const pages = {};
  let ok = 0;
  try {
    for (const t of targets) {
      pages[t.key] = {};
      for (const form of a.form) {
        const runs = [];
        let error = null;
        for (let i = 0; i < a.runs; i++) {
          try {
            const flags = { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: Object.keys(CATS) };
            const res = await lighthouse(t.url, flags, form === 'desktop' ? desktopConfig : undefined);
            const lhr = res?.lhr;
            if (!lhr) { error = 'no result'; break; }
            if (lhr.runtimeError) { error = `${lhr.runtimeError.code}: ${String(lhr.runtimeError.message || '').slice(0, 160)}`; break; }
            runs.push(pick(lhr));
          } catch (e) {
            error = String(e.message || e).slice(0, 200);
            break;
          }
        }
        const row = {};
        for (const k of KEYS) row[k] = round(k, median(runs.map((r) => r[k])));
        row.runs = runs.length;
        if (error && !runs.length) row.error = error;
        else if (error) row.warning = error;
        if (psiOk) {
          const f = await psiField(t.url, form, psiKey);
          row.field = f;
          if (row.inp == null && typeof f.inp === 'number') row.inp = f.inp;
        }
        pages[t.key][form] = row;
        if (runs.length) ok++;
        log(`  ${form.padEnd(7)} ${t.key}  ${row.error ? `ERROR ${row.error}` : `perf ${row.perf} a11y ${row.a11y} bp ${row.bp} seo ${row.seo} lcp ${row.lcp}ms cls ${row.cls} tbt ${row.tbt}ms`}`);
      }
    }
  } finally {
    try { await chrome.kill(); } catch { /* already gone */ }
  }

  const medians = {};
  for (const form of a.form) {
    medians[form] = {};
    for (const k of KEYS) medians[form][k] = round(k, median(Object.values(pages).map((p) => p[form]?.[k])));
  }
  const report = {
    tool: 'wp2next lighthouse', version: VERSION, label: a.label, date, base: a.base || null, runs: a.runs, forms: a.form,
    lighthouseVersion: lh.version, source: source.startsWith(root) ? source.slice(root.length + 1) : source,
    psi: a.psi ? (psiOk ? 'on' : 'skipped (local host)') : 'off',
    vercelBypass: bypassResult,
    pages, medians, skipped,
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
  log(`lighthouse: wrote ${outFile.startsWith(root) ? outFile.slice(root.length + 1) : outFile}`);
  process.stdout.write(`${JSON.stringify({ file: outFile, label: a.label, date, medians })}\n`);
  return ok ? 0 : 1;
}

const isMain = (() => { try { return realpathSync(resolve(process.argv[1] || '')) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) {
  main().then((code) => process.exit(code), (e) => { log(`lighthouse: ${e?.stack || e}`); process.exit(1); });
}

#!/usr/bin/env node
// wp2next compliance scan: automated gap scan for privacy, consent, accessibility, form consent and
// security hygiene. Read-only: it loads pages in a headless browser and writes a report. It never
// clicks consent banners, submits forms or changes the site.
//
// NOT LEGAL ADVICE. The report flags gaps for a human (and, where needed, a lawyer) to review.
//
// Requires playwright and @axe-core/playwright. In a wp2next repo they are devDependencies of apps/web:
//   pnpm --filter @<code>/web add -D playwright @axe-core/playwright && pnpm --filter @<code>/web exec playwright install chromium
// Anywhere else (e.g. scanning the WordPress baseline before a repo exists), use a scratch folder:
//   mkdir -p /tmp/wp2next-scan && cd /tmp/wp2next-scan && npm init -y >/dev/null \
//     && npm i playwright @axe-core/playwright && npx playwright install chromium
//   then pass --modules /tmp/wp2next-scan (or run the script from that folder).
//
// Usage:
//   node compliance-scan.mjs --base <url> [--urls <file|sitemap url>] [--regions us,eu-uk]
//        [--out .compliance/reports] [--ignore-https-errors] [--max 25] [--privacy-pages 5]
//        [--industry health,legal] [--label baseline] [--config wp2next.json] [--modules <dir>]
//        [--timeout 30000] [--settle 1500] [--no-axe]
//        [--header 'x-vercel-protection-bypass: env:VERCEL_AUTOMATION_BYPASS_SECRET'] [--no-vercel-bypass]
//        [--site-env production|preview|development] [--no-internal-routes]
//
// Internal routes (wp2next Next.js builds only): /brand/ and /components/ must either 404 (switched off
// with WP2NEXT_BRAND_ROUTE / WP2NEXT_COMPONENTS_ROUTE) or be served with X-Robots-Tag noindex plus a
// robots noindex meta tag. They must never be in the sitemap, and robots.txt should disallow them.
// Which state is expected comes from wp2next.json routes.{brand,components} (auto|on|off) and the
// deployment's environment (--site-env; the production domain is detected from wp2next.json domain).
//
// Protected Vercel previews: when VERCEL_AUTOMATION_BYPASS_SECRET is in the environment (run the scan
// under `secrets.py run`), the scanner sends it as x-vercel-protection-bypass, ONLY to --base's own
// origin (never to third-party tracker hosts). Header values are never printed or written to reports.
//
// Exit codes: 0 = report written, no high-severity findings; 2 = report written, high findings present;
//             1 = scan failed; 3 = playwright / axe / browser missing (install hint printed).

import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const TOOL_VERSION = '2.0.0';

// ---------------------------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------------------------

const HELP = `wp2next compliance scan (read-only; not legal advice)

  --base <url>            Site to scan, e.g. https://acme.local or http://localhost:3000 (required)
  --urls <file|url>       File with one path or URL per line, a sitemap URL (index sitemaps are
                          followed one level), or one page URL (home is always scanned too). Default: <base>/sitemap.xml, /wp-sitemap.xml,
                          /sitemap_index.xml, else just the home page.
  --regions <list>        Visitor regions, same values as wp2next.json compliance.regions: us,
                          us-<state> (e.g. us-ca), eu-uk (EEA, UK, Switzerland), canada, other.
                          Default: compliance.regions, else "us". eu-uk adds the pre-consent check;
                          us / a GPC state adds the Global Privacy Control check.
  --industry <list>       health, legal, finance, real-estate, alcohol-cannabis, education,
                          nonprofit, kids, none (default: wp2next.json compliance.industry)
  --out <dir>             Report folder (default .compliance/reports)
  --label <text>          Adds -<label> to the file name, e.g. baseline / prelaunch
  --max <n>               Max pages for accessibility, links and forms (default 25)
  --privacy-pages <n>     Pages also loaded in the EU and GPC contexts (default 5)
  --ignore-https-errors   Accept self-signed certificates (Local .local sites)
  --config <file>         wp2next.json to read regions/industry/CMP from (default ./wp2next.json)
  --modules <dir>         Folder whose node_modules has playwright + @axe-core/playwright
  --timeout <ms>          Per-page navigation timeout (default 30000)
  --settle <ms>           Extra wait after load for late tags (default 1500)
  --no-axe                Skip the accessibility scan (not recommended)
  --header '<Name>: <value>'
                          Extra request header, sent only to --base's origin (repeatable). Write
                          the value as env:VAR to read it from the environment, so secrets never
                          appear in the command line, e.g.
                          --header 'x-vercel-protection-bypass: env:VERCEL_AUTOMATION_BYPASS_SECRET'
                          Header values are never printed or written to the report.
  --no-vercel-bypass      Don't send VERCEL_AUTOMATION_BYPASS_SECRET automatically (it is sent as
                          x-vercel-protection-bypass, to --base only, whenever that variable is set)
  --site-env <env>        production, preview or development: the environment of the deployment
                          being scanned, used to decide whether /brand/ and /components/ should be
                          switched on. Default: production when --base is the wp2next.json domain,
                          else unknown (then only the noindex rules are checked)
  --no-internal-routes    Skip the /brand/ and /components/ checks
`;

function parseArgs(argv) {
  const a = { regions: null, industry: null, out: '.compliance/reports', max: 25, privacyPages: 5,
    timeout: 30000, settle: 1500, ignoreHttpsErrors: false, axe: true, label: '', config: null,
    modules: null, urls: null, base: null, headers: {}, headerNames: [], vercelBypass: true,
    siteEnv: null, internalRoutes: true };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) fail(`Missing value for ${k}`);
      return v;
    };
    switch (k) {
      case '--base': a.base = next(); break;
      case '--urls': a.urls = next(); break;
      case '--regions': a.regions = splitList(next()); break;
      case '--industry': a.industry = splitList(next()); break;
      case '--out': a.out = next(); break;
      case '--label': a.label = next().replace(/[^a-z0-9._-]+/gi, '-'); break;
      case '--max': a.max = toInt(next(), k); break;
      case '--privacy-pages': a.privacyPages = toInt(next(), k); break;
      case '--timeout': a.timeout = toInt(next(), k); break;
      case '--settle': a.settle = toInt(next(), k); break;
      case '--config': a.config = next(); break;
      case '--modules': a.modules = next(); break;
      case '--ignore-https-errors': a.ignoreHttpsErrors = true; break;
      case '--no-axe': a.axe = false; break;
      case '--header': addHeader(a, next()); break;
      case '--no-vercel-bypass': a.vercelBypass = false; break;
      case '--site-env': a.siteEnv = next().toLowerCase(); if (!['production', 'preview', 'development'].includes(a.siteEnv)) fail('--site-env must be production, preview or development'); break;
      case '--no-internal-routes': a.internalRoutes = false; break;
      case '-h': case '--help': process.stdout.write(HELP); process.exit(0);
      default: fail(`Unknown argument: ${k}\n\n${HELP}`);
    }
  }
  if (!a.base) fail(`--base is required\n\n${HELP}`);
  try {
    const u = new URL(a.base);
    if (!/^https?:$/.test(u.protocol)) throw new Error('protocol');
    a.base = u.origin;
  } catch { fail(`--base must be an http(s) URL, got: ${a.base}`); }
  for (const r of a.regions || []) if (!validRegion(r)) fail(`Unknown region "${r}". Use: ${REGION_HELP}`);
  for (const x of a.industry || []) if (!INDUSTRIES.includes(x)) fail(`Unknown industry "${x}". Use: ${INDUSTRIES.join(', ')}`);
  if ((a.industry || []).length > 1 && a.industry.includes('none')) fail('--industry none cannot be combined with other values');
  // Vercel Protection Bypass for Automation (https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (a.vercelBypass && bypass && !Object.keys(a.headers).some((h) => h === 'x-vercel-protection-bypass')) {
    a.headers['x-vercel-protection-bypass'] = bypass;
    a.headerNames.push('x-vercel-protection-bypass (from VERCEL_AUTOMATION_BYPASS_SECRET)');
  }
  return a;
}
const INDUSTRIES = ['health', 'legal', 'finance', 'real-estate', 'alcohol-cannabis', 'education', 'nonprofit', 'kids', 'none'];
const REGION_HELP = 'us, us-<state> (e.g. us-ca), eu-uk (also eu, eea, uk, ch), canada, other';
function validRegion(r) { return ['us', 'eu-uk', 'eu', 'eea', 'uk', 'ch', 'canada', 'other'].includes(r) || /^us-[a-z]{2}$/.test(r); }
// --header 'Name: value' or 'Name: env:VAR'. The value is kept in memory only; reports list header NAMES.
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
    if (!value) fail(`--header ${name}: environment variable ${m[1]} is not set (run the scan under secrets.py run, or export it)`);
    source = m[1];
  } else if (/bypass|token|secret|auth|key|cookie/.test(name)) {
    log(`compliance-scan: warning: ${name} was given on the command line, where shell history and process lists can see it; prefer env:VAR`);
  }
  a.headers[name] = value;
  a.headerNames.push(`${name} (from ${source})`);
}
function splitList(s) { return s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean); }
function toInt(s, k) { const n = Number.parseInt(s, 10); if (!(n >= 0)) fail(`${k} needs a number`); return n; }
function fail(msg, code = 1) { process.stderr.write(`compliance-scan: ${msg}\n`); process.exit(code); }
function log(msg) { process.stderr.write(`${msg}\n`); }

// ---------------------------------------------------------------------------------------------
// Dependency loading (clear error if missing)
// ---------------------------------------------------------------------------------------------

async function loadModule(names, searchDirs) {
  for (const name of names) {
    try { return { mod: await import(name), name }; } catch { /* try search dirs */ }
    for (const dir of searchDirs) {
      try {
        const req = createRequire(path.join(path.resolve(dir), 'noop.js'));
        const resolved = req.resolve(name);
        return { mod: await import(pathToFileURL(resolved).href), name, from: resolved };
      } catch { /* next */ }
    }
  }
  return null;
}

function missingDeps(what) {
  fail(`${what} is not installed where this script can find it.

In a wp2next repo (they are devDependencies of apps/web):
  pnpm --filter @<code>/web add -D playwright @axe-core/playwright
  pnpm --filter @<code>/web exec playwright install chromium
  node <skill>/scripts/compliance-scan.mjs --modules apps/web --base ...

Scanning without a repo (e.g. the WordPress baseline), use a scratch folder:
  mkdir -p /tmp/wp2next-scan && cd /tmp/wp2next-scan && npm init -y >/dev/null
  npm i playwright @axe-core/playwright && npx playwright install chromium
  node <skill>/scripts/compliance-scan.mjs --modules /tmp/wp2next-scan --base ...`, 3);
}

// ---------------------------------------------------------------------------------------------
// Signature tables (UNVERIFIED signatures are marked; confirm against a live site before relying)
// ---------------------------------------------------------------------------------------------

// c = category. ads/marketing = "sale/sharing" candidates (GPC); analytics/session-replay = need consent
// in the EU; cookieless analytics vendors claim no cookies (vendor claim, still disclose them).
const TRACKERS = [
  { m: 'googletagmanager.com', v: 'Google Tag Manager / gtag', c: 'tag-manager', k: ['Google'] },
  { m: 'google-analytics.com', v: 'Google Analytics', c: 'analytics', k: ['Google Analytics'] },
  { m: 'analytics.google.com', v: 'Google Analytics', c: 'analytics', k: ['Google Analytics'] },
  { m: 'googleadservices.com', v: 'Google Ads', c: 'ads', k: ['Google Ads', 'Google'] },
  { m: 'googlesyndication.com', v: 'Google Ads / AdSense', c: 'ads', k: ['Google'] },
  { m: 'doubleclick.net', v: 'Google Ads (DoubleClick)', c: 'ads', k: ['Google', 'DoubleClick'] },
  { m: 'google.com/pagead', v: 'Google Ads', c: 'ads', k: ['Google Ads', 'Google'] },
  { m: 'google.com/ccm', v: 'Google Ads', c: 'ads', k: ['Google Ads', 'Google'] },
  { m: 'connect.facebook.net', v: 'Meta Pixel', c: 'ads', k: ['Meta', 'Facebook'] },
  { m: 'facebook.com/tr', v: 'Meta Pixel', c: 'ads', k: ['Meta', 'Facebook'] },
  { m: 'snap.licdn.com', v: 'LinkedIn Insight Tag', c: 'ads', k: ['LinkedIn'] },
  { m: 'px.ads.linkedin.com', v: 'LinkedIn Insight Tag', c: 'ads', k: ['LinkedIn'] },
  { m: 'bat.bing.com', v: 'Microsoft Ads (UET)', c: 'ads', k: ['Microsoft', 'Bing'] },
  { m: 'clarity.ms', v: 'Microsoft Clarity', c: 'session-replay', k: ['Clarity', 'Microsoft'] },
  { m: 'hotjar.com', v: 'Hotjar', c: 'session-replay', k: ['Hotjar'] },
  { m: 'hotjar.io', v: 'Hotjar', c: 'session-replay', k: ['Hotjar'] },
  { m: 'analytics.tiktok.com', v: 'TikTok Pixel', c: 'ads', k: ['TikTok'] },
  { m: 'ct.pinterest.com', v: 'Pinterest Tag', c: 'ads', k: ['Pinterest'] },
  { m: 's.pinimg.com/ct/', v: 'Pinterest Tag', c: 'ads', k: ['Pinterest'] },
  { m: 'redditstatic.com/ads', v: 'Reddit Pixel', c: 'ads', k: ['Reddit'] },
  { m: 'alb.reddit.com', v: 'Reddit Pixel', c: 'ads', k: ['Reddit'] },
  { m: 'static.ads-twitter.com', v: 'X (Twitter) Pixel', c: 'ads', k: ['Twitter', ' X '] },
  { m: 'analytics.twitter.com', v: 'X (Twitter) Pixel', c: 'ads', k: ['Twitter'] },
  { m: 'sc-static.net', v: 'Snap Pixel', c: 'ads', k: ['Snap'] },
  { m: 'tr.snapchat.com', v: 'Snap Pixel', c: 'ads', k: ['Snap'] },
  { m: 'js.hs-scripts.com', v: 'HubSpot tracking', c: 'marketing', k: ['HubSpot'] },
  { m: 'js.hs-analytics.net', v: 'HubSpot tracking', c: 'marketing', k: ['HubSpot'] },
  { m: 'track.hubspot.com', v: 'HubSpot tracking', c: 'marketing', k: ['HubSpot'] },
  { m: 'js.hsforms.net', v: 'HubSpot forms', c: 'forms', k: ['HubSpot'] },
  { m: 'js.hs-banner.com', v: 'HubSpot cookie banner', c: 'cmp', k: ['HubSpot'] },
  { m: 'cdn.callrail.com', v: 'CallRail', c: 'marketing', k: ['CallRail'] },
  { m: 'js.callrail.com', v: 'CallRail', c: 'marketing', k: ['CallRail'] },
  { m: 'plausible.io', v: 'Plausible', c: 'analytics-cookieless', k: ['Plausible'] },
  { m: 'cdn.usefathom.com', v: 'Fathom', c: 'analytics-cookieless', k: ['Fathom'] },
  { m: 'simpleanalyticscdn.com', v: 'Simple Analytics', c: 'analytics-cookieless', k: ['Simple Analytics'] },
  { m: 'matomo.cloud', v: 'Matomo', c: 'analytics', k: ['Matomo'] },
  { m: '/matomo.js', v: 'Matomo (self-hosted)', c: 'analytics', k: ['Matomo'] },
  { m: '/piwik.js', v: 'Matomo (self-hosted)', c: 'analytics', k: ['Matomo', 'Piwik'] },
  { m: 'posthog.com', v: 'PostHog', c: 'analytics', k: ['PostHog'] },
  { m: '/_vercel/insights', v: 'Vercel Web Analytics', c: 'analytics-cookieless', k: ['Vercel'] },
  { m: 'va.vercel-scripts.com', v: 'Vercel Web Analytics', c: 'analytics-cookieless', k: ['Vercel'] },
  { m: '/_vercel/speed-insights', v: 'Vercel Speed Insights', c: 'analytics-cookieless', k: ['Vercel'] },
  { m: 'static.cloudflareinsights.com', v: 'Cloudflare Web Analytics', c: 'analytics-cookieless', k: ['Cloudflare'] },
  { m: 'stats.wp.com', v: 'Jetpack Stats (WordPress)', c: 'analytics', k: ['Jetpack', 'WordPress.com', 'Automattic'] },
  { m: 'pixel.wp.com', v: 'Jetpack Stats (WordPress)', c: 'analytics', k: ['Jetpack', 'Automattic'] },
  { m: 'cdn.segment.com', v: 'Segment', c: 'analytics', k: ['Segment'] },
  { m: 'mixpanel.com', v: 'Mixpanel', c: 'analytics', k: ['Mixpanel'] },
  { m: 'cdn.mxpnl.com', v: 'Mixpanel', c: 'analytics', k: ['Mixpanel'] },
  { m: 'widget.intercom.io', v: 'Intercom chat', c: 'chat', k: ['Intercom'] },
  { m: 'js.driftt.com', v: 'Drift chat', c: 'chat', k: ['Drift'] },
  { m: 'embed.tawk.to', v: 'tawk.to chat', c: 'chat', k: ['tawk'] },
  { m: 'youtube.com/embed', v: 'YouTube embed', c: 'embed', k: ['YouTube', 'Google'] },
  { m: 'youtube-nocookie.com', v: 'YouTube embed (privacy-enhanced)', c: 'embed', k: ['YouTube', 'Google'] },
  { m: 'player.vimeo.com', v: 'Vimeo embed', c: 'embed', k: ['Vimeo'] },
  { m: 'maps.googleapis.com', v: 'Google Maps', c: 'embed', k: ['Google Maps', 'Google'] },
  { m: 'google.com/maps', v: 'Google Maps', c: 'embed', k: ['Google Maps', 'Google'] },
  { m: 'fonts.googleapis.com', v: 'Google Fonts (CDN)', c: 'fonts', k: ['Google Fonts', 'Google'] },
  { m: 'google.com/recaptcha', v: 'Google reCAPTCHA', c: 'captcha', k: ['reCAPTCHA', 'Google'] },
  { m: 'gstatic.com/recaptcha', v: 'Google reCAPTCHA', c: 'captcha', k: ['reCAPTCHA', 'Google'] },
  { m: 'recaptcha.net', v: 'Google reCAPTCHA', c: 'captcha', k: ['reCAPTCHA', 'Google'] },
  { m: 'hcaptcha.com', v: 'hCaptcha', c: 'captcha', k: ['hCaptcha'] },
  { m: 'challenges.cloudflare.com', v: 'Cloudflare Turnstile', c: 'captcha', k: ['Turnstile', 'Cloudflare'] },
];

// CMP signatures. Script hosts and cookie names come from research/compliance-cmp.md §A3, which
// marks all of them UNVERIFIED (background knowledge). Detection output says "probable".
const CMPS = [
  { p: 'termly', name: 'Termly', hosts: ['app.termly.io'], cookies: [/^t_consent/], globals: ['Termly'], idRe: /app\.termly\.io\/(?:resource-blocker|embed)[^"'\s]*?([0-9a-f]{8}-[0-9a-f-]{27,})/i },
  { p: 'cookieyes', name: 'CookieYes', hosts: ['cdn-cookieyes.com'], cookies: [/^cookieyes-consent$/], globals: ['getCkyConsent'], idRe: /cdn-cookieyes\.com\/client_data\/([a-z0-9]+)\//i },
  { p: 'cookiebot', name: 'Cookiebot', hosts: ['consent.cookiebot.com', 'consent.cookiebot.eu'], cookies: [/^CookieConsent$/], globals: ['Cookiebot'], attr: 'data-cbid' },
  { p: 'usercentrics', name: 'Usercentrics', hosts: ['web.cmp.usercentrics.eu', 'app.usercentrics.eu'], cookies: [], globals: ['UC_UI', '__ucCmp'], attr: 'data-settings-id' },
  { p: 'onetrust', name: 'OneTrust / CookiePro', hosts: ['cdn.cookielaw.org', 'cookie-cdn.cookiepro.com', 'optanon.blob.core.windows.net'], cookies: [/^OptanonConsent$/, /^OptanonAlertBoxClosed$/], globals: ['OneTrust', 'Optanon'], attr: 'data-domain-script' },
  { p: 'osano', name: 'Osano', hosts: ['cmp.osano.com'], cookies: [], globals: ['Osano'], idRe: /cmp\.osano\.com\/([^/"'\s]+\/[^/"'\s]+)\/osano\.js/i },
  { p: 'iubenda', name: 'iubenda', hosts: ['cdn.iubenda.com', 'embeds.iubenda.com'], cookies: [/^_iub_cs-/], globals: ['_iub'], idRe: /embeds\.iubenda\.com\/widgets\/([a-z0-9-]+)\.js/i },
  { p: 'enzuzo', name: 'Enzuzo', hosts: ['app.enzuzo.com'], cookies: [], globals: [] },
  { p: 'other', name: 'Complianz (WordPress plugin; must be replaced)', hosts: ['/wp-content/plugins/complianz-gdpr'], cookies: [/^cmplz_/], globals: ['complianz'] },
  { p: 'other', name: 'Google CMP (AdSense/Ad Manager Privacy & messaging)', hosts: ['fundingchoicesmessages.google.com'], cookies: [/^FCCDCF$/, /^FCNEC$/], globals: [] },
  { p: 'other', name: 'HubSpot cookie banner', hosts: ['js.hs-banner.com'], cookies: [/^__hs_cookie_cat_pref$/], globals: [] },
  { p: 'other', name: 'Cookie Notice (WordPress plugin)', hosts: ['/wp-content/plugins/cookie-notice'], cookies: [/^cookie_notice_accepted$/], globals: [] },
  { p: 'other', name: 'GDPR Cookie Compliance by Moove (WordPress plugin)', hosts: ['/wp-content/plugins/gdpr-cookie-compliance'], cookies: [/^moove_gdpr_popup$/], globals: [] },
  { p: 'other', name: 'Real Cookie Banner (WordPress plugin)', hosts: ['/wp-content/plugins/real-cookie-banner'], cookies: [], globals: [] },
  { p: 'other', name: 'Borlabs Cookie (WordPress plugin)', hosts: ['/wp-content/plugins/borlabs-cookie'], cookies: [/^borlabs-cookie$/], globals: [] },
];
const GOOGLE_CERTIFIED = new Set(['termly', 'cookieyes', 'cookiebot', 'usercentrics', 'onetrust', 'osano', 'iubenda', 'enzuzo']);

// Non-essential cookies by name. Anything matching here, set before consent, is a finding in the EU context.
const COOKIE_SIGS = [
  [/^_ga($|_)/, 'Google Analytics'], [/^_gid$/, 'Google Analytics'], [/^_gat/, 'Google Analytics'],
  [/^_gcl_/, 'Google Ads'], [/^(IDE|DSID|test_cookie)$/, 'Google Ads (DoubleClick)'],
  [/^_fbp$|^_fbc$/, 'Meta Pixel'], [/^_uet(sid|vid)$/, 'Microsoft Ads'], [/^MUID$/, 'Microsoft'],
  [/^_clck$|^_clsk$|^CLID$/, 'Microsoft Clarity'], [/^_hj/, 'Hotjar'],
  [/^__hs(tc|sc|src)$|^hubspotutk$/, 'HubSpot'], [/^_ttp$|^_tt_/, 'TikTok'],
  [/^li_fat_id$|^lidc$|^bcookie$|^UserMatchHistory$|^li_sugr$/, 'LinkedIn'],
  [/^_pin_unauth$|^_pinterest_/, 'Pinterest'], [/^_rdt_uuid$/, 'Reddit'], [/^_scid/, 'Snap'],
  [/^muc_ads$|^personalization_id$/, 'X (Twitter)'], [/^_mkto_trk$/, 'Marketo'], [/^mp_/, 'Mixpanel'],
  [/^ajs_/, 'Segment'], [/^ph_/, 'PostHog'], [/^_pk_/, 'Matomo'], [/^calltrk/, 'CallRail'],
];

const LINK_TYPES = {
  privacy: /privacy (policy|notice|statement)|^privacy$|datenschutz/i,
  terms: /terms( of (use|service))?|terms (and|&) conditions|conditions of use|^legal$/i,
  cookie: /cookie (policy|notice|declaration|statement|settings|preferences)|^cookies?$/i,
  accessibility: /accessibility/i,
  doNotSell: /do not (sell|share)|sell or share/i,
  privacyChoices: /your privacy choices|privacy choices/i,
};
const LINK_HREF = {
  privacy: /privacy/i, terms: /terms|conditions/i, cookie: /cookie/i, accessibility: /accessib/i,
  doNotSell: /do-?not-?sell|opt-?out/i, privacyChoices: /privacy-?choices/i,
};

// eu-uk is the config value; eu/eea/uk/ch are accepted as synonyms on the command line.
const EU_LIKE = new Set(['eu-uk', 'eu', 'eea', 'uk', 'ch']);
// States whose laws require honoring GPC (research/compliance-cmp.md, Enzuzo tracker Sep 2026; verify).
const GPC_STATES = new Set(['ca', 'co', 'ct', 'tx', 'or', 'mt', 'de', 'ne', 'nh', 'nj', 'mn', 'md', 'al']);
const HEALTH_PATHS = /\/(patient|appointment|book|booking|portal|symptom|condition|treatment|telehealth)/i;

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const today = new Date();
const DATE = today.toISOString().slice(0, 10);
const YEAR = today.getUTCFullYear();

function matchTracker(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const hostPath = (u.host + u.pathname).toLowerCase();
  for (const t of TRACKERS) {
    if (t.m.startsWith('/')) { if (u.pathname.toLowerCase().includes(t.m)) return t; continue; }
    if (t.m.includes('/')) { if (hostPath.includes(t.m)) return t; continue; }
    if (u.host === t.m || u.host.endsWith(`.${t.m}`)) return t;
  }
  return null;
}
function siteKey(host) {
  const parts = host.replace(/:\d+$/, '').split('.');
  return parts.length <= 2 ? parts.join('.') : parts.slice(-2).join('.');
}
function isLocalHost(host) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) || /\.(local|test|localhost)(:\d+)?$/.test(host);
}
function cookieVendor(c, baseHost) {
  for (const [re, v] of COOKIE_SIGS) if (re.test(c.name)) return v;
  const d = (c.domain || '').replace(/^\./, '');
  if (d && siteKey(d) !== siteKey(baseHost)) {
    const t = matchTracker(`https://${d}/`);
    return t ? t.v : `third-party (${d})`;
  }
  return null;
}
function cmpCookie(name) { return CMPS.some((c) => c.cookies.some((re) => re.test(name))); }
function short(s, n = 140) { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; }
function pathOf(url) { try { const u = new URL(url); return u.pathname + u.search; } catch { return url; } }
function uniq(arr) { return [...new Set(arr)]; }
function mdEsc(s) { return String(s ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' '); }

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

// ---------------------------------------------------------------------------------------------
// Findings
// ---------------------------------------------------------------------------------------------

const findings = [];
const counters = {};
const PREFIX = { privacy: 'PRIV', consent: 'CONS', a11y: 'A11Y', forms: 'FORM', security: 'SEC', industry: 'IND', terms: 'TERM' };
function add(f) {
  const prefix = PREFIX[f.category] || 'MISC';
  counters[prefix] = (counters[prefix] || 0) + 1;
  findings.push({
    id: `${prefix}-${String(counters[prefix]).padStart(3, '0')}`,
    severity: f.severity,
    category: f.category,
    finding: f.finding,
    evidence: { ...f.evidence, ts: new Date().toISOString() },
    applies_if: f.applies_if || 'Always',
    rule: f.rule || '',
    detection: f.detection || 'automated',
    fix: f.fix || '',
    confidence: f.confidence || 'high',
  });
}

// ---------------------------------------------------------------------------------------------
// URL list
// ---------------------------------------------------------------------------------------------

// Extra headers (e.g. the Vercel bypass) go only to the scanned origin, never to other hosts.
let ORIGIN_HEADERS = {};
let BASE_ORIGIN = '';
function headersFor(url) {
  try { return new URL(url).origin === BASE_ORIGIN ? ORIGIN_HEADERS : {}; } catch { return {}; }
}
async function fetchText(api, url) {
  try {
    const r = await api.get(url, { timeout: 15000, headers: headersFor(url) });
    if (!r.ok()) return null;
    return await r.text();
  } catch { return null; }
}
function locs(xml) { return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, '&')); }

async function sitemapUrls(api, url) {
  const xml = await fetchText(api, url);
  if (!xml || !/<(urlset|sitemapindex)/i.test(xml)) return null;
  if (/<sitemapindex/i.test(xml)) {
    const out = [];
    for (const child of locs(xml).slice(0, 50)) {
      const cx = await fetchText(api, child);
      if (cx) out.push(...locs(cx));
    }
    return out;
  }
  return locs(xml);
}

async function buildUrlList(api, args) {
  let list = null;
  let source = '';
  if (args.urls) {
    if (/^https?:\/\//i.test(args.urls) && !/sitemap|\.xml(\?|$)/i.test(args.urls)) {
      list = [args.urls];
      source = `single page ${args.urls}`;
    } else if (/^https?:\/\//i.test(args.urls)) {
      list = await sitemapUrls(api, args.urls);
      if (!list) fail(`Could not read a sitemap at ${args.urls}`);
      source = `sitemap ${args.urls}`;
    } else {
      if (!fs.existsSync(args.urls)) fail(`URL list not found: ${args.urls}`);
      const txt = fs.readFileSync(args.urls, 'utf8');
      list = txt.trim().startsWith('<') ? locs(txt) : txt.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
      source = `file ${args.urls}`;
    }
  } else {
    for (const p of ['/sitemap.xml', '/wp-sitemap.xml', '/sitemap_index.xml']) {
      list = await sitemapUrls(api, args.base + p);
      if (list && list.length) { source = `sitemap ${args.base}${p}`; break; }
    }
    if (!list || !list.length) { list = ['/']; source = 'home page only (no sitemap found)'; }
  }
  const base = new URL(args.base);
  // The site's own hosts: --base, the project domain, and the host most of the list uses (a Next
  // sitemap on localhost lists the production domain; scan the same paths on --base instead).
  const hostCount = {};
  for (const raw of list) { try { const h = siteKey(new URL(raw, args.base).hostname); hostCount[h] = (hostCount[h] || 0) + 1; } catch { /* skip */ } }
  const top = Object.entries(hostCount).sort((x, y) => y[1] - x[1])[0]?.[0];
  const own = new Set([siteKey(base.hostname), top, args.domain ? siteKey(args.domain) : null].filter(Boolean));
  const offSite = [];
  const urls = [];
  for (const raw of list) {
    let u;
    try { u = new URL(raw, args.base); } catch { continue; }
    if (!own.has(siteKey(u.hostname))) { offSite.push(u.href); continue; }
    // Sitemaps often list the production host; scan the same path on --base instead.
    const local = new URL(u.pathname + u.search, args.base).href;
    if (!/\.(xml|pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?)$/i.test(u.pathname)) urls.push(local);
  }
  const home = new URL('/', args.base).href;
  const all = uniq([home, ...urls]);
  const internalListed = uniq(urls.map(pathOf).filter((p) => INTERNAL_PATH.test(p)));
  return { scan: all.slice(0, args.max), skipped: all.slice(args.max), offSite, source, internalListed, fromSitemap: /^sitemap/.test(source) };
}

// ---------------------------------------------------------------------------------------------
// Internal routes (/brand/, /components/) on wp2next Next.js builds
// ---------------------------------------------------------------------------------------------

const INTERNAL_ROUTES = [
  { key: 'brand', path: '/brand/', env: 'WP2NEXT_BRAND_ROUTE' },
  { key: 'components', path: '/components/', env: 'WP2NEXT_COMPONENTS_ROUTE' },
];
const INTERNAL_PATH = /^\/(brand|components)(\/|$|\?)/;

function metaRobots(html) {
  const out = [];
  for (const m of String(html || '').matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const name = (/\bname\s*=\s*["']?([^"'\s>]+)/i.exec(tag) || [])[1] || '';
    if (!/^(robots|googlebot)$/i.test(name)) continue;
    out.push(((/\bcontent\s*=\s*["']([^"']*)["']/i.exec(tag) || /\bcontent\s*=\s*([^\s>]+)/i.exec(tag) || [])[1] || '').toLowerCase());
  }
  return out.join(', ');
}

// GET with manual redirects (same origin only, max 4 hops). Extra headers go to BASE_ORIGIN only.
async function probeRoute(api, url) {
  let cur = url;
  const hops = [];
  for (let i = 0; i < 5; i++) {
    let r;
    try {
      r = await api.get(cur, { maxRedirects: 0, timeout: 15000, headers: headersFor(cur), failOnStatusCode: false });
    } catch (e) { return { url: pathOf(cur), error: short(String(e.message).split('\n')[0], 120), hops }; }
    const st = r.status();
    const h = r.headers();
    if (st >= 300 && st < 400 && h.location) {
      const nx = new URL(h.location, cur);
      hops.push(`${st} → ${nx.origin === BASE_ORIGIN ? nx.pathname : nx.href}`);
      if (nx.origin !== BASE_ORIGIN) return { url: pathOf(cur), status: st, hops, offsite: true, xRobots: h['x-robots-tag'] || '' };
      cur = nx.href;
      continue;
    }
    const html = st === 200 && /html/i.test(h['content-type'] || '') ? await r.text().catch(() => '') : '';
    return { url: pathOf(cur), status: st, hops, xRobots: (h['x-robots-tag'] || '').toLowerCase(), meta: metaRobots(html), html };
  }
  return { url: pathOf(cur), status: null, hops, error: 'too many redirects' };
}

function expectedRouteState(setting, env) {
  if (setting === 'on') return 'on';
  if (setting === 'off') return 'off';
  if (env === 'production') return 'off';
  if (env === 'preview' || env === 'development') return 'on';
  return 'either';
}

async function checkInternalRoutes(api, args, cfg) {
  const out = { checked: false, reason: '', env: 'unknown', routes: [], robotsTxt: null };
  if (!args.internalRoutes) { out.reason = 'skipped (--no-internal-routes)'; return out; }
  if (/^(wp|baseline)(-|$)/i.test(args.label || '')) { out.reason = `skipped (label "${args.label}" is a WordPress scan)`; return out; }
  // Only wp2next Next.js builds have these routes; a WordPress site may have a real /brand/ page.
  let home;
  try { home = await api.get(new URL('/', args.base).href, { timeout: 15000, headers: headersFor(args.base + '/') }); } catch { home = null; }
  const homeHtml = home ? await home.text().catch(() => '') : '';
  const isNext = /\/_next\/(static|image)/.test(homeHtml) || /next\.js/i.test(home?.headers()['x-powered-by'] || '');
  if (!isNext) { out.reason = 'skipped (not a Next.js build)'; return out; }
  out.checked = true;
  const host = new URL(args.base).hostname.replace(/^www\./, '');
  const domain = typeof cfg?.domain === 'string' ? cfg.domain.replace(/^www\./, '').toLowerCase() : '';
  out.env = args.siteEnv || (domain && host === domain ? 'production' : (isLocalHost(new URL(args.base).hostname) ? 'local (unknown)' : 'unknown'));
  const envKey = args.siteEnv || (out.env === 'production' ? 'production' : 'unknown');
  for (const rt of INTERNAL_ROUTES) {
    const raw = cfg?.routes && typeof cfg.routes === 'object' ? String(cfg.routes[rt.key] || 'auto').toLowerCase() : 'auto';
    const setting = ['on', 'off', 'auto'].includes(raw) ? raw : 'auto';
    const res = await probeRoute(api, new URL(rt.path, args.base).href);
    const row = { route: rt.path, env: rt.env, setting, expected: expectedRouteState(setting, envKey), status: res.status ?? null,
      finalUrl: res.url, hops: res.hops, xRobotsTag: res.xRobots || '', metaRobots: res.meta || '', error: res.error || null, file: null, offsite: !!res.offsite };
    // A redirect to another host (e.g. a Vercel login page) means Deployment Protection stopped us.
    row.state = res.status === 404 || res.status === 410 ? 'off' : res.status === 200 ? 'on' : (res.status === 401 || res.status === 403 || res.offsite) ? 'protected' : 'other';
    // One generated file under the brand guide: the header must cover files too.
    if (rt.key === 'brand' && row.state === 'on' && res.html) {
      const m = /(?:href|src)\s*=\s*["'](\/brand\/files\/[^"'#?]+)/i.exec(res.html);
      if (m) {
        try {
          const fr = await api.get(new URL(m[1], args.base).href, { maxRedirects: 0, timeout: 15000, headers: headersFor(args.base + m[1]), failOnStatusCode: false });
          row.file = { path: m[1], status: fr.status(), xRobotsTag: (fr.headers()['x-robots-tag'] || '').toLowerCase() };
        } catch { /* ignore */ }
      }
    }
    out.routes.push(row);
  }
  const robots = await fetchText(api, new URL('/robots.txt', args.base).href);
  if (robots !== null) {
    const dis = [...robots.matchAll(/^\s*disallow\s*:\s*(\S+)/gim)].map((m) => m[1]);
    out.robotsTxt = Object.fromEntries(INTERNAL_ROUTES.map((rt) => [rt.path, dis.some((d) => { const pre = d.replace(/\*$/, ''); return pre.startsWith('/') && rt.path.startsWith(pre); })]));
  }
  return out;
}

function internalRouteFindings(ir, listing) {
  if (!ir.checked) return;
  for (const r of ir.routes) {
    const where = { url: r.route, request: `status ${r.status ?? r.error}${r.hops.length ? ` via ${r.hops.join(', ')}` : ''}; X-Robots-Tag: ${r.xRobotsTag || '(none)'}; meta robots: ${r.metaRobots || '(none)'}` };
    const rule = 'Internal routes stay out of search (wp2next brand/UI pattern)';
    if (r.state === 'on') {
      if (r.expected === 'off') {
        add({ severity: 'high', category: 'security', finding: `${r.route} is reachable on this ${ir.env} deployment, but wp2next.json routes.${r.route.replace(/\//g, '')} is "${r.setting}" (expected off here)`, evidence: where, applies_if: 'Production deployment', rule, fix: `Set ${r.env}=off (or remove it) in the Vercel production environment and redeploy; the route's layout must call notFound() when routeEnabled() is false. Turn it on only when the client wants it shared, and record that in routes.${r.route.replace(/\//g, '')}.`, detection: 'automated', confidence: 'high' });
      }
      if (!/noindex/.test(r.xRobotsTag)) {
        add({ severity: 'high', category: 'security', finding: `${r.route} is served without an X-Robots-Tag noindex header`, evidence: where, rule, fix: `Add { source: "${r.route}:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] } to next.config headers() (it also covers files).`, detection: 'automated', confidence: 'high' });
      }
      if (!/noindex/.test(r.metaRobots)) {
        add({ severity: 'medium', category: 'security', finding: `${r.route} has no robots noindex meta tag`, evidence: where, rule, fix: `Set metadata.robots = { index: false, follow: false, nocache: true } in the ${r.route} layout.`, detection: 'automated', confidence: 'high' });
      }
      if (r.file && !/noindex/.test(r.file.xRobotsTag) && r.file.status === 200) {
        add({ severity: 'high', category: 'security', finding: `Brand file ${r.file.path} is served without X-Robots-Tag noindex`, evidence: { url: r.file.path, request: `status ${r.file.status}; X-Robots-Tag: ${r.file.xRobotsTag || '(none)'}` }, rule, fix: 'The X-Robots-Tag rule in next.config headers() must match /brand/:path* (files included).', detection: 'automated', confidence: 'high' });
      }
    } else if (r.state === 'off' && r.expected === 'on' && r.setting === 'on') {
      add({ severity: 'low', category: 'security', finding: `${r.route} returns ${r.status}, but wp2next.json routes.${r.route.replace(/\//g, '')} is "on"`, evidence: where, rule: 'Config matches the site', fix: `Set ${r.env}=on for this Vercel environment and redeploy, or change routes.${r.route.replace(/\//g, '')}.`, detection: 'automated', confidence: 'high' });
    } else if (r.state === 'protected') {
      add({ severity: 'info', category: 'security', finding: `${r.route} could not be checked (HTTP ${r.status}${r.offsite ? ', redirected to another host' : ''})`, evidence: where, rule: 'Scan limitation', fix: 'Rerun under secrets.py run with VERCEL_AUTOMATION_BYPASS_SECRET set, or check by hand: it must 404 or send X-Robots-Tag noindex.', detection: 'automated', confidence: 'needs-human' });
    } else if (r.state === 'other') {
      add({ severity: 'low', category: 'security', finding: `${r.route} answered ${r.status ?? r.error}; expected 404 (off) or 200 with noindex (on)`, evidence: where, rule, fix: 'Check the route layout: notFound() when switched off, noindex metadata when on.', detection: 'automated', confidence: 'needs-human' });
    }
  }
  if (listing.fromSitemap && listing.internalListed.length) {
    add({ severity: 'medium', category: 'security', finding: `The sitemap lists internal pages: ${listing.internalListed.slice(0, 5).join(', ')}`, evidence: { url: listing.internalListed.slice(0, 5).join(', ') }, rule: 'Internal routes stay out of search (wp2next brand/UI pattern)', fix: 'Filter /brand/ and /components/ out of app/sitemap.ts.', detection: 'automated', confidence: 'high' });
  }
  if (ir.robotsTxt) {
    // /components/ must be disallowed; /brand/ must stay crawlable so its noindex is seen
    // (references/brand/brand-guide-routes.md).
    if (ir.robotsTxt['/brand/']) add({ severity: 'low', category: 'security', finding: 'robots.txt disallows /brand/', evidence: { url: '/robots.txt' }, rule: 'Internal routes stay out of search (wp2next brand/UI pattern)', fix: 'Remove "/brand/" from the disallow list in app/robots.ts: Google only sees the noindex on a page it may fetch, and a blocked guide URL shared outside can still be indexed.', detection: 'automated', confidence: 'high' });
    const missing = Object.entries(ir.robotsTxt).filter(([p, ok]) => !ok && p !== '/brand/').map(([p]) => p);
    if (missing.length) add({ severity: 'low', category: 'security', finding: `robots.txt does not disallow ${missing.join(' and ')}`, evidence: { url: '/robots.txt' }, rule: 'Internal routes stay out of search (wp2next brand/UI pattern)', fix: `Add disallow: ${missing.map((p) => `"${p}"`).join(', ')} to app/robots.ts (the noindex header still does the real work).`, detection: 'automated', confidence: 'high' });
  }
}

// ---------------------------------------------------------------------------------------------
// In-page extraction (runs in the browser)
// ---------------------------------------------------------------------------------------------

function pageProbe([linkTypes, linkHref]) {
  const LT = Object.fromEntries(Object.entries(linkTypes).map(([k, v]) => [k, new RegExp(v[0], v[1])]));
  const LH = Object.fromEntries(Object.entries(linkHref).map(([k, v]) => [k, new RegExp(v[0], v[1])]));
  const text = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  const footer = document.querySelector('footer, [role="contentinfo"]') || null;
  const classify = (a) => {
    const t = text(a) || a.getAttribute('aria-label') || '';
    const href = a.getAttribute('href') || '';
    const types = [];
    for (const k of Object.keys(LT)) if (LT[k].test(t) || (t.length < 40 && LH[k].test(href))) types.push(k);
    return types;
  };
  const links = {};
  for (const a of document.querySelectorAll('a[href], button')) {
    for (const type of classify(a)) {
      (links[type] ||= []).push({ text: text(a).slice(0, 80), href: a.getAttribute('href') || '', inFooter: !!(footer && footer.contains(a)) });
    }
  }
  // Copyright
  const scope = footer ? text(footer) : text(document.body).slice(-3000);
  const years = [...scope.matchAll(/(?:©|\(c\)|copyright)\s*(?:[a-z .,]*?)?((?:19|20)\d{2})(?:\s*[-–—]\s*((?:19|20)\d{2}))?/gi)]
    .map((m) => Number(m[2] || m[1]));
  // Forms
  const forms = [];
  const formEls = [...document.querySelectorAll('form')];
  formEls.forEach((f, i) => {
    const inputs = [...f.querySelectorAll('input, textarea, select')];
    const isTel = (el) => el.type === 'tel' || /phone|tel|mobile|cell|sms/i.test(`${el.name} ${el.id} ${el.getAttribute('autocomplete') || ''} ${el.placeholder || ''}`);
    const isEmail = (el) => el.type === 'email' || /e-?mail/i.test(`${el.name} ${el.id} ${el.getAttribute('autocomplete') || ''}`);
    const visible = (el) => el.type !== 'hidden' && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    const vis = inputs.filter(visible);
    if (!vis.length) return;
    // "Near" = the form plus wrappers that hold no other form (so one form's consent text or privacy
    // link is never credited to a neighboring form).
    let near = f;
    for (let up = 0; up < 3; up++) {
      const p = near.parentElement;
      if (!p || p === document.body || p.tagName === 'MAIN' || p.querySelectorAll('form').length > 1) break;
      near = p;
    }
    const ftext = text(f);
    const ntext = text(near).slice(0, 4000);
    const boxes = [...f.querySelectorAll('input[type="checkbox"]')].filter(visible).map((c) => {
      const lab = (c.id && document.querySelector(`label[for="${CSS.escape(c.id)}"]`)) || c.closest('label');
      return { checked: c.defaultChecked || c.checked, required: c.required, label: text(lab || c.parentElement).slice(0, 200) };
    });
    const privacyNear = [...near.querySelectorAll('a[href]')].some((a) => LT.privacy.test(text(a)) || LH.privacy.test(a.getAttribute('href') || ''));
    const formSig = `${f.id} ${f.className} ${f.getAttribute('action') || ''} ${f.getAttribute('name') || ''}`;
    forms.push({
      index: i,
      id: f.id || '',
      action: f.getAttribute('action') || '',
      fields: vis.length,
      hasTel: vis.some(isTel),
      hasEmail: vis.some(isEmail),
      emailOnly: vis.filter((el) => !['submit', 'button', 'checkbox', 'radio'].includes(el.type)).length <= 2 && vis.some(isEmail),
      newsletter: /newsletter|subscribe|mailchimp|klaviyo|mc-embedded|sign ?up for|join our (list|mailing)/i.test(`${formSig} ${ftext}`),
      checkboxes: boxes,
      privacyNear,
      text: ntext.slice(0, 1500),
      hasRecaptcha: !!f.querySelector('.g-recaptcha, [data-sitekey], iframe[src*="recaptcha"]'),
      hasHcaptcha: !!f.querySelector('.h-captcha, iframe[src*="hcaptcha"]'),
      hasTurnstile: !!f.querySelector('.cf-turnstile, iframe[src*="challenges.cloudflare.com"]'),
    });
  });
  // Standalone tel/email fields outside any form (React forms sometimes skip <form>)
  const orphan = [...document.querySelectorAll('input[type="tel"], input[type="email"]')].filter((el) => !el.closest('form')).length;
  // reCAPTCHA disclosure
  const badge = document.querySelector('.grecaptcha-badge');
  const badgeVisible = !!badge && getComputedStyle(badge).visibility !== 'hidden' && getComputedStyle(badge).display !== 'none' && Number(getComputedStyle(badge).opacity) > 0;
  const bodyText = text(document.body);
  const recaptchaText = /protected by reCAPTCHA/i.test(bodyText);
  // Consent Mode order in dataLayer
  const dl = Array.isArray(window.dataLayer) ? window.dataLayer : [];
  let consentDefaultIdx = -1; let gtmJsIdx = -1; let consentParams = []; let firstConfigIdx = -1;
  dl.forEach((item, i) => {
    const arr = item && typeof item === 'object' && typeof item.length === 'number' ? Array.from(item) : null;
    if (arr && arr[0] === 'consent' && arr[1] === 'default' && consentDefaultIdx < 0) {
      consentDefaultIdx = i; consentParams = Object.keys(arr[2] || {});
    }
    if (arr && (arr[0] === 'config' || arr[0] === 'event') && firstConfigIdx < 0) firstConfigIdx = i;
    if (item && item.event === 'gtm.js' && gtmJsIdx < 0) gtmJsIdx = i;
  });
  // CMP DOM attributes
  const attrs = {};
  for (const name of ['data-cbid', 'data-settings-id', 'data-domain-script']) {
    const el = document.querySelector(`script[${name}]`);
    if (el) attrs[name] = el.getAttribute(name);
  }
  const scripts = [...document.querySelectorAll('script[src]')].map((s) => s.src);
  const globals = ['Termly', 'getCkyConsent', 'Cookiebot', 'UC_UI', '__ucCmp', 'OneTrust', 'Optanon', 'Osano', '_iub', 'complianz']
    .filter((g) => typeof window[g] !== 'undefined');
  return {
    title: document.title,
    lang: document.documentElement.getAttribute('lang') || '',
    hasFooter: !!footer,
    links, years, forms, orphan,
    badgeVisible, recaptchaText, hasBadge: !!badge,
    dl: { length: dl.length, consentDefaultIdx, gtmJsIdx, firstConfigIdx, consentParams },
    tcf: typeof window.__tcfapi === 'function',
    gpc: navigator.globalPrivacyControl === true,
    attrs, scripts, globals,
  };
}
const serRe = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [v.source, v.flags]]));

// ---------------------------------------------------------------------------------------------
// Page loading
// ---------------------------------------------------------------------------------------------

async function loadPage(context, url, args) {
  const page = await context.newPage();
  const requests = [];
  const mixed = [];
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return;
    requests.push(u);
  });
  let response = null; let error = null;
  try {
    response = await page.goto(url, { waitUntil: 'load', timeout: args.timeout });
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(args.settle);
  } catch (e) { error = String(e.message || e).split('\n')[0]; }
  if (url.startsWith('https:')) for (const u of requests) if (u.startsWith('http:')) mixed.push(u);
  return { page, response, error, requests, mixed };
}

// Vercel Deployment Protection (Vercel Authentication / password) answers with 401 or a redirect to a
// vercel.com login page. Scanning that would describe the login page, not the site, so stop.
async function loginWall(page, response, args) {
  let finalUrl = '';
  try { finalUrl = page.url(); } catch { /* ignore */ }
  const status = response?.status() ?? 0;
  const server = response ? (await response.allHeaders().catch(() => ({})))?.server || '' : '';
  let title = '';
  try { title = await page.title(); } catch { /* ignore */ }
  const onVercelLogin = /^https:\/\/(vercel\.com|[^/]*\.vercel\.com)\/(sso-api|login|sso)/i.test(finalUrl) || /vercel\.com\/sso-api/i.test(finalUrl);
  const vercel401 = (status === 401 || status === 403) && /vercel/i.test(server);
  const loginTitle = /log ?in to vercel|vercel authentication|password protected/i.test(title);
  if (!onVercelLogin && !vercel401 && !(loginTitle && /vercel/i.test(server + finalUrl))) return null;
  const sent = Object.keys(args.headers).includes('x-vercel-protection-bypass');
  return `${args.base} is behind Vercel Deployment Protection (status ${status || 'redirect'}${onVercelLogin ? ', redirected to a Vercel login page' : ''}). Scanning it would test the login page, not the site.
${sent ? 'The bypass header was sent but not accepted: check that the secret belongs to THIS project and was not regenerated.\n' : ''}Fix one of:
  1. Vercel → Project → Settings → Deployment Protection → Protection Bypass for Automation → create a secret.
     Store it: secrets.py put VERCEL_AUTOMATION_BYPASS_SECRET (paste when prompted), then rerun the scan under
     secrets.py run -- node compliance-scan.mjs --base ${args.base} ...  (the scanner sends it to this origin only)
  2. Or scan the production deployment / custom domain, which Standard Protection does not cover.`;
}

function inventory(requests, baseHost) {
  const vendors = new Map();
  const thirdParty = new Set();
  for (const u of requests) {
    let host;
    try { host = new URL(u).host; } catch { continue; }
    const t = matchTracker(u);
    if (t) {
      const e = vendors.get(t.v) || { vendor: t.v, category: t.c, keywords: t.k, sample: u, count: 0, gcs: new Set() };
      e.count++;
      const g = /[?&]gcs=([^&]+)/.exec(u); if (g) e.gcs.add(g[1]);
      vendors.set(t.v, e);
    }
    if (siteKey(host) !== siteKey(baseHost)) thirdParty.add(host);
  }
  return { vendors, thirdParty };
}

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const baseHost = new URL(args.base).host;
  BASE_ORIGIN = args.base;
  ORIGIN_HEADERS = { ...args.headers };
  const hasExtraHeaders = Object.keys(ORIGIN_HEADERS).length > 0;
  if (hasExtraHeaders) log(`compliance-scan: sending ${args.headerNames.join(', ')} to ${args.base} only (values hidden)`);
  const local = isLocalHost(baseHost);

  // Project config (optional)
  const cfgPath = args.config || (fs.existsSync('wp2next.json') ? 'wp2next.json' : null);
  const cfg = cfgPath ? readJson(cfgPath) : null;
  if (args.config && !cfg) fail(`Could not read ${args.config}`);
  args.domain = typeof cfg?.domain === 'string' ? cfg.domain : null;
  const regions = args.regions || (cfg?.compliance?.regions?.length ? cfg.compliance.regions.map((r) => String(r).toLowerCase()) : null);
  for (const r of regions || []) if (!validRegion(r)) fail(`wp2next.json compliance.regions has unknown value "${r}". Use: ${REGION_HELP}`);
  const regionsKnown = !!regions;
  const R = regions || ['us'];
  const industryRaw = args.industry || (cfg?.compliance?.industry?.length ? cfg.compliance.industry.map((x) => String(x).toLowerCase()) : []);
  for (const x of industryRaw) if (!INDUSTRIES.includes(x)) fail(`wp2next.json compliance.industry has unknown value "${x}". Use: ${INDUSTRIES.join(', ')}`);
  const industryAnswered = industryRaw.length > 0;
  const industry = industryRaw.filter((x) => x !== 'none');
  const cfgCmp = cfg?.tracking?.cmp && typeof cfg.tracking.cmp === 'object' ? cfg.tracking.cmp : null;
  const euContext = R.some((r) => EU_LIKE.has(r));
  const usContext = R.some((r) => r === 'us' || /^us-[a-z]{2}$/.test(r));
  const gpcStates = R.filter((r) => /^us-[a-z]{2}$/.test(r)).map((r) => r.slice(3));
  // Plain "us" = visitors anywhere in the US, so GPC states are in scope.
  const gpcInScope = R.includes('us') || gpcStates.some((st) => GPC_STATES.has(st));

  // Dependencies
  const searchDirs = uniq([args.modules, process.cwd(), path.join(process.cwd(), 'apps/web')].filter(Boolean));
  const pw = await loadModule(['playwright', '@playwright/test'], searchDirs);
  if (!pw) missingDeps('playwright');
  const chromium = pw.mod.chromium || pw.mod.default?.chromium;
  const request = pw.mod.request || pw.mod.default?.request;
  if (!chromium) missingDeps('playwright (chromium export)');
  let AxeBuilder = null;
  if (args.axe) {
    const ax = await loadModule(['@axe-core/playwright'], searchDirs);
    if (!ax) missingDeps('@axe-core/playwright');
    AxeBuilder = ax.mod.AxeBuilder || ax.mod.default?.AxeBuilder || ax.mod.default?.default || ax.mod.default;
    if (typeof AxeBuilder !== 'function') missingDeps('@axe-core/playwright (AxeBuilder export)');
  }

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (e) {
    const msg = String(e.message || e);
    if (/Executable doesn't exist|playwright install/i.test(msg)) {
      fail('Chromium for Playwright is not installed. In a wp2next repo: pnpm --filter @<code>/web exec playwright install chromium. In a scratch folder (no repo): npx playwright install chromium.', 3);
    }
    throw e;
  }

  const api = await request.newContext({ ignoreHTTPSErrors: args.ignoreHttpsErrors });
  const listing = await buildUrlList(api, args);
  const { scan, skipped, offSite, source } = listing;
  log(`compliance-scan: ${scan.length} page(s) from ${source}`);
  if (skipped.length) log(`compliance-scan: skipping ${skipped.length} page(s) over --max ${args.max} (listed in the JSON report)`);
  if (offSite.length) log(`compliance-scan: ignored ${offSite.length} off-site URL(s) from the list`);

  const ctxBase = { ignoreHTTPSErrors: args.ignoreHttpsErrors, viewport: { width: 1280, height: 900 } };
  const ctxUS = { ...ctxBase, locale: 'en-US', timezoneId: 'America/New_York' };
  const ctxEU = { ...ctxBase, locale: 'de-DE', timezoneId: 'Europe/Berlin' };
  const primaryOpts = usContext || !euContext ? ctxUS : ctxEU;
  // Every browser context goes through newCtx so extra headers reach the scanned origin only.
  const newCtx = async (opts) => {
    const context = await browser.newContext(opts);
    if (hasExtraHeaders) {
      await context.route((u) => u.origin === BASE_ORIGIN, (route) => {
        route.continue({ headers: { ...route.request().headers(), ...ORIGIN_HEADERS } }).catch(() => {});
      });
    }
    return context;
  };

  const pages = [];
  const allReq = [];
  const a11y = new Map(); // rule id -> aggregate
  let axeVersion = '';
  let mainHeaders = null; let mainStatus = null;
  const cmpHits = new Map();
  const allLinks = {}; // type -> {pages:Set, footerPages:Set, samples}
  const formRows = [];
  const healthPixelPages = [];
  let dlInfo = null;
  let captchaSeen = new Set();
  let recaptchaDisclosed = false;
  let years = [];
  const insecureCookies = new Set();

  // Primary pass: every page, fresh context per page so each load is a first visit.
  for (const [i, url] of scan.entries()) {
    log(`  [${i + 1}/${scan.length}] ${pathOf(url)}`);
    const context = await newCtx(primaryOpts);
    const { page, response, error, requests, mixed } = await loadPage(context, url, args);
    allReq.push(...requests);
    const row = { url, status: response?.status() ?? null, error, mixed: mixed.slice(0, 20) };
    if (i === 0) {
      mainHeaders = response ? await response.allHeaders() : {}; mainStatus = response?.status() ?? null;
      const wall = await loginWall(page, response, args);
      if (wall) {
        await context.close(); await api.dispose(); await browser.close();
        fail(wall);
      }
    }
    if (!error) row.analyticsMarker = await page.evaluate(() => document.querySelector('meta[name="wp2next-analytics"]')?.getAttribute('content') || null).catch(() => null);
    if (!error) {
      let probe = null;
      try { probe = await page.evaluate(pageProbe, [serRe(LINK_TYPES), serRe(LINK_HREF)]); } catch (e) { row.error = `probe: ${String(e.message).split('\n')[0]}`; }
      if (probe) {
        row.title = probe.title; row.lang = probe.lang; row.hasFooter = probe.hasFooter;
        row.links = Object.fromEntries(Object.entries(probe.links).map(([k, v]) => [k, v.length]));
        for (const [type, list] of Object.entries(probe.links)) {
          const e = (allLinks[type] ||= { pages: new Set(), footerPages: new Set(), samples: [] });
          e.pages.add(url);
          if (list.some((l) => l.inFooter)) e.footerPages.add(url);
          if (e.samples.length < 3) e.samples.push(list[0]);
        }
        if (probe.years.length) years.push({ url, year: Math.max(...probe.years) });
        for (const f of probe.forms) formRows.push({ url, ...f });
        if (probe.orphan) row.fieldsOutsideForms = probe.orphan;
        if (probe.hasBadge && probe.badgeVisible) recaptchaDisclosed = true;
        if (probe.recaptchaText) recaptchaDisclosed = true;
        if (i === 0) dlInfo = { ...probe.dl, tcf: probe.tcf };
        // CMP detection
        const cookies = await context.cookies();
        for (const c of CMPS) {
          const hostHit = [...probe.scripts, ...requests].find((s) => c.hosts.some((h) => s.includes(h)));
          const cookieHit = cookies.find((ck) => c.cookies.some((re) => re.test(ck.name)));
          const globalHit = probe.globals.find((g) => c.globals.includes(g));
          if (hostHit || cookieHit || globalHit) {
            const e = cmpHits.get(c.name) || { provider: c.p, name: c.name, id: '', evidence: [] };
            if (!e.id) {
              if (c.attr && probe.attrs[c.attr]) e.id = probe.attrs[c.attr];
              else if (c.idRe) { const m = [...probe.scripts, ...requests].map((s) => c.idRe.exec(s)).find(Boolean); if (m) e.id = m[1]; }
            }
            if (e.evidence.length < 3) e.evidence.push(hostHit ? `script ${short(hostHit, 90)}` : cookieHit ? `cookie ${cookieHit.name}` : `window.${globalHit}`);
            cmpHits.set(c.name, e);
          }
        }
        if (url.startsWith('https:')) for (const ck of cookies) {
          if (siteKey(ck.domain.replace(/^\./, '')) === siteKey(baseHost) && !ck.secure) insecureCookies.add(ck.name);
        }
        // Captcha
        for (const u of requests) { const t = matchTracker(u); if (t?.c === 'captcha') captchaSeen.add(t.v); }
        // Health pages with ad pixels
        if (industry.includes('health') && HEALTH_PATHS.test(new URL(url).pathname)) {
          const ads = uniq(requests.map(matchTracker).filter((t) => t && ['ads', 'session-replay', 'marketing', 'analytics'].includes(t.c)).map((t) => t.v));
          if (ads.length) healthPixelPages.push({ url, vendors: ads });
        }
      }
      // Accessibility
      if (AxeBuilder) {
        try {
          const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
          axeVersion = r.testEngine?.version || axeVersion;
          row.axeViolations = r.violations.length;
          for (const v of r.violations) {
            const e = a11y.get(v.id) || { id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, tags: v.tags.filter((t) => /^wcag\d/.test(t)), pages: [], nodes: 0, targets: [] };
            e.pages.push(pathOf(url)); e.nodes += v.nodes.length;
            for (const n of v.nodes) if (e.targets.length < 3) e.targets.push(String(n.target?.[0] ?? ''));
            if (rank(v.impact) > rank(e.impact)) e.impact = v.impact;
            a11y.set(v.id, e);
          }
        } catch (e) { row.axeError = String(e.message || e).split('\n')[0]; }
      }
    }
    pages.push(row);
    await context.close();
  }

  if (pages.every((p) => p.error)) {
    await api.dispose(); await browser.close();
    const first = pages[0]?.error || 'unknown error';
    fail(`No page could be loaded (first error: ${first}).${/CERT|SSL|certificate/i.test(first) ? ' The site uses a self-signed certificate: add --ignore-https-errors.' : ' Is the site running at --base?'}`);
  }

  // Privacy contexts: pre-consent (EU) and GPC (US) on the first N pages.
  const privacyUrls = scan.slice(0, Math.max(1, args.privacyPages));
  const euResult = { cookies: new Map(), vendors: new Map(), pages: privacyUrls.length };
  const usPlain = { vendors: new Map() };
  const gpcResult = { vendors: new Map(), pages: privacyUrls.length };
  const mergeVendors = (into, inv, url) => {
    for (const [k, v] of inv.vendors) {
      const e = into.get(k) || { ...v, gcs: new Set(), pages: [] };
      for (const g of v.gcs) e.gcs.add(g);
      e.pages.push(pathOf(url));
      into.set(k, e);
    }
  };
  if (euContext) {
    log(`compliance-scan: EU pre-consent check on ${privacyUrls.length} page(s)`);
    for (const url of privacyUrls) {
      const context = await newCtx(ctxEU);
      const { requests, error } = await loadPage(context, url, args);
      if (!error) {
        mergeVendors(euResult.vendors, inventory(requests, baseHost), url);
        for (const c of await context.cookies()) {
          if (cmpCookie(c.name)) continue;
          const v = cookieVendor(c, baseHost);
          if (v) { const e = euResult.cookies.get(c.name) || { name: c.name, vendor: v, domain: c.domain, pages: [] }; e.pages.push(pathOf(url)); euResult.cookies.set(c.name, e); }
        }
      }
      await context.close();
    }
  }
  if (usContext) {
    log(`compliance-scan: GPC check on ${privacyUrls.length} page(s)`);
    for (const url of privacyUrls) {
      // Plain US visit for comparison
      let context = await newCtx(ctxUS);
      let res = await loadPage(context, url, args);
      if (!res.error) mergeVendors(usPlain.vendors, inventory(res.requests, baseHost), url);
      await context.close();
      // Same visit with GPC on
      context = await newCtx({ ...ctxUS, extraHTTPHeaders: { 'Sec-GPC': '1' } });
      await context.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true, configurable: true });
      });
      res = await loadPage(context, url, args);
      if (!res.error) mergeVendors(gpcResult.vendors, inventory(res.requests, baseHost), url);
      await context.close();
    }
  }

  // Privacy policy text (for the disclosure diff)
  let policyText = ''; let policyUrl = '';
  const policyLink = allLinks.privacy?.samples?.find((s) => s.href && !s.href.startsWith('#') && !s.href.startsWith('javascript'));
  if (policyLink) {
    try {
      policyUrl = new URL(policyLink.href, args.base).href;
      if (siteKey(new URL(policyUrl).hostname) === siteKey(new URL(args.base).hostname) || /termly|iubenda|cookieyes|enzuzo|osano/.test(policyUrl)) {
        const context = await newCtx(primaryOpts);
        const { page, error } = await loadPage(context, policyUrl, { ...args, settle: 2500 });
        if (!error) policyText = await page.evaluate(() => document.body.innerText || '');
        await context.close();
      }
    } catch { /* ignore */ }
  }

  // HTTP → HTTPS redirect check (site level)
  let httpRedirect = null;
  if (!local && args.base.startsWith('https:')) {
    try {
      const r = await api.get(args.base.replace(/^https:/, 'http:') + '/', { maxRedirects: 0, timeout: 15000 });
      const loc = r.headers().location || '';
      httpRedirect = { status: r.status(), location: loc };
    } catch (e) { httpRedirect = { error: String(e.message).split('\n')[0] }; }
  }

  const internalRoutes = await checkInternalRoutes(api, args, cfg);
  if (internalRoutes.checked) log(`compliance-scan: internal routes (${internalRoutes.env}): ${internalRoutes.routes.map((r) => `${r.route} ${r.status ?? r.error}`).join(', ')}`);

  await api.dispose();
  await browser.close();

  // -------------------------------------------------------------------------------------------
  // Turn observations into findings
  // -------------------------------------------------------------------------------------------
  const inv = inventory(allReq, baseHost);
  const vendorList = [...inv.vendors.values()];
  const adVendors = vendorList.filter((v) => v.category === 'ads');
  const consentVendors = vendorList.filter((v) => ['ads', 'analytics', 'session-replay', 'marketing'].includes(v.category));
  const cmpList = [...cmpHits.values()];
  const scanned = pages.filter((p) => !p.error);
  const failed = pages.filter((p) => p.error);

  // Tracking switched off on this build? The wp2next Analytics component renders
  // <meta name="wp2next-analytics" content="off"> when NEXT_PUBLIC_DISABLE_ANALYTICS is set (or in a dev build).
  const markerOff = scanned.filter((p) => p.analyticsMarker === 'off');
  const cfgAnalytics = [].concat(cfg?.tracking?.analytics ?? []).filter((x) => x && x !== 'none');
  const cfgExpectsTracking = cfgAnalytics.length > 0 || cfg?.tracking?.tagManager === 'gtm';
  const analyticsOff = { markerPages: markerOff.length, expected: cfgExpectsTracking ? (cfgAnalytics.join(', ') || 'gtm') : null };
  if (markerOff.length) {
    log('compliance-scan: WARNING: analytics is switched off on this build (NEXT_PUBLIC_DISABLE_ANALYTICS); tracker, banner, pre-consent and GPC results do not show launch behavior');
    add({ severity: 'high', category: 'consent', finding: `Analytics is switched off on this build (wp2next-analytics=off on ${markerOff.length} of ${scanned.length} page(s)), so the tracker inventory${consentVendors.length ? ' is incomplete' : ' is empty'} and the banner, pre-consent and GPC checks did not test real behavior`, evidence: { url: markerOff.slice(0, 3).map((p) => pathOf(p.url)).join(', '), request: `expected per wp2next.json: ${analyticsOff.expected || 'n/a'}` }, applies_if: 'Pre-launch gate on the Next build', rule: 'Scan validity', fix: 'Unset NEXT_PUBLIC_DISABLE_ANALYTICS for the environment you scan (Preview only, keep NEXT_PUBLIC_SITE_INDEXABLE unset), redeploy, publish the GTM container (or a GTM preview environment), then rerun. Re-run once more on the live domain after DNS.', detection: 'automated', confidence: 'high' });
  } else if (cfgExpectsTracking && !consentVendors.length && !local) {
    log('compliance-scan: WARNING: no trackers seen although wp2next.json expects some; consent results may be empty');
    add({ severity: 'medium', category: 'consent', finding: `No analytics or marketing trackers loaded, although wp2next.json expects ${analyticsOff.expected}`, evidence: { url: `${scanned.length} page(s) scanned` }, applies_if: 'Tracking is configured for this site', rule: 'Scan validity', fix: 'Check NEXT_PUBLIC_DISABLE_ANALYTICS is unset for this environment, that the GTM container is published, and that the CMP does not block every tag in the US. Then rerun.', detection: 'automated+review', confidence: 'needs-human' });
  }

  for (const p of failed) {
    add({ severity: 'info', category: 'security', finding: `Page could not be scanned: ${short(p.error, 100)}`, evidence: { url: pathOf(p.url) }, fix: 'Check the URL loads; rerun with --ignore-https-errors for self-signed certificates or a higher --timeout.', detection: 'automated', confidence: 'high' });
  }

  // Links
  const linkFinding = (type, label, sev, opts = {}) => {
    const e = allLinks[type];
    if (!e) {
      add({ severity: sev, category: opts.category || 'privacy', finding: `No ${label} link found on any scanned page`, evidence: { url: `${scanned.length} page(s) scanned` }, applies_if: opts.applies_if, rule: opts.rule, fix: opts.fix, detection: opts.detection || 'automated', confidence: opts.confidence || 'high' });
      return;
    }
    const missingFooter = scanned.filter((p) => !e.footerPages.has(p.url));
    if (opts.everyFooter && missingFooter.length) {
      add({ severity: 'low', category: opts.category || 'privacy', finding: `${label} link is not in the footer on ${missingFooter.length} of ${scanned.length} page(s)`, evidence: { url: missingFooter.slice(0, 5).map((p) => pathOf(p.url)).join(', ') }, applies_if: opts.applies_if, rule: opts.rule, fix: `Put the ${label} link in the shared footer so it shows on every page.`, detection: 'automated', confidence: 'high' });
    }
  };
  linkFinding('privacy', 'privacy policy', 'medium', { everyFooter: true, rule: 'CalOPPA (conspicuous privacy policy, UNVERIFIED citation); GDPR Art. 13; most US state privacy laws', fix: 'Publish a privacy policy page and link it in the footer on every page and next to every form.' });
  linkFinding('terms', 'terms of use', 'low', { category: 'terms', rule: 'Best practice (needed for e-commerce, user content or arbitration clauses)', fix: 'Add a Terms of Use page if the business sells online, accepts user content or wants arbitration terms; link it in the footer.', detection: 'automated+review', confidence: 'needs-human' });
  if (euContext || consentVendors.length) {
    linkFinding('cookie', 'cookie policy or cookie settings', euContext ? 'medium' : 'low', { applies_if: 'GDPR/ePrivacy audience; best practice everywhere', rule: 'ePrivacy Art. 5(3); GDPR transparency', fix: 'Publish a cookie policy (most CMPs generate one) and a "Cookie settings" link that reopens the banner.', detection: 'automated+review', confidence: euContext ? 'high' : 'needs-human' });
  }
  linkFinding('accessibility', 'accessibility statement', 'low', { category: 'a11y', applies_if: 'Best practice; effectively required for EU services covered by the European Accessibility Act', rule: 'EAA (Directive 2019/882); WCAG 2.2 AA conformance statement', fix: 'Publish an accessibility statement: target level (WCAG 2.2 AA), known issues, a contact for reporting barriers, and the date.', detection: 'automated', confidence: 'high' });
  if (usContext && (adVendors.length || vendorList.some((v) => v.category === 'marketing'))) {
    if (!allLinks.doNotSell && !allLinks.privacyChoices) {
      add({ severity: 'medium', category: 'privacy', finding: 'Ad or marketing pixels fire but there is no "Do Not Sell or Share My Personal Information" or "Your Privacy Choices" link', evidence: { request: adVendors.map((v) => v.vendor).join(', ') || 'marketing tags' }, applies_if: 'Business is covered by CCPA/CPRA (or a similar state law) and ad pixels count as "sharing"', rule: 'CCPA §1798.135; 11 CCR §7015 (alternative opt-out link)', fix: 'If covered: add the link (or "Your Privacy Choices" with the icon) in the footer, wired to the CMP opt-out. If not covered: record why in the compliance notes.', detection: 'automated+review', confidence: 'needs-human' });
    }
  }

  // Copyright year
  if (years.length) {
    const stale = years.filter((y) => y.year < YEAR);
    if (stale.length) add({ severity: 'low', category: 'terms', finding: `Copyright notice shows ${uniq(stale.map((y) => y.year)).join('/')}, not ${YEAR}, on ${stale.length} page(s)`, evidence: { url: stale.slice(0, 5).map((y) => pathOf(y.url)).join(', ') }, rule: 'Best practice', fix: 'Render the year from the current date in the shared footer component.', detection: 'automated', confidence: 'high' });
  } else {
    add({ severity: 'info', category: 'terms', finding: 'No copyright notice found in the footer', evidence: { url: 'footer' }, rule: 'Best practice', fix: 'Optional: add "© <year> <business name>" to the footer.', detection: 'automated', confidence: 'high' });
  }

  // CMP
  if (cmpList.length) {
    for (const c of cmpList) {
      if (/Complianz|WordPress plugin/.test(c.name)) {
        add({ severity: 'medium', category: 'consent', finding: `${c.name} detected. It only works inside WordPress and disappears at cutover`, evidence: { request: c.evidence.join('; ') }, applies_if: 'Site moves off WordPress', rule: 'Consent banner continuity', fix: 'Pick a SaaS CMP (Termly, CookieYes, Cookiebot are the closest matches), export the policy text into Sanity, and export consent records if the client needs proof of consent.', detection: 'automated', confidence: 'high' });
      }
    }
    if (cfgCmp?.provider && cfgCmp.provider !== 'none' && !cmpList.some((c) => c.provider === cfgCmp.provider)) {
      add({ severity: 'medium', category: 'consent', finding: `wp2next.json says the CMP is "${cfgCmp.provider}" but the scan detected ${cmpList.map((c) => c.name).join(', ')}`, evidence: { request: cmpList.flatMap((c) => c.evidence).slice(0, 3).join('; ') }, rule: 'Config matches the site', fix: 'Confirm which CMP is live and update tracking.cmp (or the site).', detection: 'automated+review', confidence: 'needs-human' });
    }
  } else if (euContext && consentVendors.length) {
    add({ severity: 'high', category: 'consent', finding: 'No consent banner (CMP) detected, but trackers that need consent are loading', evidence: { request: consentVendors.map((v) => v.vendor).join(', ') }, applies_if: 'EEA, UK or Swiss visitors', rule: 'ePrivacy Art. 5(3); GDPR Art. 6/7; Google EU User Consent Policy', fix: 'Add a CMP (tracking.cmp) loaded before GTM, with Consent Mode v2 defaults set to denied for EEA/UK/CH.', detection: 'automated', confidence: 'high' });
  } else if (cfgCmp?.provider && !['none', ''].includes(cfgCmp.provider)) {
    add({ severity: 'medium', category: 'consent', finding: `wp2next.json says the CMP is "${cfgCmp.provider}" but no CMP was detected on the site`, evidence: { url: pathOf(scan[0]) }, rule: 'Config matches the site', fix: 'Install the CMP script in the root layout before GTM (or the GTM template on the Consent Initialization trigger).', detection: 'automated+review', confidence: 'needs-human' });
  }

  // Consent Mode order
  const usesGoogle = vendorList.some((v) => /Google (Analytics|Ads|Tag Manager)/.test(v.vendor));
  if (dlInfo && usesGoogle) {
    const { consentDefaultIdx, gtmJsIdx, firstConfigIdx, consentParams } = dlInfo;
    const firstTag = [gtmJsIdx, firstConfigIdx].filter((x) => x >= 0).sort((a, b) => a - b)[0] ?? -1;
    if (consentDefaultIdx < 0) {
      add({ severity: euContext ? 'high' : 'info', category: 'consent', finding: 'Google tags load with no Consent Mode default in the dataLayer', evidence: { url: pathOf(scan[0]), request: `dataLayer entries: ${dlInfo.length}` }, applies_if: 'Google Ads / GA4 with EEA, UK or CH traffic', rule: 'Google EU User Consent Policy; Consent Mode v2', fix: 'Set gtag("consent","default",{ad_storage,analytics_storage,ad_user_data,ad_personalization: "denied", region:[EEA,UK,CH]}) in a beforeInteractive script before GTM.', detection: 'automated', confidence: euContext ? 'high' : 'needs-human' });
    } else {
      if (firstTag >= 0 && consentDefaultIdx > firstTag) add({ severity: euContext ? 'high' : 'low', category: 'consent', finding: 'Consent Mode default is set after Google tags started', evidence: { url: pathOf(scan[0]), request: `consent default at dataLayer[${consentDefaultIdx}], first tag at [${firstTag}]` }, applies_if: 'Google Ads / GA4 with EEA, UK or CH traffic', rule: 'Consent Mode v2 (default must precede tags)', fix: 'Move the consent default script above the GTM / gtag snippet (strategy="beforeInteractive").', detection: 'automated', confidence: 'high' });
      const need = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'].filter((k) => !consentParams.includes(k));
      if (need.length) add({ severity: euContext ? 'medium' : 'low', category: 'consent', finding: `Consent Mode default is missing ${need.join(', ')}`, evidence: { url: pathOf(scan[0]), request: `default params: ${consentParams.join(', ')}` }, applies_if: 'Google Ads / GA4 with EEA, UK or CH traffic', rule: 'Consent Mode v2 (all four parameters)', fix: 'Add the missing parameters to the consent default (and to the CMP update).', detection: 'automated', confidence: 'high' });
    }
  }

  // EU pre-consent
  if (euContext) {
    const cookies = [...euResult.cookies.values()];
    if (cookies.length) {
      add({ severity: 'high', category: 'consent', finding: `Non-essential cookies set before any consent (EU visit): ${cookies.map((c) => c.name).slice(0, 8).join(', ')}`, evidence: { url: uniq(cookies.flatMap((c) => c.pages)).slice(0, 5).join(', '), cookie: cookies.map((c) => `${c.name} (${c.vendor})`).slice(0, 10).join('; ') }, applies_if: 'EEA, UK or Swiss visitors', rule: 'ePrivacy Art. 5(3); UK PECR reg. 6; Google EU User Consent Policy', fix: 'Block these tags until consent: Consent Mode v2 default denied for EEA/UK/CH, CMP auto-blocker on, non-Google tags gated on ad_storage / analytics_storage.', detection: 'automated', confidence: 'high' });
    }
    const euTrack = [...euResult.vendors.values()].filter((v) => ['ads', 'session-replay', 'marketing'].includes(v.category) || (v.category === 'analytics' && !(v.vendor === 'Google Analytics' && [...v.gcs].some((g) => /^G1[01]0$/.test(g)) && ![...v.gcs].some((g) => g === 'G111'))));
    if (euTrack.length) {
      add({ severity: cookies.length ? 'medium' : 'medium', category: 'consent', finding: `Tracking requests sent before consent (EU visit): ${euTrack.map((v) => v.vendor).join(', ')}`, evidence: { url: uniq(euTrack.flatMap((v) => v.pages)).slice(0, 5).join(', '), request: euTrack.map((v) => short(v.sample, 90)).slice(0, 3).join('; ') }, applies_if: 'EEA, UK or Swiss visitors', rule: 'ePrivacy Art. 5(3); GDPR Art. 6', fix: 'Gate these tags on consent. Google requests carrying gcs=G100 are Consent Mode cookieless pings (advanced mode), which a lawyer should confirm is acceptable for this site.', detection: 'automated+review', confidence: 'needs-human' });
    }
    add({ severity: 'info', category: 'consent', finding: 'The EU check sets a German locale and timezone but still uses this machine\'s own IP address. A CMP that decides by IP location may have shown its non-EU behavior', evidence: { url: `${euResult.pages} page(s)` }, applies_if: 'EEA, UK or Swiss visitors', rule: 'Scan limitation', fix: 'Confirm by loading the site through an EU VPN or the CMP\'s preview mode.', detection: 'manual', confidence: 'needs-human' });
  }

  // GPC
  if (usContext) {
    const gpcAds = [...gpcResult.vendors.values()].filter((v) => v.category === 'ads');
    if (gpcAds.length) {
      add({ severity: gpcInScope ? 'high' : 'low', category: 'consent', finding: `Ad pixels still fire with Global Privacy Control on: ${gpcAds.map((v) => v.vendor).join(', ')}`, evidence: { url: uniq(gpcAds.flatMap((v) => v.pages)).slice(0, 5).join(', '), request: gpcAds.map((v) => short(v.sample, 90)).slice(0, 3).join('; ') }, applies_if: 'Business covered by a state law that requires honoring GPC (CA, CO, CT, TX, OR, MT, DE, NE, NH, NJ, MN, MD; AL from 2027)', rule: 'CCPA regs 11 CCR §7025; state opt-out preference signal rules', fix: 'Turn on the CMP\'s "respect GPC" setting (or read navigator.globalPrivacyControl and deny ad_storage / ad_user_data / ad_personalization). In California, also show whether the signal was honored.', detection: 'automated+review', confidence: 'needs-human' });
    } else if ([...usPlain.vendors.values()].some((v) => v.category === 'ads')) {
      add({ severity: 'info', category: 'consent', finding: 'Ad pixels stop when Global Privacy Control is on (good)', evidence: { url: `${gpcResult.pages} page(s)` }, rule: 'GPC', fix: 'None. Keep this behavior after any CMP or tag change.', detection: 'automated', confidence: 'high' });
    }
  }

  // Policy disclosure diff
  if (policyText && vendorList.length) {
    const disclosable = vendorList.filter((v) => !['tag-manager', 'cmp', 'fonts'].includes(v.category));
    const missing = disclosable.filter((v) => !v.keywords.some((k) => policyText.toLowerCase().includes(k.trim().toLowerCase())));
    if (missing.length) add({ severity: 'medium', category: 'privacy', finding: `Privacy policy does not mention: ${uniq(missing.map((v) => v.vendor)).join(', ')}`, evidence: { url: pathOf(policyUrl) }, rule: 'GDPR Art. 13; CCPA notice at collection; FTC Act §5 (accurate disclosures)', fix: 'Update the policy to name each service, what it collects and why (or confirm the generic wording covers it).', detection: 'automated+review', confidence: 'needs-human' });
  } else if (!policyText && allLinks.privacy) {
    add({ severity: 'info', category: 'privacy', finding: 'Privacy policy page could not be read automatically, so tracker disclosures were not compared', evidence: { url: policyLink?.href || '' }, rule: 'GDPR Art. 13', fix: 'Compare the tracker inventory in this report with the policy by hand.', detection: 'manual', confidence: 'needs-human' });
  }

  // Forms
  for (const f of formRows) {
    const where = `${pathOf(f.url)} form #${f.index}${f.id ? ` (${f.id})` : ''}`;
    if (!f.privacyNear) add({ severity: 'medium', category: 'forms', finding: 'Form has no privacy policy link nearby', evidence: { url: where }, rule: 'GDPR Art. 13 (notice at collection); CCPA notice at collection', fix: 'Add a short line under the submit button: "We use your details to reply. See our Privacy Policy."', detection: 'automated', confidence: 'high' });
    if (f.hasTel) {
      const t = f.text;
      const consentText = /(consent|agree|authori[sz]e|opt[- ]?in).{0,250}(call|text|sms|messag)/i.test(t) || /msg\.?\s*(&|and)\s*data rates/i.test(t);
      const smsBits = { rates: /data rates may apply/i.test(t), stop: /\bSTOP\b/.test(t), help: /\bHELP\b/.test(t), freq: /frequency|msgs?\/(mo|month|week)|message frequency/i.test(t) };
      const prechecked = f.checkboxes.some((c) => c.checked && /(call|text|sms|messag|contact)/i.test(c.label));
      if (prechecked) add({ severity: 'high', category: 'forms', finding: 'Call/text consent checkbox is pre-checked', evidence: { url: where }, applies_if: 'Phone number used for marketing calls or texts', rule: 'TCPA 47 CFR §64.1200 (prior express written consent)', fix: 'Leave the consent checkbox unchecked by default and do not make it required to submit.', detection: 'automated', confidence: 'high' });
      if (!consentText) add({ severity: 'high', category: 'forms', finding: 'Form collects a phone number with no call/text consent language', evidence: { url: where }, applies_if: 'The business calls or texts leads for marketing (autodialer, prerecorded messages or SMS)', rule: 'TCPA 47 CFR §64.1200; carrier 10DLC opt-in rules', fix: 'If phone numbers are used for marketing calls or texts: add an unchecked consent checkbox with the program name, message frequency, "Msg & data rates may apply", STOP/HELP, and links to the privacy policy and terms. If they are only used to reply to the enquiry, record that.', detection: 'automated+review', confidence: 'needs-human' });
      else if (!(smsBits.rates && smsBits.stop)) add({ severity: 'medium', category: 'forms', finding: 'Text-message consent wording looks incomplete for 10DLC', evidence: { url: where, request: `rates:${smsBits.rates} STOP:${smsBits.stop} HELP:${smsBits.help} frequency:${smsBits.freq}` }, applies_if: 'Business texts leads over US long codes', rule: 'Carrier 10DLC opt-in requirements (wording UNVERIFIED)', fix: 'Include program name, message frequency, "Msg & data rates may apply", "Reply STOP to opt out, HELP for help", and privacy/terms links.', detection: 'automated+review', confidence: 'needs-human' });
    }
    if (f.hasEmail && (f.newsletter || f.emailOnly)) {
      const box = f.checkboxes.find((c) => /(newsletter|email|marketing|subscribe|updates|news)/i.test(c.label));
      if (box?.checked) add({ severity: 'medium', category: 'forms', finding: 'Email marketing checkbox is pre-checked', evidence: { url: where }, applies_if: 'EU/UK (GDPR/PECR) or Canadian (CASL) recipients', rule: 'GDPR Art. 7 / PECR reg. 22; CASL', fix: 'Leave it unchecked by default.', detection: 'automated', confidence: 'high' });
      else if (!box) add({ severity: euContext || R.includes('canada') ? 'medium' : 'low', category: 'forms', finding: 'Newsletter/email sign-up has no separate consent checkbox', evidence: { url: where }, applies_if: 'EU/UK or Canadian recipients need opt-in; US (CAN-SPAM) is opt-out', rule: 'GDPR/PECR; CASL; CAN-SPAM (postal address + unsubscribe in every email)', fix: 'Add an unchecked "Email me news and offers" checkbox, or rely on the sign-up itself only if all recipients are in the US. Emails themselves need a postal address and unsubscribe link (manual check).', detection: 'automated+review', confidence: 'needs-human' });
    }
  }
  const orphanFields = pages.filter((p) => p.fieldsOutsideForms);
  if (orphanFields.length) add({ severity: 'info', category: 'forms', finding: 'Phone or email fields outside a <form> element were not checked for consent wording', evidence: { url: orphanFields.slice(0, 5).map((p) => pathOf(p.url)).join(', ') }, rule: 'Scan limitation', fix: 'Check these fields by hand (or wrap them in a <form>).', detection: 'manual', confidence: 'needs-human' });

  // Captcha disclosure
  if (captchaSeen.has('Google reCAPTCHA') && !recaptchaDisclosed) {
    add({ severity: 'low', category: 'forms', finding: 'reCAPTCHA loads but the badge is hidden and the disclosure text was not found', evidence: { request: 'google.com/recaptcha' }, rule: 'Google reCAPTCHA terms (badge or disclosure text, wording UNVERIFIED)', fix: 'Show the badge, or add "This site is protected by reCAPTCHA and the Google Privacy Policy and Terms of Service apply." near the form. List it in the privacy policy.', detection: 'automated', confidence: 'high' });
  }
  for (const c of captchaSeen) if (c !== 'Google reCAPTCHA') add({ severity: 'info', category: 'forms', finding: `${c} is used on forms`, evidence: { request: c }, rule: 'Disclosure', fix: `Name ${c} in the privacy policy.`, detection: 'automated+review', confidence: 'needs-human' });
  if (captchaSeen.size) add({ severity: 'info', category: 'a11y', finding: 'A captcha is in use; image or puzzle challenges fail WCAG 2.2 accessible authentication', evidence: { request: [...captchaSeen].join(', ') }, rule: 'WCAG 2.2 SC 3.3.8', fix: 'Prefer invisible / non-interactive challenges (Turnstile managed, reCAPTCHA v3) plus the honeypot.', detection: 'automated+review', confidence: 'needs-human' });

  // Accessibility
  for (const e of [...a11y.values()].sort((x, y) => rank(y.impact) - rank(x.impact))) {
    const sev = e.impact === 'critical' ? 'high' : e.impact === 'serious' ? 'medium' : 'low';
    add({ severity: sev, category: 'a11y', finding: `${e.help} (${e.id}, ${e.impact})`, evidence: { url: uniq(e.pages).slice(0, 5).join(', ') + (e.pages.length > 5 ? ` +${e.pages.length - 5} more` : ''), request: `${e.nodes} element(s); e.g. ${e.targets.join(' | ')}` }, applies_if: 'Always (ADA Title III risk in the US; EAA in the EU)', rule: `WCAG 2.2 AA (${e.tags.join(', ')}); ${e.helpUrl}`, fix: 'Fix in the shared component so every page inherits it; see the rule link.', detection: 'automated', confidence: 'high' });
  }
  if (!args.axe) add({ severity: 'info', category: 'a11y', finding: 'Accessibility scan skipped (--no-axe)', evidence: {}, fix: 'Rerun without --no-axe.', detection: 'automated', confidence: 'high' });

  // Security
  const h = mainHeaders || {};
  if (local) {
    add({ severity: 'info', category: 'security', finding: 'HTTPS, HSTS and redirect checks skipped on a local host', evidence: { url: args.base }, rule: 'Scan limitation', fix: 'Rerun against the Vercel preview or production URL before launch.', detection: 'automated', confidence: 'high' });
  } else {
    if (!args.base.startsWith('https:')) add({ severity: 'high', category: 'security', finding: 'Site is served over plain HTTP', evidence: { url: args.base }, rule: 'Security best practice; required for forms that collect personal data', fix: 'Serve over HTTPS (Vercel does this by default on custom domains).', detection: 'automated', confidence: 'high' });
    const hsts = h['strict-transport-security'] || '';
    const maxAge = Number((/max-age=(\d+)/i.exec(hsts) || [])[1] || 0);
    if (args.base.startsWith('https:') && maxAge < 31536000) add({ severity: 'medium', category: 'security', finding: hsts ? `HSTS max-age is ${maxAge}s (under 1 year)` : 'No Strict-Transport-Security header', evidence: { url: args.base, request: hsts || '(none)' }, rule: 'OWASP secure headers', fix: 'Send Strict-Transport-Security: max-age=63072000; includeSubDomains (after confirming every subdomain is HTTPS).', detection: 'automated', confidence: 'high' });
    if (httpRedirect && !httpRedirect.error && !(httpRedirect.status >= 300 && httpRedirect.status < 400 && /^https:/i.test(httpRedirect.location))) add({ severity: 'medium', category: 'security', finding: 'HTTP does not redirect to HTTPS', evidence: { url: args.base.replace(/^https:/, 'http:'), request: `status ${httpRedirect.status} ${httpRedirect.location}` }, rule: 'Security best practice', fix: 'Redirect every http:// request to https:// (Vercel does this automatically for its domains).', detection: 'automated', confidence: 'high' });
  }
  const hdrs = [
    ['content-security-policy', 'Content-Security-Policy', 'low', 'Add a CSP that allows the CMP, GTM and analytics hosts (nonce-based in Next middleware). Start in Report-Only.'],
    ['x-content-type-options', 'X-Content-Type-Options', 'medium', 'Send X-Content-Type-Options: nosniff (next.config headers()).'],
    ['referrer-policy', 'Referrer-Policy', 'low', 'Send Referrer-Policy: strict-origin-when-cross-origin.'],
    ['permissions-policy', 'Permissions-Policy', 'low', 'Send a Permissions-Policy that turns off camera, microphone, geolocation unless used.'],
  ];
  for (const [k, label, sev, fix] of hdrs) if (!h[k]) add({ severity: sev, category: 'security', finding: `Missing ${label} header`, evidence: { url: args.base }, rule: 'OWASP secure headers', fix, detection: 'automated', confidence: 'high' });
  if (!h['x-frame-options'] && !/frame-ancestors/i.test(h['content-security-policy'] || '')) add({ severity: 'medium', category: 'security', finding: 'Page can be framed by other sites (no X-Frame-Options or CSP frame-ancestors)', evidence: { url: args.base }, rule: 'OWASP clickjacking defense', fix: "Send X-Frame-Options: SAMEORIGIN or CSP frame-ancestors 'self'.", detection: 'automated', confidence: 'high' });
  const mixedPages = pages.filter((p) => p.mixed?.length);
  if (mixedPages.length) add({ severity: 'medium', category: 'security', finding: `Mixed content: ${mixedPages.length} HTTPS page(s) request http:// resources`, evidence: { url: mixedPages.slice(0, 5).map((p) => pathOf(p.url)).join(', '), request: short(mixedPages[0].mixed[0], 120) }, rule: 'Mixed content (browsers block or warn)', fix: 'Change those URLs to https:// (usually hardcoded links in WP content).', detection: 'automated', confidence: 'high' });
  if (insecureCookies.size) add({ severity: 'low', category: 'security', finding: `First-party cookies without the Secure flag: ${[...insecureCookies].slice(0, 8).join(', ')}`, evidence: { cookie: [...insecureCookies].join(', ') }, rule: 'OWASP session management', fix: 'Set Secure (and HttpOnly for session cookies, SameSite=Lax) where the site sets these cookies.', detection: 'automated', confidence: 'high' });

  internalRouteFindings(internalRoutes, listing);

  // Industry
  if (healthPixelPages.length) add({ severity: 'high', category: 'industry', finding: `Tracking fires on health-related pages: ${healthPixelPages.map((p) => pathOf(p.url)).slice(0, 5).join(', ')}`, evidence: { url: healthPixelPages.map((p) => pathOf(p.url)).slice(0, 5).join(', '), request: uniq(healthPixelPages.flatMap((p) => p.vendors)).join(', ') }, applies_if: 'HIPAA covered entity or business associate; WA My Health My Data Act; FTC Health Breach Notification Rule', rule: 'HIPAA; FTC HBNR; WA MHMDA (status of HHS tracking guidance UNVERIFIED)', fix: 'Remove ad pixels and session replay from appointment, patient and condition pages; get legal review before re-adding.', detection: 'automated+review', confidence: 'needs-human' });

  // -------------------------------------------------------------------------------------------
  // Report
  // -------------------------------------------------------------------------------------------
  const sevOrder = { high: 0, medium: 1, low: 2, info: 3 };
  findings.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity] || a.id.localeCompare(b.id));
  const counts = { high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;

  const needs = needsAnswers({ regionsKnown, industryAnswered, adVendors, formRows, euContext, cmpList, cfgCmp, consentVendors });

  const report = {
    tool: 'wp2next compliance-scan', version: TOOL_VERSION, date: DATE,
    disclaimer: DISCLAIMER,
    base: args.base, label: args.label || null, local,
    regions: R, regionsSource: args.regions ? 'flag' : regionsKnown ? 'config' : 'assumed', industry, industryAnswered,
    source, pagesScanned: scan.length, pagesFailed: failed.length, skipped, offSiteIgnored: offSite.length,
    privacyPages: privacyUrls.length, axe: args.axe ? (axeVersion || 'unknown') : 'skipped',
    playwright: pw.name,
    extraHeaders: args.headerNames,
    analyticsOff,
    internalRoutes: { ...internalRoutes, routes: internalRoutes.routes.map(({ html, ...r }) => r) },
    summary: counts,
    cmp: cmpList.map((c) => ({ provider: c.provider, name: c.name, id: c.id, googleCertified: GOOGLE_CERTIFIED.has(c.provider), evidence: c.evidence, signatureNote: 'signatures UNVERIFIED; confirm' })),
    trackers: vendorList.map((v) => ({ vendor: v.vendor, category: v.category, requests: v.count, sample: v.sample })),
    thirdPartyHosts: [...inv.thirdParty].sort(),
    euPreConsent: euContext ? { cookies: [...euResult.cookies.values()], vendors: [...euResult.vendors.values()].map((v) => ({ vendor: v.vendor, category: v.category, gcs: [...v.gcs], pages: v.pages })) } : null,
    gpc: usContext ? { withoutGpc: [...usPlain.vendors.keys()], withGpc: [...gpcResult.vendors.keys()] } : null,
    needsAnswers: needs,
    findings,
    pages,
  };

  fs.mkdirSync(args.out, { recursive: true });
  const stem = path.join(args.out, `${DATE}${args.label ? `-${args.label}` : ''}`);
  fs.writeFileSync(`${stem}.json`, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(`${stem}.md`, renderMarkdown(report, industry));
  log(`compliance-scan: ${counts.high} high, ${counts.medium} medium, ${counts.low} low, ${counts.info} info`);
  log(`compliance-scan: wrote ${stem}.md and ${stem}.json`);
  process.stdout.write(`${JSON.stringify({ report: `${stem}.md`, json: `${stem}.json`, summary: counts })}\n`);
  process.exit(counts.high ? 2 : 0);
}

function rank(impact) { return { minor: 1, moderate: 2, serious: 3, critical: 4 }[impact] || 0; }

const DISCLAIMER = 'This report is generated by an automated scan plus a general checklist. It is provided for informational purposes only and is not legal advice. It does not establish an attorney-client relationship. Laws differ by jurisdiction, change often, and depend on facts about your business that this tool cannot verify, such as revenue, data volumes, audience and industry. Automated scans cannot detect every compliance or accessibility issue. Consult a qualified attorney before relying on this report or making compliance decisions.';

function needsAnswers({ regionsKnown, industryAnswered, adVendors, formRows, euContext, cmpList, cfgCmp, consentVendors }) {
  const q = [];
  if (!regionsKnown) q.push({ key: 'compliance.regions', question: 'Where are the visitors and customers? (US, specific US states, EU/UK/Switzerland, Canada, other). The scan assumed US only, so it skipped the EU pre-consent check.' });
  if (!industryAnswered) q.push({ key: 'compliance.industry', question: 'Which industry is the business in? Health, legal, finance/lending, real estate, alcohol/cannabis/vape, education, nonprofit, an audience of children under 13, or none of these.' });
  q.push({ key: 'business-size', question: 'Roughly: annual revenue (over or under $26.6M), and how many people\'s data the site collects per year (over or under 10k / 35k / 100k)? US state privacy laws switch on at these thresholds; see compliance-checklist.md.' });
  if (adVendors.length) q.push({ key: 'sale-or-share', question: `Ad pixels load (${uniq(adVendors.map((v) => v.vendor)).join(', ')}). Is the business covered by CCPA or another state law that treats this as "sharing"? If yes, it needs the opt-out link and GPC support.` });
  if (formRows.some((f) => f.hasTel)) q.push({ key: 'phone-marketing', question: 'Are phone numbers from the forms used for marketing calls or text messages (not just replies to the enquiry)? If yes, TCPA consent wording is required.' });
  if (formRows.some((f) => f.hasEmail)) q.push({ key: 'email-marketing', question: 'Do form emails go onto a marketing list? Which email tool sends them (for CAN-SPAM/CASL checks of the emails themselves)?' });
  if ((euContext || consentVendors.length) && !cmpList.length && !(cfgCmp?.provider && cfgCmp.provider !== 'none')) q.push({ key: 'tracking.cmp.provider', question: 'Which consent banner (CMP) should the site use? Termly, CookieYes and Cookiebot have free tiers; none if US-only with no banner.' });
  q.push({ key: 'public-entity', question: 'Is the client a state or local government body, or an EU business with 10+ staff selling to consumers? Then accessibility rules (DOJ Title II / European Accessibility Act) apply directly.' });
  q.push({ key: 'form-data', question: 'Where do form submissions go (email, CRM, Sanity), who can read them, and how long are they kept?' });
  return q;
}

const MANUAL = [
  ['Privacy', 'Privacy policy content matches what the site collects, which vendors receive it, retention, and how to make requests'],
  ['Privacy', 'Business identity and contact details (name, postal address, email or phone) are on the site'],
  ['Privacy', 'If covered by a US state law: request process (access, delete, correct, opt out) works and is described'],
  ['Consent', 'Click Accept, Reject and Settings in the banner: tags follow each choice (GTM Tag Assistant or the browser network tab)'],
  ['Consent', 'Cookie policy lists every cookie the scan found; "Cookie settings" link reopens the banner'],
  ['Accessibility', 'Keyboard-only pass through menus, banner, modals and forms: no traps, visible focus, logical order, skip link'],
  ['Accessibility', 'Screen reader pass (VoiceOver and NVDA): landmarks, headings, link names, alt text that means something, form errors announced'],
  ['Accessibility', 'Captions/transcripts for video and audio; no autoplay over 5 s without pause; prefers-reduced-motion respected'],
  ['Accessibility', 'Contrast on images, gradients, hover and focus states; reflow at 320 px and 200% zoom; targets at least 24×24 px'],
  ['Accessibility', 'Accessibility statement: target level, known issues, contact, date'],
  ['Forms', 'Each form: what happens to the data, who receives it, retention; a test submission arrives'],
  ['Email', 'Marketing emails include a postal address and a working unsubscribe link (CAN-SPAM)'],
  ['Security', 'Form submissions are not stored in a public Sanity dataset; secrets are only in the secret store'],
];

function renderMarkdown(r, industry) {
  const L = [];
  const host = new URL(r.base).host;
  L.push(`# Compliance scan: ${host} (${r.date}${r.label ? `, ${r.label}` : ''})`, '');
  L.push(`> **Not legal advice.** ${r.disclaimer}`, '');
  L.push(`Base: ${r.base} · Pages scanned: ${r.pagesScanned}${r.skipped.length ? ` (skipped ${r.skipped.length} over the cap)` : ''} from ${r.source} · Regions: ${r.regions.join(', ')}${r.regionsSource === 'assumed' ? ' (assumed; set compliance.regions)' : r.regionsSource === 'config' ? ' (wp2next.json)' : ''} · Industry: ${industry.join(', ') || (r.industryAnswered ? 'none' : 'not set')} · axe-core ${r.axe} · ${r.playwright}`, '');

  L.push('## Executive summary', '');
  L.push(`| High | Medium | Low | Info |`, `|---|---|---|---|`, `| ${r.summary.high} | ${r.summary.medium} | ${r.summary.low} | ${r.summary.info} |`, '');
  const highs = r.findings.filter((f) => f.severity === 'high');
  if (highs.length) { L.push('Fix first:'); for (const f of highs.slice(0, 8)) L.push(`- **${f.id}** ${f.finding}${f.confidence === 'needs-human' ? ' (needs your answers)' : ''}`); L.push(''); }
  else L.push('No high-severity findings from the automated scan. The manual checklist still applies.', '');
  L.push(`- Consent banner: ${r.cmp.length ? r.cmp.map((c) => `${c.name}${c.id ? ` (id ${c.id})` : ''}${c.googleCertified ? ', Google-certified' : ''}`).join('; ') + ' (detection signatures are unverified; confirm)' : 'none detected'}`);
  L.push(`- Trackers seen: ${r.trackers.length ? r.trackers.map((t) => `${t.vendor} [${t.category}]`).join(', ') : 'none'}`);
  if (r.gpc) L.push(`- With Global Privacy Control on: ${r.gpc.withGpc.length ? r.gpc.withGpc.join(', ') : 'no known trackers'}`);
  if (r.local) L.push('- Local host: HTTPS/HSTS checks were skipped. Rerun on the preview or production URL before launch.');
  if (r.analyticsOff?.markerPages) L.push('- **Analytics was switched off on this build** (NEXT_PUBLIC_DISABLE_ANALYTICS). Consent results are not valid for launch; rerun with tracking on.');
  if (r.extraHeaders?.length) L.push(`- Extra request headers sent to ${r.base} only (values hidden): ${r.extraHeaders.join(', ')}`);
  if (r.internalRoutes?.checked) L.push(`- Internal routes (${r.internalRoutes.env}): ${r.internalRoutes.routes.map((x) => `${x.route} ${x.state === 'off' ? `${x.status} (off)` : x.state === 'on' ? `on, X-Robots-Tag ${x.xRobotsTag || 'missing'}` : `${x.status ?? x.error}`}`).join('; ')}`);
  else if (r.internalRoutes?.reason) L.push(`- Internal routes check: ${r.internalRoutes.reason}`);
  L.push('');

  L.push('## Needs your answers', '', 'Several findings depend on facts only the business knows. Answer these, then record them in `wp2next.json` (`compliance.regions`, `compliance.industry`) and rerun.', '');
  r.needsAnswers.forEach((q, i) => L.push(`${i + 1}. ${q.question} (\`${q.key}\`)`));
  L.push('');

  L.push('## Automated findings', '');
  if (!r.findings.length) L.push('None.', '');
  else {
    L.push('| Severity | ID | Finding | Evidence | Rule | Fix | Needs human |', '|---|---|---|---|---|---|---|');
    for (const f of r.findings) {
      const ev = [f.evidence.url, f.evidence.cookie, f.evidence.request].filter(Boolean).join(' · ');
      L.push(`| ${f.severity} | ${f.id} | ${mdEsc(f.finding)} | ${mdEsc(short(ev, 220))} | ${mdEsc(f.rule)} | ${mdEsc(f.fix)} | ${f.confidence === 'needs-human' ? 'yes' : 'no'} |`);
    }
    L.push('', '`applies_if` and full evidence for each row are in the JSON report.', '');
  }
  L.push('### Tracker inventory', '');
  if (r.trackers.length) {
    L.push('| Vendor | Category | Requests | Example |', '|---|---|---|---|');
    for (const t of r.trackers) L.push(`| ${mdEsc(t.vendor)} | ${t.category} | ${t.requests} | ${mdEsc(short(t.sample, 90))} |`);
  } else L.push('No known tracker hosts were requested.');
  L.push('', `Other third-party hosts: ${r.thirdPartyHosts.length ? r.thirdPartyHosts.join(', ') : 'none'}`, '');
  if (r.euPreConsent) {
    L.push('### EU visit before any consent', '');
    L.push(`Cookies: ${r.euPreConsent.cookies.length ? r.euPreConsent.cookies.map((c) => `${c.name} (${c.vendor})`).join(', ') : 'no non-essential cookies'}`);
    L.push(`Requests: ${r.euPreConsent.vendors.length ? r.euPreConsent.vendors.map((v) => `${v.vendor}${v.gcs.length ? ` gcs=${v.gcs.join('/')}` : ''}`).join(', ') : 'no known trackers'}`, '');
  }

  L.push('## Manual checklist', '', 'Automated tools catch only part of what matters. Work through these by hand; the full list with state-law table is in the wp2next skill at `references/compliance-checklist.md`.', '');
  for (const [area, item] of MANUAL) L.push(`- [ ] **${area}:** ${item}`);
  const IND = {
    health: 'HIPAA/BAA with every vendor that sees patient data; no ad pixels on appointment, patient or condition pages; WA My Health My Data and NV health-data laws',
    legal: 'State bar advertising rules; "Attorney Advertising" label where required (e.g. NY); contact forms say no attorney-client relationship is formed',
    finance: 'GLBA privacy notice; Equal Housing Lender logo and NMLS ID where lending; Reg Z / Reg DD trigger-term disclosures in ads',
    'real-estate': 'Equal Housing Opportunity logo or slogan; broker license number and state brokerage disclosures (e.g. TX IABS); MLS/IDX attribution',
    'alcohol-cannabis': 'Age gate (21+): alcohol by industry code, cannabis and vape by state law; state shipping and advertising limits',
    education: 'FERPA; Section 504 (federally funded schools); COPPA for K-12',
    nonprofit: 'State charitable solicitation disclosures on donation pages; 501(c)(3) deductibility wording; donor privacy',
    kids: 'COPPA: verifiable parental consent before collecting data from under-13s; no behavioral ads',
  };
  const ind = industry.filter((i) => IND[i]);
  if (ind.length) { L.push('', 'Industry:'); for (const i of ind) L.push(`- [ ] **${i}:** ${IND[i]}`); }
  L.push('', '---', '', `_Generated by wp2next compliance-scan ${r.version}. ${r.disclaimer}_`, '');
  return L.join('\n');
}

main().catch((e) => { process.stderr.write(`compliance-scan: failed: ${e?.stack || e}\n`); process.exit(1); });

# Lighthouse: before and after

`scripts/lighthouse.mjs` measures the same pages on WordPress and on the Next build, so speed,
accessibility and SEO can be compared like for like. Results land in `.wp2next/lighthouse/` and feed
`wp2next status --dashboard`.

`$SKILL` = this skill's folder (SKILL.md §1).

## When to run it

| When | Command (from the repo root) | Why |
|---|---|---|
| Phase 4 (parity baseline) | `node "$SKILL/scripts/lighthouse.mjs" --base https://<localSlug>.local --label wp` | The WordPress "before" numbers |
| Phase 9 or 12, and in `optimize` / `upgrade` | `pnpm --filter web build`, then `pnpm --filter web start` (or the Vercel preview URL), then `--base http://localhost:3000 --label next` | The Next "after" numbers |
| Phase 12, on the protected production deployment before DNS moves | `$S run -- node "$SKILL/scripts/lighthouse.mjs" --base https://<vercelProject>.vercel.app --label next-prelaunch` | The launch gate on the real host (see "Protected Vercel deployments") |
| Before launch, on the production or preview domain | add `--psi` | Real-visitor (field) data, if Google has any for the site |

Label names other commands use: `wp` (phase 4), `wp-live` (optional live-host baseline), `next`
(phase 9), `next-prelaunch` (phase 12), `next-pre-optimize` / `next-post-optimize` (`optimize`),
`next-pre-upgrade` (`upgrade`). The dashboard compares the newest `wp` run with the **newest `next*`
run by date**, skipping `next-pre-*` baselines, and prints which label and file it used. To compare
other runs: `status-dashboard.py --before-label wp-live --after-label next-prelaunch`.

Always measure the **production build** (`next build && next start`) or a Vercel preview, never
`next dev`: dev mode is slow on purpose and its scores mean nothing.

Measure WordPress where it runs: the Local site is the usual baseline. If the live WordPress host is
public, a second baseline against it (`--label wp-live`) shows real hosting speed; Local runs on
your laptop and is not comparable with Vercel for Performance, only for Accessibility, Best
practices and SEO.

After a run, record the date: `$PY "$SKILL/scripts/config.py" set lighthouse.lastRun <YYYY-MM-DD> --project`.

## Setup

The script loads `lighthouse` and `chrome-launcher` from the project's `node_modules` (the current
folder and its parents, then `apps/web`). Install them once as dev dependencies:

```bash
pnpm add -D -w lighthouse chrome-launcher     # repo root of the pnpm workspace
```

If they are missing, the script says so and exits with code 3; it never installs anything itself.
Lighthouse needs a recent Node; check the "Node version" line in its
[README](https://github.com/GoogleChrome/lighthouse#readme) (checked 2026-12; tested here with
lighthouse 13.6.0 on Node 24).

Chrome: the script uses `--chrome <path>`, else `CHROME_PATH`, else an installed Chrome (found by
chrome-launcher), else the Chromium that Playwright already downloaded for the parity tools. No
browser at all: `pnpm --filter @{code}/web exec playwright install chromium`.

## Options

```
--base URL        site root; page paths are joined to it
--label NAME      wp | next | any lowercase name (wp-live, next-preview ...)    required
--pages-ts FILE   pages from apps/web/scripts/pages.ts (the default when that file exists)
--urls FILE       one path or full URL per line, # comments allowed
--runs N          runs per page and form factor, median kept (default 3)
--form LIST       mobile,desktop (default both)
--out DIR         default .wp2next/lighthouse
--psi             PageSpeed Insights field data (public URLs only)
--chrome PATH     browser binary
--insecure        accept self-signed certificates (automatic for *.local, *.test, localhost)
--include-404     measure the /does-not-exist/ probe too (skipped by default)
--no-vercel-bypass  don't use VERCEL_AUTOMATION_BYPASS_SECRET even when it is set
--dry-run         print the page list and settings (including whether the bypass is on), run nothing
```

Without `pages.ts` or `--urls` it measures the home page only. Keep the list short (5 to 10
representative pages): each page costs about 10 to 20 seconds per run and form factor.

## Output

`.wp2next/lighthouse/<label>-<YYYY-MM-DD>.json` (a second run on the same day replaces it):

```json
{
  "tool": "wp2next lighthouse", "version": 1, "label": "next", "date": "2026-12-01",
  "base": "http://localhost:3000", "runs": 3, "forms": ["mobile", "desktop"], "lighthouseVersion": "13.6.0",
  "pages": {
    "/": {
      "mobile":  { "perf": 96, "a11y": 100, "bp": 96, "seo": 100, "lcp": 1850, "cls": 0.01, "inp": null, "tbt": 40, "runs": 3 },
      "desktop": { "perf": 99, "a11y": 100, "bp": 96, "seo": 100, "lcp": 520,  "cls": 0,    "inp": null, "tbt": 0,  "runs": 3 }
    },
    "/broken/": { "mobile": { "perf": null, "...": null, "runs": 0, "error": "ERRORED_DOCUMENT_REQUEST: ..." } }
  },
  "medians": { "mobile": { "perf": 96, "...": 0 }, "desktop": { "...": 0 } },
  "skipped": [{ "path": "/does-not-exist/", "reason": "404 probe" }]
}
```

- Scores are 0 to 100. `lcp`, `tbt` and `inp` are milliseconds; `cls` has no unit.
- Each value is the median of that metric over the runs; `medians` is the median over pages.
- `inp` is `null` in lab runs: INP needs real interactions, and Lighthouse's navigation mode reports
  Total Blocking Time as the lab stand-in ([web.dev on INP](https://web.dev/articles/inp), checked
  2026-12). With `--psi`, `inp` is the field value when Google has one, and each page gets a
  `field` object: `{ lcp, cls, inp, category, scope: "url" | "origin" }` or `{ error }`.
- `vercelBypass` says what happened with the bypass (`off (...)`, `cookie set for <origin> only`,
  `not accepted (HTTP 401)` ...). It never holds the secret.
- The file holds no secrets and no personal data. wp2next commits `.wp2next/lighthouse/` so the
  baselines survive (see `references/commands/status.md` → "What goes in git").

## Reading the results

Lighthouse colors: 0 to 49 poor, 50 to 89 needs improvement, 90 to 100 good
([Lighthouse scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring), checked 2026-12).
Core Web Vitals "good" at the 75th percentile of real visits: LCP 2.5 s or less, INP 200 ms or less,
CLS 0.1 or less ([web.dev](https://web.dev/articles/vitals), checked 2026-12). Lab numbers are a
guide; field numbers are what Google uses.

Lab scores move between runs (network, CPU load, extensions), which is why the script keeps the
median of three ([Lighthouse variability](https://github.com/GoogleChrome/lighthouse/blob/main/docs/variability.md)).
Close other heavy apps while it runs and compare runs from the same machine.

How the dashboard flags changes (WordPress → Next, same page and form factor):

| Metric | Flagged as a regression when Next is… |
|---|---|
| Accessibility, SEO | lower at all. **This blocks the launch gate** (fix it, or record an approved departure) |
| Performance, Best practices | 5 or more points lower |
| LCP | slower by more than 100 ms and 10% |
| TBT, INP | slower by more than 50 ms and 10% |
| CLS | higher by more than 0.02 |

In pixel-parity mode, fix Accessibility/SEO regressions without visual change where possible (alt
text, labels, heading order, meta). A fix that changes how the page looks is a departure: ask first
and record it in `departures`. After parity sign-off, `wp2next optimize` takes over the rest.

## Field data (`--psi`)

PageSpeed Insights returns Chrome UX Report data for public URLs with enough traffic. It is skipped
for local hosts. New sites usually have none at launch; run it again a month after cutover.

- API: `https://www.googleapis.com/pagespeedonline/v5/runPagespeed`
  ([get started](https://developers.google.com/speed/docs/insights/v5/get-started), checked 2026-12).
- A key is optional on paper, but the shared keyless quota was exhausted when tested (HTTP 429,
  2026-12). Create a key in Google Cloud (APIs & Services → Credentials, restricted to the
  PageSpeed Insights API) and store it in the secret store:
  ```bash
  $S put PSI_API_KEY          # value from a hidden prompt, never argv
  $S run -- node "$SKILL/scripts/lighthouse.mjs" --base https://example.com --label next --psi
  ```
- The script sends the key in the `X-Goog-Api-Key` header, never in the URL, and never prints it.
  Header support is the general Google Cloud API-key mechanism
  ([API keys](https://cloud.google.com/docs/authentication/api-keys-use)); for PageSpeed it is
  UNVERIFIED. If calls fail with 400 or 403 while the key is valid, report it with `wp2next feedback`.
- CLS: the API reports the CLS percentile multiplied by 100; the script divides it back
  (UNVERIFIED; compare with the PageSpeed web UI once).

## Protected Vercel deployments

With Deployment Protection on (the default), previews and `<vercelProject>.vercel.app` show a Vercel
login to anything without a session, so Lighthouse would measure the login page. The fix is the
**Protection Bypass for Automation** secret that `references/infra.md` sets up in phase 11
([Vercel docs](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation),
checked 2026-12).

Run the script under the secret store, so the value is only in its environment:

```bash
$S run -- node "$SKILL/scripts/lighthouse.mjs" --base https://<vercelProject>.vercel.app --label next-prelaunch
```

What the script does with `VERCEL_AUTOMATION_BYPASS_SECRET`:
1. One request to the `--base` URL, with the secret in the `x-vercel-protection-bypass` header and
   `x-vercel-set-bypass-cookie: true`. Nothing goes in the URL.
2. Vercel answers with a redirect that sets a bypass cookie (`SameSite=Lax`; documented on the page
   above, checked 2026-12). The script puts it into the measuring Chrome as a
   **host-only** cookie for that exact origin (a `Domain=` attribute is ignored), through the
   `puppeteer-core` copy that ships with Lighthouse.
3. Lighthouse then loads the pages normally. Fonts, CDNs, analytics and other hosts never receive
   the secret or the cookie, and Lighthouse's storage reset does not clear cookies (checked in
   lighthouse 13.6.0, `clearStorageTypes`).

It is skipped for `wp*` labels, without `--base`, or with `--no-vercel-bypass`. The value is never
printed or written; `--dry-run` shows only whether it would be used. If Vercel answers 401 or 403,
the script says so and measures anyway (pages then show as errors): the secret belongs to another
project or was regenerated. Tested against a local stand-in server only; the cookie step on a real
Vercel deployment is UNVERIFIED (checked 2026-12). If it fails there, measure a local production
build (`next build && next start`) instead and report it with `wp2next feedback`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Exit 3, "not found in this project's node_modules" | `pnpm add -D -w lighthouse chrome-launcher` |
| Exit 3, "could not start Chrome" | Install Chrome, pass `--chrome`, or `pnpm --filter @{code}/web exec playwright install chromium` |
| `ERRORED_DOCUMENT_REQUEST` | The URL did not return 200. Check it in a browser; Local sites must be running |
| Certificate errors on a staging host | `--insecure` |
| Scores swing by 10+ points | Close other apps, use `--runs 5`, compare same-machine runs only |
| Next Performance much worse than WordPress on Local | You measured `next dev`. Use `next build && next start` |
| Every page errors on a `*.vercel.app` URL | Deployment Protection. Run under `secrets.py run --` with `VERCEL_AUTOMATION_BYPASS_SECRET` (see above) |
| "rejected the bypass secret (HTTP 401)" | The secret is from another project or was regenerated: copy the current one into `secrets.py put VERCEL_AUTOMATION_BYPASS_SECRET` |
| The dashboard shows an older Next run | It picks the newest `next*` run by date, not `next-pre-*`. Pass `--after-label <label>` to `status-dashboard.py` |

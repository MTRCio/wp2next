# wp2next compliance [url|all]

Read-only gap scan: privacy, terms and cookie pages; consent banner vs trackers that actually fire;
US state privacy items (Do Not Sell/Share link, Global Privacy Control); EU/UK pre-consent cookies;
accessibility (axe-core, WCAG 2.2 AA) plus the manual checklist; form consent (CAN-SPAM, TCPA, SMS);
industry triggers; security headers. Writes `.compliance/reports/<YYYY-MM-DD>.md` and `.json`.
Never edits site code, never clicks a banner, never submits a form.

**It never claims a site is compliant.** Every report and every summary you give says "not legal
advice". Findings that depend on business facts are marked `needs-human`. Say "no open high findings",
never "compliant", "passes GDPR" or "ADA compliant".

Files: `scripts/compliance-scan.mjs` (automated part), `references/compliance-checklist.md` (manual
checklist, US state-law table, industry triggers, severity rules). Human guide: `docs/guides/compliance.md`.

## When to run it

| When | Target | Why |
|---|---|---|
| migrate phase 1 (baseline) | The WordPress site: `https://{LOCAL_SLUG}.local` (`--ignore-https-errors`), and the live domain if the user agrees | Gap inventory: what to fix in the new site, carry over, or ask the client about |
| migrate phase 12 (pre-launch gate A) | The **production deployment** `https://{VERCEL_PROJECT}.vercel.app` **with tracking on**, before DNS moves, through the bypass header (see "Tracking must be on" below) | The gate: no open high finding, or each one accepted in writing |
| Right after DNS (post-launch) | The live domain, `--label postlaunch` | Confirms the real banner, trackers and headers on the domain visitors use. Mandatory in the cutover checklist |
| Any time | Any URL | After tracking, CMP or form changes; before `handoff` (`compliance.lastScan` older than the last deploy) |

### Tracking must be on

Phase 11 pushes `NEXT_PUBLIC_DISABLE_ANALYTICS=1`, and with it set the site loads no CMP script and no
tracker, so a scan would test nothing. The wp2next `Analytics` component renders
`<meta name="wp2next-analytics" content="off">` in that state; the scanner reads it and reports a
**high** finding ("Analytics is switched off on this build"), so the gate cannot pass by accident. When
`wp2next.json` expects tracking and no tracker loads at all, it adds a medium "no trackers seen" row
and a stderr warning.

The gate follows migrate phase 12, cutover step 1 (one path, so the report tests what visitors will
get):
1. Turn tracking on for the **production** deployment while the domain still serves WordPress: with
   GTM, import and publish the container (check it in GTM Preview against WordPress first if WordPress
   loads the same container); remove `NEXT_PUBLIC_DISABLE_ANALYTICS` from the Vercel **Production**
   environment; leave `NEXT_PUBLIC_SITE_INDEXABLE` unset; redeploy production.
2. Scan `https://{VERCEL_PROJECT}.vercel.app` under `secrets.py run --`, so the bypass header gets
   through Deployment Protection (next section):
   ```bash
   $S run -- node "$SKILL/scripts/compliance-scan.mjs" --modules apps/web \
     --base https://{VERCEL_PROJECT}.vercel.app --label prelaunch
   ```
3. Check the report is about the real site: its tracker list matches what `tracking` configured and
   the pages are the site's, not a Vercel login page. No trackers on a site that has them, or one
   page titled like a login wall, is not a pass: fix the bypass or the env var and rescan.
4. Right after DNS moves, re-scan the live domain (`--label postlaunch`, no bypass needed) and compare.

Don't scan a preview deployment for the gate: Preview keeps `NEXT_PUBLIC_DISABLE_ANALYTICS=1`, so it
would only produce the "Analytics is switched off" finding.

### Protected Vercel deployments

Vercel Deployment Protection (Standard Protection, the default for new projects, covers preview
deployments; checked 2026-12, [docs](https://vercel.com/docs/deployment-protection)) answers the
scanner with a login page. The scanner detects that (401 from Vercel or a redirect to a Vercel login)
and exits 1 with instructions instead of scanning the login page. To scan a protected deployment:

1. Ask the user to create the secret: Vercel → Project → Settings → Deployment Protection →
   **Protection Bypass for Automation** → Add. Vercel then exposes it to builds as the system variable
   `VERCEL_AUTOMATION_BYPASS_SECRET` ([docs](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation), checked 2026-12).
2. The user stores it: `secrets.py put VERCEL_AUTOMATION_BYPASS_SECRET` (hidden prompt, never chat).
3. Run the scan under `secrets.py run -- node "$SKILL/scripts/compliance-scan.mjs" ...`. Whenever
   `VERCEL_AUTOMATION_BYPASS_SECRET` is in the environment the scanner sends it as the
   `x-vercel-protection-bypass` header, **only** to `--base`'s own origin (never to tracker or CMP
   hosts), and never prints it or writes it to the report (the report lists header names only).
   `--no-vercel-bypass` turns that off. Other headers: `--header 'Name: env:VAR'` reads the value from
   the environment; never put a secret value in the command line itself.

Standard Protection covers every deployment URL, including the generated production URL
`{VERCEL_PROJECT}.vercel.app`; only the production custom domain is public (checked 2026-12,
[docs](https://vercel.com/docs/deployment-protection)). So before DNS moves, every gate scan needs the
bypass; after DNS, scan `https://{DOMAIN}` without it. `handoff` regenerates the bypass secret.

Local `next dev` (`http://localhost:3000`) is fine while building, but security headers and HTTPS are
only checked on a real host, and dev mode can differ from production. The gate uses a deployment.

## 1. Resolve the target and options

- `wp2next compliance <url>`: the URL's origin is `--base`. A bare origin (`https://acme.local/`)
  scans the sitemap pages, up to 25. A URL with a path scans that page plus the home page
  (`--urls <url>`).
- `wp2next compliance all`: whole sitemap, `--max 500`. Warn that this takes a few seconds per page.
- No argument: ask (AskUserQuestion, or a numbered list), recommendation first:
  1. In phase 12: the production deployment `https://{VERCEL_PROJECT}.vercel.app` under
     `secrets.py run --` (Recommended; after DNS: `https://{DOMAIN}`), else
  2. `http://localhost:3000` if a dev server answers, else
  3. the WP baseline `https://{LOCAL_SLUG}.local`.
- Regions and industry come from `wp2next.json` → `compliance.regions` / `compliance.industry`
  (the script reads `./wp2next.json`; pass `--config <path>` from elsewhere). If either is empty, run
  anyway (regions default to `us`) and put the questions under "Needs your answers"; offer to record
  the answers with `config.py set compliance.regions '["us","eu-uk"]' --project`.
- `--label baseline` for the WP scan and `--label prelaunch` for the gate, so both reports survive on
  the same day (`.compliance/reports/<date>-baseline.md`). No label = `<date>.md`, overwritten by a
  second unlabeled run that day.
- Report folder: `<repo>/.compliance/reports/`. Before a repo exists (phase 1 baseline), write to the
  working folder you use for the migration, then move it into the repo after phase 3. Reports contain
  URLs, cookie names and public tag/CMP IDs, no secrets. Commit them if the repo is private (they
  feed `handoff`); add `.compliance/` to `.gitignore` if the repo is public.

## 2. Preconditions (dependencies)

The script needs `playwright` and `@axe-core/playwright` (plus Playwright's Chromium). In a wp2next
repo they are devDependencies of `apps/web`. Check, and install only with the user's yes:

```bash
pnpm --filter @{code}/web exec node -e "require.resolve('playwright');require.resolve('@axe-core/playwright')" && echo ok
pnpm --filter @{code}/web add -D playwright @axe-core/playwright      # with the user's yes
pnpm --filter @{code}/web exec playwright install chromium
```

No repo yet (WP baseline): a scratch folder in the home folder, never inside the WordPress site.
One command per line, so it works in bash and PowerShell (on Windows prefer this over `/tmp`, which
Git Bash and Node resolve to different folders); then pass `--modules ~/wp2next-scan` (absolute):

```bash
$PY -c "import os;os.makedirs(os.path.expanduser('~/wp2next-scan'),exist_ok=True)"
cd ~/wp2next-scan
npm init -y
npm i playwright @axe-core/playwright
npx playwright install chromium
```

Missing dependencies make the script exit 3 with these same instructions. Do not work around it with
`--no-axe` unless the user asks; the accessibility rows would be missing from the report.

## 3. Run it as a side process

The command:

```bash
node "$SKILL/scripts/compliance-scan.mjs" --modules apps/web \
  --base <origin> [--urls <file|sitemap url|page url>] [--regions us,eu-uk] [--industry health] \
  [--label baseline|prelaunch|postlaunch] [--ignore-https-errors] [--max 25] [--privacy-pages 5] \
  [--out .compliance/reports] [--header 'Name: env:VAR'] [--no-vercel-bypass]
# protected Vercel deployment: prefix with  $S run --
```

Unknown `--regions` or `--industry` values (or bad ones in `wp2next.json`) stop the scan with exit 1,
so a typo can't silently skip checks. Regions: `us`, `us-<state>`, `eu-uk` (also `eu`, `eea`, `uk`,
`ch`), `canada`, `other`.

- `--modules`: the folder whose `node_modules` has the dependencies (`apps/web`, or the scratch folder).
- `--ignore-https-errors` for Local `.local` sites (self-signed certificates).
- Exit codes: `0` report written, no high findings · `2` report written, high findings present (the
  normal result of a first scan; keep going) · `1` scan failed (site not running, bad URL; the error
  says which, including "behind Vercel Deployment Protection") · `3` dependencies missing.
- The last stdout line is JSON: `{"report": "<md path>", "json": "<json path>", "summary": {...}}`.
  Progress goes to stderr.
- Time: about 3–8 s per page, plus 2 extra loads per page for the first `--privacy-pages` pages.

How to run it without blocking the main thread:
- **Claude Code:** Bash with `run_in_background: true`, then read the report when it finishes. For a
  scan you also want summarized, use a background subagent (Agent tool, `run_in_background: true`,
  `subagent_type: general-purpose`) with this brief:

  ```
  Run a read-only wp2next compliance scan. Do not edit any file except the report folder. Do not
  install anything, click consent banners, submit forms, or print secrets.
  Command: <the exact command above>
  When it finishes (exit 0 or 2), read the .md report and reply with: the report path, the severity
  counts, every high finding (id, finding, needs-human yes/no), and the "Needs your answers" list.
  On exit 1 or 3, reply with the error text only.
  ```
- **Codex, Cursor, others:** run the plain `node …/compliance-scan.mjs` command in a normal terminal
  (Recommended), or in a second agent session, or inline if neither exists. It is a plain Node script,
  so any terminal works. The scan needs network access (the site, tracker hosts), Chromium and write
  access to `.compliance/reports/`. Codex's default sandbox blocks network access, so a `codex exec`
  run only works if the user approves the sandbox escalation for it; the exact `codex exec` sandbox
  flags are UNVERIFIED (checked 2026-12), so prefer the plain terminal.

## 4. Use the result (main thread)

1. Read the `.md` (and the `.json` for `applies_if` and full evidence). Show the user the severity
   counts, every high finding, and the "Needs your answers" list. Start or end with: "This is an
   automated gap scan, not legal advice."
2. Record the scan date: `$PY "$SKILL/scripts/config.py" set compliance.lastScan <YYYY-MM-DD> --project`.
3. Ask the "Needs your answers" questions you can't answer from config. Record regions and industry
   in `wp2next.json`; record business facts (revenue band, data volumes, "not covered by CCPA because…",
   "phone numbers only used to reply") in the project CLAUDE.md under **Compliance notes** with who
   answered and the date. Never invent these answers. If the user asks "do I legally need X?", say
   the scan can't decide that and point them to a lawyer (and `references/compliance-checklist.md` for
   what to ask).
4. Rerun after answers change regions or industry: the checks differ.
5. Turn findings into work, but don't do it in this command (it is read-only):
   - Consent and tracker findings → migrate phase 5 tracking wiring / `wp2next tracking`; CMP choice
     is the user's (`tracking.cmp.provider`). Never pick or invent a CMP.
   - Missing pages (privacy, cookie, terms, accessibility statement) → content the client supplies or
     generates with their CMP's policy generator; wp2next builds the page and the footer link.
     Never write legal text yourself beyond a clearly marked placeholder.
   - Form consent wording → the client approves the exact text; wp2next adds it to the shared form
     component. When `forms.destinations` includes `hubspot` and a form type uses `mode: "form"`
     (`forms.hubspot.forms`), HubSpot creates a **marketing** contact: the form needs visible
     marketing-consent wording and a checkbox where the regions require opt-in, and the adapter must
     send that exact wording as HubSpot's consent text (`forms.hubspot.forms.<type>.consent.processText`,
     plus `marketingText` for a subscription). Check the rendered form's wording against those
     fields (the scan can't see the server-side mapping) and list a mismatch as a
     medium finding for the gate. CRM mode (`mode: "crm"`) creates non-marketing contacts: check only
     that the privacy notice covers sharing form data with the CRM. Same for `monday`.
   - Accessibility → fix in shared components; desktop changes in pixel mode need approval and a
     departure entry (same as `audit`).
   - Security headers → `next.config` `headers()` (CSP in Report-Only first).
6. Baseline (phase 1): mark each gap "fix in the new site", "carry over as is" or "client decision" in
   the plan. Pre-launch (phase 12): compare with the baseline; list fixed, still open and new findings.

## 5. Interpreting findings

- `severity`: high / medium / low / info (rules in `references/compliance-checklist.md` §9).
- `confidence: needs-human`: the finding depends on facts the scan can't know (is the business
  covered, are phone numbers used for marketing). Don't call these violations; call them questions.
- `detection`: `automated`, `automated+review`, or `manual`.
- Known limits, say them when relevant:
  - The EU check fakes a German locale and timezone, not an EU IP address. A CMP that geolocates by
    IP may show its US behavior (the report adds an info row).
  - Google requests carrying `gcs=G100` are Consent Mode cookieless pings (advanced mode). The scan
    does not count them as pre-consent tracking, but lists them; whether they're acceptable is a
    legal question.
  - CMP and cookie signatures are unverified background knowledge; confirm the detected provider/ID.
  - Banners, menus and modals are scanned only in their initial state. The manual checklist covers
    keyboard and screen-reader passes, banner choices, and emails.
  - Phone/email fields outside a `<form>` element aren't checked for consent wording (info row).
  - Security headers, HTTPS and HSTS are skipped on `localhost`, `*.local` and `*.test`.
- False positives: if a finding is wrong (e.g. a "privacy" link the matcher missed because it's an
  icon), say so in the summary and in CLAUDE.md Compliance notes; don't edit the report.

## 6. Industry triggers

`compliance.industry` values (`health`, `legal`, `finance`, `real-estate`, `alcohol-cannabis`,
`education`, `nonprofit`, `kids`, or `["none"]`) add that industry's items to the report's manual
checklist. `health` also makes the scan flag ad, analytics or session-replay requests on
appointment, patient-portal, booking, symptom, condition or treatment URLs as high/needs-human. The
full trigger table is `references/compliance-checklist.md` §8. If the site's content clearly
suggests an industry that config doesn't list (a dental practice with `["none"]`), ask once.

## 7. Pre-launch gate (migrate phase 12)

Run it against the production deployment with tracking on (§"Tracking must be on"); a report with
the "Analytics is switched off" finding never passes the gate. Also check the internal routes, which
must never be indexable (same bypass as the scan; the secret stays in the environment):

```bash
$S run -- node -e '
const base = process.argv[1], h = { "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET || "" };
for (const p of ["/brand/", "/components/"]) fetch(base + p, { headers: h, redirect: "manual" })
  .then(r => console.log(p, r.status, r.headers.get("x-robots-tag")));' https://{VERCEL_PROJECT}.vercel.app
```
Each line must show `404` (switched off) or `noindex, nofollow`; anything else is a high finding
(an internal page or a brand file could be indexed). Neither path may appear in `/sitemap.xml`. Passes when every high finding is fixed, or the user (or client) accepted it in writing: a line in
CLAUDE.md → Cutover / Compliance notes with the finding id, the decision, who decided and the date.
A `needs-human` high with no answer is open. Keep the latest report path in CLAUDE.md; `handoff`
links it in `HANDOFF.md`. After DNS moves, run `compliance <domain> --label postlaunch` and compare
with the gate report; a new high finding there is a launch bug.

## Rules

- Read-only. No edits outside `.compliance/reports/` and `compliance.lastScan`.
- Never click Accept/Reject, never submit forms, never log in.
- Never print secrets. Reports hold public IDs only (tag IDs, CMP site keys).
- Never say a site "is compliant". Always include the not-legal-advice line.
- Never present an UNVERIFIED item from the checklist as settled law; say "unverified" when quoting it.

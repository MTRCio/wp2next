# wp2next status

Report where a migration is and what the next checkpoint is. Read-only: no edits, no network calls
that create anything, no secret values. Run from inside the project repo (or pass its path:
`status <path>`).

`status --dashboard` also builds a one-page HTML dashboard (section 5). It writes only
`.wp2next/status.html` and, after a yes, `status.dashboardUrl` in `wp2next.json`.

`$SKILL` = this skill's folder (SKILL.md §1).

## 1. Find the project

```bash
cd "<path or current dir>"
$PY "$SKILL/scripts/config.py" path --project      # nearest wp2next.json, exit 1 if none
$PY "$SKILL/scripts/config.py" validate --project
$PY "$SKILL/scripts/config.py" show --scope project
```

No `wp2next.json`: look for signs of an older build (`apps/web`, `packages/sanity`, `CLAUDE.md`
mentioning wp2next). If none, say there is no migration here and suggest `wp2next migrate`.

If found, it is a project from wp2next 1.x. Offer to create `wp2next.json` (with the user's yes):

```bash
$PY "$SKILL/scripts/config.py" init-project wp2next.json --code <code>
# init-project stamps the INSTALLED version and fills names from your naming patterns.
# Correct both, or `wp2next upgrade` thinks the project is current and stops:
$PY "$SKILL/scripts/config.py" set wp2next.version 1.0.0 --project
$PY "$SKILL/scripts/config.py" set repo "<name from: git remote get-url origin>" --project
$PY "$SKILL/scripts/config.py" set vercelProject "<projectName in .vercel/project.json>" --project
$PY "$SKILL/scripts/config.py" set studioHost "<studioHost in apps/studio/sanity.cli.ts>" --project
$PY "$SKILL/scripts/config.py" set sanity.projectId "<projectId in apps/studio/sanity.cli.ts>" --project
```

Read each value from the repo (skip a line when the file is missing; never guess), show them, then
fill `phases` from the evidence below. Then suggest `wp2next upgrade`.

## 2. Gather evidence (one batched shell call)

Bash. In PowerShell check the same paths with `Test-Path` / `Get-ChildItem` (SKILL.md §1b), or print
them all at once with `$PY -c "import glob;[print(p, len(glob.glob(p))) for p in [...]]"`.

```bash
git status --short | head -20; git log -1 --format='%h %cr %s'; git rev-parse --abbrev-ref HEAD
ls content/wordpress-site/export.json content/wordpress-site/custom.css 2>/dev/null
ls content/rendered/*.html 2>/dev/null | wc -l
ls -d assets/site-media 2>/dev/null
ls apps/web/package.json apps/studio/sanity.cli.ts packages/sanity/package.json 2>/dev/null
ls apps/web/scripts/{pages,capture,parity}.ts 2>/dev/null
ls -d apps/web/parity/wp/*/ 2>/dev/null
grep -c -- '--' apps/web/src/styles/tokens.css 2>/dev/null
ls packages/sanity/src/types.ts packages/sanity/src/queries.ts 2>/dev/null
ls packages/sanity/src/schemaTypes 2>/dev/null | head
grep -n 'appId' apps/studio/sanity.cli.ts 2>/dev/null
ls apps/web/src/app/api/contact/route.ts apps/web/src/app/api/revalidate/route.ts 2>/dev/null
ls apps/web/parity/report.html 2>/dev/null
ls -d .impeccable 2>/dev/null; ls .impeccable/reports 2>/dev/null | tail -3
git remote get-url origin 2>/dev/null
test -f .vercel/project.json && echo vercel-linked
ls docs/analytics/gtm-container.json docs/analytics/README.md CLAUDE.md 2>/dev/null
ls .compliance/reports/*.md 2>/dev/null | tail -1
test -f HANDOFF.md && echo handoff-doc
ls .wp2next/lighthouse/*.json 2>/dev/null | tail -4
ls .wp2next/seo/*.json .wp2next/content/audit-*.md 2>/dev/null | tail -4
ls -t .wp2next/optimize/ 2>/dev/null | head -5
ls packages/brand/brands/*.json docs/brand-signoff.md 2>/dev/null
```

For the latest compliance report, count findings by severity from its `.json` twin (names and counts
only, never paste evidence):

```bash
$PY -c "import glob,json,collections;fs=sorted(glob.glob('.compliance/reports/*.json'));d=json.load(open(fs[-1],encoding='utf-8')) if fs else None;rows=(d.get('findings',d) if isinstance(d,dict) else d) if fs else [];print(fs[-1] if fs else 'no report', dict(collections.Counter(r.get('severity','?') for r in rows)))"
```

Never open `.env*` files. Optional, only if the user asks for a live check: `pnpm lint`,
`pnpm typecheck`, `gh repo view --json url`, `vercel ls <project> --scope <team>`.

## 3. Map evidence to phases

| # | Phase | Evidence it is done |
|---|---|---|
| 1 | Inventory | `content/wordpress-site/export.json` exists; findings recorded in CLAUDE.md or the plan |
| 2 | Snapshot | `custom.css`, `theme/`, ≥1 file in `content/rendered/`, `assets/site-media/` |
| 3 | Scaffold | `apps/web`, `apps/studio`, `packages/sanity` exist; first commit made |
| 4 | Parity baseline | `pages.ts`, `capture.ts`, `apps/web/parity/wp/<width>/` folders |
| 5 | Tokens & chrome | `tokens.css` has tokens; `SiteHeader`/`SiteFooter` components exist |
| 6 | Content contract | `packages/sanity/src/types.ts` and `queries.ts` (or fixtures) |
| 7 | Sanity | schema types present; `sanity.projectId` set in `wp2next.json`; `appId` in `sanity.cli.ts` (Studio deployed) |
| 8 | Blocks & routes | `api/contact` and `api/revalidate` routes; `sitemap.ts`; redirects in `next.config.ts` |
| 9 | Parity loop | `apps/web/parity/report.html` (pixel/faithful) or a content-parity report (facelift) |
| 10 | Mobile + quality | `.impeccable/reports/` or `.impeccable/critique/` entries; departures recorded |
| 11 | Infrastructure | `origin` remote set; `.vercel/project.json`; webhook noted in CLAUDE.md |
| 12 | CLAUDE.md + cutover | CLAUDE.md has every section filled; `docs/analytics/README.md` exists; a pre-launch compliance report with no open high findings |

Two more lines come from config, not phases:

| Item | Source | Evidence |
|---|---|---|
| Compliance | `compliance.lastScan`, `compliance.industry`, `compliance.regions` | newest `.compliance/reports/<YYYY-MM-DD>.md`; severity counts from its `.json` |
| Handoff | `handoff.status` (`not-started`, `in-progress`, `done`), `handoff.supportUntil`, `handoff.checklist` | `HANDOFF.md` at the repo root |
| Completion report | `report.status` (`not-asked`, `declined`, `pending`, `sent`), `report.mode`, `report.sentAt` | none (opt-in; `references/commands/report.md`) |

Disagreements are reported the same way as phases: e.g. "`compliance.lastScan` is 2026-10-02 but
the newest report is 2026-11-20", or "`handoff.status` is done but `HANDOFF.md` is missing".

`wp2next.json` `phases` is the record; the evidence is the check. When they disagree, show both and
trust neither blindly: e.g. "phases.7 says done, but `sanity.projectId` is empty". Don't change
`phases` yourself; offer the exact command (`config.py set phases.<N> <state> --project`) and run
it only after a yes.

## 4. Report

Keep it short and plain:

```
<displayName> (<code>) · mode <mode> · branch <branch>, last commit <when>
Phase  State        Evidence
1      done         export.json, 43 pages
...
7      in-progress  schema present, Studio not deployed
Next checkpoint: phase 7 - Studio loads at https://<studioHost>.sanity.studio and an edit saves.
Compliance: last scan <date | never> · <n> high, <n> medium open (not legal advice)
Handoff: <status> · <done>/<total> checklist items · support until <date | not set>
Completion report: <not asked | declined | pending | sent <date> (anonymous|showcase)>
Blockers: <none | list>
Uncommitted changes: <n files | none>
```

- The next checkpoint text comes from `references/commands/migrate.md` → that phase's
  **Checkpoint**.
- Lighthouse: compare the newest `wp` run with the newest `next*` run **by date**, skipping
  `next-pre-*` baselines (so `next-prelaunch` or `next-post-optimize` wins over an older `next`).
  Name the label used, e.g. "Lighthouse (wp vs next-post-optimize, 2026-11-30)". Median scores only.
  Accessibility or SEO lower on Next than on WordPress is a Blocker (`references/lighthouse.md`). No
  `wp` file after phase 4 → suggest the baseline run.
- SEO: the newest `.wp2next/seo/parity-*.json`; its blockers are launch Blockers. None by phase 12 →
  suggest `wp2next seo parity`.
- Brand: edition and status from `packages/brand/brands/*.json`; open vs closed rows in
  `docs/brand-signoff.md` (open rows hold back the brand "release", not the site launch).
- Forms: `forms.destinations` in order (older projects: `forms.provider`); say so when Resend (the
  email safety net) is not among them.
- Mention open departures (`departures`), the tracking state (`tracking.analytics`,
  `tracking.tagManager`, `tracking.cmp.provider`, and whether the IDs they need are set) and
  whether the site is still noindex, if known.
- Compliance: never scanned before phase 11 → suggest `wp2next compliance` as the pre-launch gate;
  open high findings are listed under Blockers.
- Handoff: show it once phase 11 is done or `handoff.status` is not `not-started`. List the
  unchecked `handoff.checklist` items by name; `supportUntil` in the past is worth one line.
- Completion report: show it once phase 12 is done or `report.status` is not `not-asked`. `pending`
  (the user said yes but it hasn't gone out) is worth one line: "`wp2next report` sends it once the
  checks pass." `declined` is shown as-is and never re-offered. Never show `report.id`.
- End with one suggested next command, e.g. "Continue with `wp2next migrate` (resumes at phase 7)",
  "Run `wp2next compliance` before launch", or "Continue with `wp2next handoff`".
- If the user wants something to look at or share, offer `wp2next status --dashboard` in one line.

## 5. Dashboard (`status --dashboard`)

One self-contained HTML page: header with mode, next step and blockers; phase timeline; parity per
page and width; Lighthouse WordPress vs Next (mobile and desktop, four scores plus LCP, CLS, INP,
TBT, with changes and regressions flagged, and the label and file of each run); SEO (newest parity,
audit and aeo report, blockers, AI-crawler choice); compliance by severity; brand (edition, colors,
font licenses, open/closed sign-off rows, whether `/brand/` and `/components/` are on); form
destinations; tracking stack; content audit summary and voice guide; optimize reports; handoff
progress, the completion report status (never its ID) and departures. Missing data shows as "Not run yet", so it works at any phase.

```bash
$PY "$SKILL/scripts/status-dashboard.py"                  # nearest wp2next.json → .wp2next/status.html
$PY "$SKILL/scripts/status-dashboard.py" --project path/to/wp2next.json --out /tmp/status.html
$PY "$SKILL/scripts/status-dashboard.py" --after-label next-prelaunch   # pick the Next run to show
```

Lighthouse runs: WordPress = the newest `wp` run (`--before-label` to change); Next = the newest
`next*` run by date, not a `next-pre-*` baseline (`--after-label` to change).

It reads `wp2next.json`, `.wp2next/lighthouse/*.json` (`scripts/lighthouse.mjs`),
`apps/web/parity/report.json` and `{wp,next}/measurements.json`, `apps/web/parity/content-report.json`
(facelift), `.compliance/reports/*.json`, `.wp2next/seo/*.json`, `.wp2next/content/audit-*.md`,
`.wp2next/optimize/` file names, `packages/brand/brands/*.json`, `docs/brand-signoff.md`,
`.impeccable/reports/` file names and git. Python 3.9+, standard library only, no network.

What it leaves out on purpose: secrets (secret-named keys, token-shaped values and `token=...` /
`API_KEY: ...` assignments in notes are replaced), emails, phone numbers, form recipients, HubSpot
form ids and monday board ids (only counts and form types), home-folder paths, `key=`/`token=` URL
parameters, and the tracking IDs themselves (it shows "set" or "missing"). Compliance evidence is not copied, only
the finding titles. Still, glance at the page before sharing it: the page names, departure notes and
handoff notes come from the project.

The page has no scripts and a Content-Security-Policy that blocks every outside request. It follows
the system light/dark setting and fits a 375 px phone screen; wide tables scroll inside their box.

### Showing it

1. **The agent can publish private pages** (for example the Artifact tool in Claude Code or the
   Claude desktop app):
   - Read `status.dashboardUrl` from `wp2next.json`
     (`$PY "$SKILL/scripts/config.py" get status.dashboardUrl --scope project`).
   - Set: publish `.wp2next/status.html` to that same URL, so the link people already have keeps
     working. If the tool refuses because the page changed elsewhere, re-read it and publish again
     (the dashboard is generated, so the new file wins).
   - Empty: publish it as a new **private** page (title "`<displayName>` migration status"), then
     offer to save the link: `$PY "$SKILL/scripts/config.py" set status.dashboardUrl "<url>" --project`
     (after a yes). The URL is not a secret, but it is only useful to people the page is shared with.
   - Publishing never makes the page public. Sharing it is the user's choice in the tool's own UI.
2. **No publishing tool** (Codex, Cursor, other agents, or the user said "local only"): open the
   file with `$PY "$SKILL/scripts/fsutil.py" open .wp2next/status.html` (any OS and shell) or
   `status-dashboard.py --open`. In WSL, where those often fail, use
   `explorer.exe "$(wslpath -w .wp2next/status.html)"`. Tell the user the path.
3. Either way, also print the short text report from section 4.

### What goes in git

wp2next commits the records later commands need and ignores generated files:

- Commit: `.wp2next/notes/` (lessons for `contribute`), `.wp2next/lighthouse/` (baselines),
  `.wp2next/seo/`, `.wp2next/content/`, `.wp2next/optimize/` reports.
- Ignore: `.wp2next/status.html`, `.wp2next/contrib/`, `.wp2next/feedback/`, `.wp2next/report/`,
  `.wp2next/upgrade/*/`, `.wp2next/optimize/*-tmp/`.

If the project's `.gitignore` doesn't list these yet (older projects), offer to add those lines
(after a yes). The dashboard is regenerated from the committed data, so it never needs committing.

Refresh it whenever the numbers change: after a parity run, a Lighthouse run, a compliance scan or a
handoff step. Lighthouse runs themselves: `references/lighthouse.md`.


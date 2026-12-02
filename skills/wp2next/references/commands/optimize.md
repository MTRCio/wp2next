# wp2next optimize [all|<area>|<skill>] [--report-only] [--override-gate] [--cache-components]

Runs companion review skills (`references/companions.md`) and wp2next's own site checks (information
architecture, redirects, structured content) against the Next build as side processes, triages the
findings, applies only what is safe or approved on a branch, and proves the result with a before/after
capture diff and Lighthouse. Edits code: yes, isolated on `wp2next/optimize-<date>`.

## 1. Areas

| Area | Companion skill(s) | Looks at | Usually |
|---|---|---|---|
| `react` | `vercel-react-best-practices`, `vercel-composition-patterns` | Waterfalls, server/client split, rerenders, component APIs | `[safe]` |
| `bundle` | `next-bundle-optimizer` (audit mode) | Client JS on first load, duplicate deps, scripts that can wait (analytics, embeds, sliders) | `[safe]`, some `[visual]` (deferred widgets) |
| `caching` | Vercel plugin `cdn-caching`, `vercel-optimize` caching findings; `next-cache-components-*` only with `--cache-components` | `revalidate` values, webhook coverage, static vs dynamic routes, headers | `[safe]`, `[infra]`; `[cache-model]` without opt-in |
| `design` | `web-design-guidelines` | Accessibility, focus, forms, images, typography, motion | `[visual]` in pixel mode |
| `seo` | `seo-aeo-best-practices` | Metadata, Open Graph, sitemap, robots, JSON-LD, hreflang. The `seo` command (`references/commands/seo.md`) owns WP-vs-Next SEO parity and the full audit; this area only runs the companion review and passes overlaps to it | `[safe]` (additive), `[content]` (changes to existing values) |
| `vercel` | `vercel-optimize` | Cost and performance from production metrics: function invocations, data transfer, build minutes, Core Web Vitals | `[infra]`, `[safe]` |
| `ia` | wp2next (`scripts/redirect-audit.mjs --crawl`, §9) | Click depth, orphans, thin and duplicate pages, WordPress leftovers (date/author/attachment archives, tag sprawl, Uncategorized), nav vs traffic, slug hygiene | `[content]` (every change is a proposed departure) |
| `redirects` | wp2next (`scripts/redirect-audit.mjs`, §10) | Chains, loops, temporary redirects, missing old slugs, legacy WP URLs (`?p=`, `?page_id=`, feeds, uploads, `/index.php/`, `/category/uncategorized/`), Search Console 404s, trailing-slash and case variants, broken internal links | `[safe]` (restores a WP URL), `[content]` (changes a URL) |
| `structure` | wp2next (`references/structure.md`, §11); uses `content-modeling-best-practices`, `sanity-migration` if installed | Content that should be Sanity documents with references: team, locations, services, testimonials, FAQs, pricing, events, jobs, downloads, partners, reused blocks | `[model]` (rendering identical), else `[visual]`/`[content]` |
| `all` | Every companion area whose companion is installed (`vercel` only if the project is deployed and has traffic), plus `ia`, `redirects` and `structure` | | |

A skill name (`web-design-guidelines`, `vercel-optimize`, …) runs just that skill. Lighthouse runs
for every invocation that may change code (all except a report-only `ia`, `redirects` or `structure`
run). Missing companion: say so, print its install row from `companions.md`, and
continue with the other areas (or, for a single area, stop after offering the install).

`--cache-components`: opt into `cacheComponents` with the `next-cache-components-adoption` skill.
This is a departure from wp2next's caching pattern. Ask first, record it, and run it with the full
`upgrade`-style baseline and checks (`references/commands/upgrade.md` §4, §9). Never part of `all`.

## 2. Gate

Read `wp2next.json`: `mode`, `breakpoint` (default 992), `parity.signedOff`, `optimize.lastRun`.

| State | What optimize may do |
|---|---|
| `mode: facelift` | No gate. Visual findings are design decisions inside the new design; content, URL and metadata changes still need approval |
| `parity.signedOff` set (pixel or faithful) | Full run. `[safe]` fixes applied after the user OKs the list; `[visual]` at or above the breakpoint = proposed departure |
| Not signed off | Warn: "Parity is not signed off. Optimize will report only, or apply fixes that change nothing visible." Default `--report-only`. With `--override-gate` and an explicit yes, `[safe]` fixes may be applied; they must still pass the capture diff (§7). Never `[visual]` |

Per-area gate notes:
- `ia`: the report runs any time. Every IA change (merge, move, rename, drop, nav change) is a
  proposed departure: applied only after `parity.signedOff` or in facelift mode, one approval per item.
- `redirects`: the audit runs any time and is read-only. Before sign-off, findings that restore a
  WordPress URL belong to the migration itself (migrate phase 8 redirects, phase 12 redirect check):
  fix them there. After sign-off, a redirect that only keeps an old URL working is `[safe]`; one that
  changes where a URL goes (merges, renamed slugs, dropped archives) is `[content]` and a departure.
- `structure`: the proposal runs any time. Changes: pixel mode after sign-off; faithful and facelift
  earlier. Tag `[model]` when the rendered pages stay identical (capture diff PASS): it needs the
  user's OK but is not a departure. Anything visible is `[visual]`/`[content]`.

Offer optimize (once) when `parity.signedOff` is first set, and at phase 12, if
`companions.autoOffer` is not false. Don't nag after a no.

## 3. Preconditions

1. Inside a wp2next repo (`wp2next.json` at the root). `$S` = `$PY "$SKILL/scripts/secrets.py"` (SKILL.md §1).
2. Clean tree (`git status --porcelain` empty). If dirty, ask the user to commit or stash; never stash
   for them.
3. `pnpm lint`, `pnpm typecheck` and `$S run -- pnpm build` pass on the current branch.
4. Next 16+ (`apps/web/package.json`). On Next 15 (wp2next 1.x), `bundle`, `next-dev-loop` and
   `/_next/mcp` don't work: offer `wp2next upgrade` first, or skip those areas.
5. Companions for the chosen areas are installed (`companions.md` §2 "Detecting"). `ia`, `redirects`
   and `structure` need none (Node 24, the toolchain baseline, and Python 3 only).

## 4. Baseline (before anything changes)

Use a **production build**, never `next dev` (Next 16 CSS order can differ between them).

```bash
SKILL=<abs skill path>; D=$(date +%F)
git switch -c wp2next/optimize-$D
$S run -- pnpm --filter ./apps/web build
$S run -- pnpm --filter ./apps/web exec next start -p 3100     # background; note how to stop it
pnpm --filter ./apps/web exec tsx scripts/capture.ts --base=http://localhost:3100 --out=pre-optimize   # runs in apps/web
node "$SKILL/scripts/lighthouse.mjs" --base http://localhost:3100 --label next-pre-optimize   # → .wp2next/lighthouse/next-pre-optimize-<date>.json
```

- `capture.ts` writes `apps/web/parity/pre-optimize/<width>/*.png` + `measurements.json` (all widths in
  its default list). The folder is gitignored.
- Lighthouse runs from the repo root (pages from `apps/web/scripts/pages.ts`; needs `lighthouse` and
  `chrome-launcher` in the project, ask before adding them). Use the same flags for the after run.
- `area` `vercel`: the baseline is the production deployment's metrics (the skill collects them).
  Also note the date: Vercel metrics need days of traffic after a deploy to show an effect.
- Keep the server running until every reviewer has reported, then stop it.

## 5. Run the reviews as side processes

Reviews are **read-only**. One reviewer per area, in parallel where the agent allows.
Report path: `.wp2next/optimize/<YYYY-MM-DD>-<area>.md`.

### Claude Code

One Agent call per area:
- `description`: `optimize <area>`
- `subagent_type`: `general-purpose`
- `run_in_background`: `true`
- `prompt`: the brief below with placeholders filled.

```
You are running a read-only <area> review for a wp2next site. Do not edit, create or delete any file
except the report path below and the skill's own scratch files under .wp2next/optimize/<area>-tmp/.
Do not commit, push, run installers, deploy, or change any Vercel, Sanity or GitHub setting.
Do not print secrets or read .env files. Commands that need env: <python> "<abs skill path>/scripts/secrets.py" run -- <cmd> (<python> = the resolved $PY, e.g. py -3 on Windows). Shell: <bash | PowerShell>.

Repo: <abs repo path>
Production build running at: http://localhost:3100 (the main thread keeps it running until you finish;
if it is down, build and start one with the §4 commands on another port and say so)
Report: <abs repo path>/.wp2next/optimize/<YYYY-MM-DD>-<area>.md

1. Load these skills and follow their review/audit mode (never fix mode): <skill names>.
   For `ia`, `redirects` or `structure` instead: follow references/commands/optimize.md §<9|10|11>
   "Report" steps (scripts only, no skills needed).
2. <paste the override block from references/companions.md §4, placeholders filled>
3. You cannot ask the user questions. Put open questions in a "Questions for the user" section.
4. Report format. First lines:
     # Optimize: <area> (<date>)
     Method: <skill name@version, or "degraded: <reason>">
   Then one table: id | tag | finding | evidence (file:line, URL, metric) | proposed change | expected gain | risk
   Tags: [safe] no change to rendering at any width, copy, metadata, URLs, behavior, or settings
         [visual] changes how anything renders, at any width
         [content] changes copy, headings, titles, meta descriptions, canonical, slugs, URLs, nav or JSON-LD
         [model] changes the Sanity content model or moves content between documents, rendering identical
         [infra] needs a Vercel/Sanity/GitHub/DNS setting or plan change
         [conflict] contradicts a WP2NEXT OVERRIDE (cite which); not to be applied
         [cache-model] needs cacheComponents/'use cache'/partial prefetching
   When unsure between [safe] and [visual], use [visual].
5. Final message: report path, counts per tag, top 5 findings by expected gain.
```

Notes:
- Subagents cannot start their own subagents. A companion that wants sub-agents (e.g.
  `vercel-optimize`) runs degraded and should say so in `Method:`. For the full run, run that area
  in the main thread or a second session.
- Keep working on other things; read each report when its notification arrives.

### Codex, Cursor, others

- Open one extra session per area (new terminal tab or chat) in the repo and paste the brief, with
  `$<skill>` (Codex) or `/<skill>` (Cursor) in step 1. Codex CLI non-interactive:
  `codex exec "<brief>"`. Codex's sandbox needs approval for network (`vercel-optimize`) and for
  binding ports (`next-bundle-optimizer` capture, `next start`).
- No parallel sessions: run the briefs one after another inline, then continue.

## 6. Triage (main thread, with the user)

1. Read every report. Confirm each exists and has a `Method:` line.
2. Merge into one table, deduplicated, sorted by expected gain. Show it to the user.
3. Apply these rules; the user decides the rest:

| Tag | Pixel / faithful, signed off | Not signed off | Facelift |
|---|---|---|---|
| `[safe]` | Apply after the user OKs the list | Report only (apply only with `--override-gate` + yes) | Apply after OK |
| `[visual]` below the breakpoint | Ask; not a departure (mobile is already redesigned) | Report only | Ask |
| `[visual]` at or above the breakpoint | Proposed **departure**: ask per item; record if approved | Report only | Ask; a design change, not a departure |
| `[content]` | Ask per item; record as departure if approved | Report only | Ask per item; departure if approved |
| `[model]` | Ask per candidate; migration per `structure.md` §6; not a departure if the capture diff passes | Report only (faithful: ask) | Ask per candidate |
| `[infra]` | List with the exact setting and cost effect; each one is an external action needing its own yes. Not applied by this command's code changes | Same | Same |
| `[conflict]` | Rejected. Show them with the rule, so the user sees why | Same | Same |
| `[cache-model]` | Not in this run. Offer `optimize caching --cache-components` as a separate project | Same | Same |

4. Rejected and deferred items go to `.wp2next/optimize/ignore.md` (one line each: id, reason, date)
   so later runs don't propose them again. Reviewers read this file if it exists.

## 7. Apply and verify

Apply on `wp2next/optimize-<date>` (created in §4). Either the main thread, or (Claude Code) one
background Agent with `isolation: "worktree"` and a brief like `polish.md` §3 that lists the approved
ids and pastes the override block. Rules:

- One approved id per commit: `optimize(<area>): <what> [<id>]`.
- After each commit: `pnpm lint` and `pnpm typecheck`. Use `next-dev-loop` / `next-devtools-mcp` for
  runtime errors if installed.
- Fixes stay inside the process rules (no inline styles, no helper classes, shared components, tokens).

Then verify the whole branch:

```bash
$S run -- pnpm --filter ./apps/web build
$S run -- pnpm --filter ./apps/web exec next start -p 3100     # background
pnpm --filter ./apps/web exec tsx scripts/capture.ts --base=http://localhost:3100 --out=post-optimize
# capture diff: upgrade.md Appendix A (from the repo root) with A=pre-optimize B=post-optimize
node "$SKILL/scripts/lighthouse.mjs" --base http://localhost:3100 --label next-post-optimize   # → .wp2next/lighthouse/next-post-optimize-<date>.json
```

- **Capture diff** (upgrade.md Appendix A): `PASS` is required if every applied item was `[safe]`. Each
  `FAIL` line must map to an approved `[visual]` id; otherwise find the commit that caused it
  (`git bisect` over the optimize commits, or revert one by one) and revert it.
- Pixel / faithful modes: also score against WordPress without recapturing
  (replace `apps/web/parity/next` with `apps/web/parity/post-optimize`, then score: `$PY -c "import shutil;shutil.rmtree('apps/web/parity/next',ignore_errors=True)"`,
  `$PY "$SKILL/scripts/fsutil.py" copy-tree apps/web/parity/post-optimize apps/web/parity/next`, then `pnpm --filter ./apps/web exec tsx scripts/parity.ts`) and
  check no page got worse than the last signed-off report. Facelift: content parity (`apps/web/scripts/content-parity.py`) still passes.
- **Lighthouse:** compare the two runs with `upgrade.md` Appendix C (per page and form factor: the four
  category scores, LCP, CLS, TBT). Any drop in Accessibility or SEO blocks the merge. A Performance
  drop of more than 3 points on a page: find the cause before merging. Lab scores vary between runs;
  if a drop is small and no change explains it, re-run both once.
- Stop the server this command started.

## 8. Report, merge, record

1. Write `.wp2next/optimize/<YYYY-MM-DD>-summary.md`: areas run, method per area, applied ids with
   commits, departures approved, `[model]` changes, rejected/deferred ids, `[infra]` actions for the
   user, capture diff result, Lighthouse before/after table, and links to the `ia-`, `redirects-`,
   `redirect-audit-` and `structure-` reports of this run.
2. Show the summary. Ask: merge all, some (by commit), or none. Merge what was approved
   (`git merge --no-ff wp2next/optimize-<date>`). Ask before pushing. Clean up the worktree/branch
   after the user agrees.
3. Record:
   - `config.py set optimize.lastRun <YYYY-MM-DD> --project` and
     `config.py set lighthouse.lastRun <YYYY-MM-DD> --project`.
   - Approved departures: CLAUDE.md "Intentional departures from WP"
     (`- <what> — <why, report id> — approved by <name> — <YYYY-MM-DD>`) and `wp2next.json`
     `departures[]` (shape in `references/config.md`).
   - Applied `[safe]` items: one line under CLAUDE.md "Current state".
4. `[infra]` items: walk through them one at a time only if the user asks now; each needs its own
   yes (SKILL.md §5). Otherwise list them in the summary as to-dos.
5. If `status --dashboard` has been used, rebuild it so the new Lighthouse run shows.

## 9. Area `ia` (information architecture)

**Inputs** (use what exists; ask for the rest, never block on it):
- A crawl of the production build (`--crawl` below): click depth, inbound links, nav links, titles,
  H1s, rough word counts.
- `content/urls.txt` (every WP URL), `content/wordpress-site/export.json` (page tree, terms with
  post counts, menus), `content/rendered/*.html`.
- Search Console: if the user has the API connected in their own tooling, top pages and queries for
  the last 16 months; otherwise ask for CSV exports (Performance → Pages → Export, and Indexing →
  Pages → "Not found (404)" → Export). The UI export is capped (about 1,000 rows); that is enough here.
- Analytics landing pages (optional): GA4 "Landing page + query string" with Sessions, or the chosen
  tool's equivalent, exported as CSV.

**Report** (read-only):

```bash
D=$(date +%F)
node "$SKILL/scripts/redirect-audit.mjs" --base http://localhost:3100 --crawl \
  --urls content/urls.txt [--gsc <Pages.csv>] [--urls <ga4-landing.csv>] --label ia
# → .wp2next/optimize/redirect-audit-$D-ia.{json,md}: crawl section = depth, orphans, deep pages,
#   thin pages, duplicate titles, H1 problems, nav links, broken internal links, links via redirects
```

Then check, using the crawl JSON plus export.json:
- **Orphans and deep pages:** in `content/urls.txt` or with clicks, but not linked (orphans), or more
  than 3 clicks from home.
- **Thin or duplicate pages:** under ~150 words, near-identical titles or content: merge candidates.
- **WordPress leftovers:** date, author and attachment archives, tags used once or twice (tag sprawl),
  "Uncategorized", `?s=` search pages, paginated archives nobody visits.
- **Nav vs traffic:** top pages (clicks/sessions) that the main nav doesn't reach within 2 clicks; nav
  items with almost no traffic.
- **Slug hygiene:** upper case, underscores, dates in page slugs, stop words (a, an, the, and, of,
  to, in, for), `-2` suffixes, very long slugs. A slug with search traffic is changed only for a
  clear gain: every change costs a redirect and some ranking risk.

Write `.wp2next/optimize/ia-<YYYY-MM-DD>.md`: the current sitemap tree, the proposed tree, and one
row per change: id | change (merge/move/rename/drop/nav) | pages | rationale (evidence) | SEO risk
(low/medium/high, from clicks and backlinks) | redirects needed | tag. Every row is `[content]`.

**Apply (approved rows only, after sign-off or in facelift mode):** change the Sanity nav
(`siteSettings` or the nav document), page slugs/parents, internal links in Portable Text, the
sitemap, and the redirects (§10) in the same branch, so no link points through a redirect. Content
edits go to Sanity as drafts the client publishes. Verify with the §10 audit plus `--crawl`: no broken
internal links, no links via redirects, every old URL answers 200 or one permanent hop. Record each
row as a departure (CLAUDE.md + `wp2next.json` `departures[]`).

## 10. Area `redirects`

**Inputs:** `content/urls.txt`; the WP export (for `--wp-patterns`); old slugs from WordPress (below);
Search Console exports (top pages and the 404 report); existing WP redirects (a Redirection plugin or
Yoast Premium CSV export, if the site used one); the current `redirects()` list.

Old slugs (`_wp_old_slug`, read-only; not in export.json). The site must be running in Local;
`SITE` is the Local site folder, as in migrate phase 1 (`SITE="{LOCAL_SITES}/{LOCAL_SLUG}"`):

```bash
$PY - "$SITE" > content/wordpress-site/old-slugs.csv <<'PY'
import importlib.util, sys
from pathlib import Path
spec = importlib.util.spec_from_file_location("ew", "scripts/export-wp.py")
ew = importlib.util.module_from_spec(spec); spec.loader.exec_module(ew)
mysql, sock = ew.mysql_env(Path(sys.argv[1]))
rows = ew.query(mysql, sock, "SELECT JSON_ARRAYAGG(JSON_OBJECT('id', post_id, 'old', meta_value)) "
                             "FROM wp_postmeta WHERE meta_key = '_wp_old_slug'")
print("post_id,old_slug")
for r in rows or []:
    print(f"{r['id']},{r['old']}")
PY
```

**Report** (read-only; against a production build, or a protected preview with the bypass secret):

```bash
node "$SKILL/scripts/redirect-audit.mjs" --base http://localhost:3100 --crawl \
  --urls content/urls.txt --wp-patterns --old-slugs content/wordpress-site/old-slugs.csv \
  [--gsc <Pages.csv>] [--gsc <NotFound-Table.csv>] [--redirects <wp-redirects.csv>] --label redirects
# Preview with Deployment Protection:
$S run -- node "$SKILL/scripts/redirect-audit.mjs" --base https://<preview-host> ... --label preview
```

It writes `.wp2next/optimize/redirect-audit-<date>-redirects.{json,md}` and
`redirects-<date>-redirects-draft.csv`. Exit 2 means blocker or high findings. Severity: a URL with
search clicks (or other traffic weight) that 404s, loops or errors is a **blocker**; top-traffic and
backlinked URLs must never 404. Variants: trailing-slash variants should reach the page in one hop;
case variants may 404 or redirect, but must not answer 200 without a canonical tag.

Turn the draft CSV into `.wp2next/optimize/redirects-<YYYY-MM-DD>.csv` with the user
(`from,to,status,reason,risk`): fill in `to` for 404s (closest matching page, or `410` when there is
no good match; never the home page in bulk), collapse chains to the final URL, make temporary
redirects permanent. Show the summary: counts by severity, blockers first.

**Apply (on approval):**
- Default: `next.config.ts` `redirects()`, `permanent: true` (Next answers 308; Google treats 301 and
  308 the same). WordPress query URLs need a `has` condition:
  ```ts
  { source: "/", has: [{ type: "query", key: "p", value: "123" }], destination: "/blog/hello-world/", permanent: true },
  { source: "/", has: [{ type: "query", key: "page_id", value: "45" }], destination: "/about/", permanent: true },
  ```
  Next passes the request's query through to the destination (`/blog/hello-world/?p=123`); the
  page's canonical tag covers that, and the audit ignores carried-over parameters.
- `410`: Next's `redirects()` can't send 410. Leave those URLs as 404 (fine for Google), or answer 410
  from `proxy.ts` only if the user wants it.
- Optional, for editors: a Sanity `redirect` document (`from`, `to`, `permanent`, `note`) read in
  `redirects()` at build time (`await` a GROQ fetch with the public client), merged after the static
  list. Say clearly that edits take effect on the next deploy (the webhook does not rebuild redirects).
  For thousands of rules, use Vercel bulk redirects instead (an `[infra]` item; check Vercel's current
  limits).
- Update internal links, the Sanity nav and the sitemap in the same branch (§9).
- Verify: rerun the audit with `--redirects .wp2next/optimize/redirects-<date>.csv` plus the inputs
  above: every legacy URL answers 200 or exactly one permanent hop to the expected page, PASS (exit 0).
  Record URL changes as departures; restored WP URLs go in the summary as `[safe]`.

## 11. Area `structure` (structured content)

Follow `references/structure.md`: run the scanner (§3 there), confirm candidates by reading the top
pages, write `.wp2next/optimize/structure-<YYYY-MM-DD>.md` (§4 there), and ask per candidate. On
approval, run the migration recipe (§6 there) on this command's branch: schema, queries and
projection types, a dry-run-first idempotent migration that writes drafts, references replacing
inline copies, unchanged components and markup, JSON-LD, then the capture diff (PASS required in
pixel mode) before the client publishes. `[model]` items are listed in the summary; anything visible
becomes a departure.

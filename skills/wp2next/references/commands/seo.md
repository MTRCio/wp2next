# wp2next seo [parity|audit|aeo|fix] [url|all] [--prelaunch] [--live]

Search-engine and AI-search checks for a migrated site. `parity` proves the Next build tells search
engines everything WordPress told them (a launch gate). `audit` and `aeo` find problems and
opportunities on the Next site. `fix` applies the ones the user approves. Only `fix` edits anything.

Script: `scripts/seo-scan.mjs` (no dependencies). Reference (checklist, recipes, evidence levels):
`references/seo.md`. Human guide: `docs/guides/seo.md`. Reports: `.wp2next/seo/` (committed; later phases,
`status --dashboard` and `contribute` read them).

## 1. Modes and defaults

| Mode | What | Reads | Writes | Gate |
|---|---|---|---|---|
| `parity` | WordPress vs the Next production build, per URL: status, title, description, canonical, robots, Open Graph/Twitter, hreflang, JSON-LD types and key fields, H1, image alts; sitemap URL set; robots.txt; internal routes | WP (Local or live), Next prod build | `.wp2next/seo/parity-<date>[-label].{md,json}`; `seo.lastParity` | Read-only |
| `audit` | Single-site health: metadata gaps and duplicates, canonical/robots conflicts, sitemap vs pages, JSON-LD validity, redirects, internal links, Core Web Vitals, Search Console data if connected | Next site (preview, prod build or live) | `.wp2next/seo/extract-<date>-audit.{md,json}`, `.wp2next/seo/audit-<date>.md`; `seo.lastAudit` | Read-only |
| `aeo` | AI search readiness: entity/NAP consistency, Organization/LocalBusiness schema, answer-shaped content, authorship and freshness, Bing + IndexNow, llms.txt (optional), AI crawler policy | Same as audit + Sanity content | `.wp2next/seo/aeo-<date>.md` | Read-only (records the user's AI crawler choice) |
| `fix` | Approved safe fixes: metadata, JSON-LD, sitemap/robots, llms.txt, IndexNow route | The latest parity/audit/aeo report | Code on a branch; SEO fields as Sanity drafts | §6 |

Default mode when none is given: `parity` while `wp2next.json` `phases.12` is not `done` (before
launch), `audit` after. Target: `all` (every URL in `content/urls.txt`, else the WordPress sitemap) or
one URL/path (that page plus `/`, sitemap and robots checks still run).

## 2. Preconditions

1. `SKILL=<abs skill path>`; `$S` = `$PY "$SKILL/scripts/secrets.py"` (SKILL.md §1). Inside a wp2next repo for every mode
   except a quick `audit <url>` of any site (then only the scan runs).
2. Read config: `$PY "$SKILL/scripts/config.py" show --scope project` → `domain`, `mode`,
   `phases`, `seo` (`aiCrawlers`, `llmsTxt`, `indexNow`, `lastParity`, `lastAudit`), `routes`,
   `departures`, `parity.signedOff`.
3. Node 24, the toolchain baseline (`node --version`). `seo-scan.mjs --help` lists the flags.
4. **What to scan on the Next side** (production build only; `next dev` differs from production):

   | When | `--next-base` | Notes |
   |---|---|---|
   | Phase 8 checkpoint, phase 9 | `http://localhost:3000` from `pnpm --filter @{code}/web build`, then `pnpm --filter @{code}/web start` | Pre-launch build is noindex: add `--prelaunch` |
   | Per-page robots check before launch | A **local** build made with `NEXT_PUBLIC_SITE_INDEXABLE=true` (`$S run -- env NEXT_PUBLIC_SITE_INDEXABLE=true pnpm --filter @{code}/web build`, then `start`) | Never set it in a Vercel environment before cutover. Rebuild without it afterwards |
   | Phase 12 gate C | The production deployment `https://{VERCEL_PROJECT}.vercel.app` under `$S run --` | The scanner sends `VERCEL_AUTOMATION_BYPASS_SECRET` as `x-vercel-protection-bypass` to that host only and never prints it. `--prelaunch` until cutover step 2 |
   | After launch (`--live`) | `https://{DOMAIN}` | No bypass needed; no `--prelaunch` |

5. **WordPress side** (`--wp-base`): `https://{LOCAL_SLUG}.local --insecure` (Local's certificate is
   self-signed). If the scan warns that WordPress is noindex site-wide (Local's "Discourage search
   engines"), ask the user whether to compare against the live site instead (read-only GETs on their
   production site); after launch the live domain serves Next, so the Local copy is the only WP source.
6. A Vercel login page instead of the site stops the scan with instructions (store the bypass secret:
   `references/commands/compliance.md` "Protected Vercel deployments"). Never paste the secret.

## 3. parity (read-only; launch gate)

```bash
D=$(date +%F)
$S run -- node "$SKILL/scripts/seo-scan.mjs" --compare \
  --wp-base https://{LOCAL_SLUG}.local --insecure \
  --next-base <per §2.4> --prelaunch \
  [--urls content/urls.txt] [--allow .wp2next/seo/allow.txt] [--label prelaunch]
```

`--site-url` defaults to `https://{DOMAIN}` from `wp2next.json`; canonicals, `og:url`, sitemap `<loc>`s
and the robots `Sitemap:` line must use it even on a preview or localhost build (`metadataBase` =
`NEXT_PUBLIC_SITE_URL`). Exit 0 = no blockers, 2 = blockers, 1 = the scan failed (read stderr).

**Read the report before trusting it**: the page list is the site's (not a login page), `Pages: N`
matches `content/urls.txt`, and the WordPress column has real titles. Then, per row:

| Severity | Do |
|---|---|
| blocker | Fix it (most are data: Sanity `seo` fields, `redirects()`, `sitemap.ts`, the `<JsonLd>` graph, `robots.ts`), or ask the user whether it is an intended change. If yes, record a departure (CLAUDE.md → Departures and `wp2next.json` `departures`: what, why, approvedBy, date) and add a line to `.wp2next/seo/allow.txt` (`<path or *> <field>`), so the next run shows it as `approved` |
| warning | Fix, or explain in the summary why it stays (e.g. a verification meta replaced by DNS verification) |
| info | Read; nothing to do unless it surprises you (streamed metadata, typography-only title changes, self-serving review markup correctly dropped) |

Typical fixes are in `references/seo.md` §2 (checklist), §4 (metadata), §5 (JSON-LD), §8 (sitemap and
robots), §9 (internal routes). Fixes during migrate phases follow the migrate phase rules; after
launch, use `seo fix`.

Re-run until there is **no open blocker** (each fixed or approved). Then:
`$PY "$SKILL/scripts/config.py" set seo.lastParity $D --project`.

Where it runs in `migrate`: phase 8 checkpoint (first pass, local prod build, `--prelaunch`), phase 9
alongside visual parity, phase 12 gate C (production deployment, `--prelaunch`), and once more right
after DNS against `https://{DOMAIN}` without `--prelaunch` but with the Local WordPress as
`--wp-base`: robots must now be compared for real. Facelift mode runs the same gate: same content,
URLs and SEO, new design.

## 4. audit (read-only)

Run as a side process when the user wants (background subagent in Claude Code, a separate session or
terminal elsewhere, inline if neither exists); it writes reports only.

1. Scan the site:
   ```bash
   $S run -- node "$SKILL/scripts/seo-scan.mjs" --extract --base <site> --site-url https://{DOMAIN} --label audit
   ```
2. Redirects (if `scripts/redirect-audit.mjs` exists): `node "$SKILL/scripts/redirect-audit.mjs" --base
   <site> --urls content/urls.txt --wp-patterns [--gsc <Search Console CSV>]`. Reuse an
   `optimize redirects` report from the last 7 days instead of re-running.
3. Internal links and orphans: reuse the `optimize ia` crawl if one exists (`.wp2next/optimize/ia-*.md`);
   otherwise note it as not checked.
4. Core Web Vitals: latest `.wp2next/lighthouse/*.json` (field data when `lighthouse.mjs --psi` ran).
   Thresholds: LCP ≤ 2.5 s, INP < 200 ms, CLS < 0.1.
5. Search Console (only if the user connects it, or gives CSV exports: Performance → Pages, Page
   indexing → Not found): pages with clicks that are noindex, 404s, top queries per page. Respect the
   API quotas in `references/seo.md` §14. Never ask for a Google password; the user exports or
   authorizes.
6. Write `.wp2next/seo/audit-<date>.md`: summary, then findings grouped by the 17 checks in
   `references/seo.md` §12 with severity, evidence (URL, value), fix, and `manual` for what the scan
   can't do (Rich Results Test per template, Search Console AI-features setting, Bing verification).
7. `config.py set seo.lastAudit <date> --project`. Offer `seo fix` for the safe items.

## 5. aeo (read-only, plus one recorded choice)

1. Run the audit scan (§4 step 1) if there is none from today.
2. Check, and label each finding with its evidence level from `references/seo.md` §13 (Strong /
   Moderate / Weak / Debunked; Google-documented vs vendor claim vs speculative). Never call an
   optimization "required for AI" unless Google or the provider documents it.
   - Entity consistency: business name, address and phone identical in the footer (rendered text),
     the Organization/LocalBusiness JSON-LD and the user's Google Business Profile (ask the user for
     the GBP name/address/phone; don't scrape Google).
   - Organization/LocalBusiness schema per `references/seo.md` §6, with `sameAs` and `logo`; one
     LocalBusiness node per real location.
   - Answer-shaped content: clear question-style headings where natural, the answer in the first
     sentences, answers not hidden in collapsed accordions or tabs. FAQ sections only for real
     questions the business gets (`content faq`), never promising FAQ rich results (gone since May 2026).
   - Citable facts: dates, authorship (bylines, Person schema on posts), visible "updated" dates,
     sources for statistics. Never invent any of these.
   - Bing Webmaster Tools verified and sitemap submitted; IndexNow readiness (`seo.indexNow`).
   - llms.txt: report status honestly (Google doesn't use it; no major provider has said it does).
     Optional, off by default (`seo.llmsTxt`).
   - Search Console "Search generative AI features" inclusion: manual check; link the user to it.
3. **AI crawler policy.** If `seo.aiCrawlers` is `undecided`, present the three presets from
   `references/seo.md` §8 (AskUserQuestion, or a numbered list), each with its trade-off in one line:
   1. Allow all (Recommended for most small businesses that want to be found and cited)
   2. Allow search and retrieval, block training
   3. Block all AI crawlers (also removes the site from ChatGPT, Claude and Perplexity answers; does
      not remove it from Google AI Overviews)
   Record the answer: `config.py set seo.aiCrawlers <allow-all|search-only|block-all> --project`. A
   "not now" stays `undecided` (robots.ts then uses preset A; say so). Never choose for the user.
   Applying it is a `seo fix` item: set the one `AI_CRAWLERS` constant in
   `apps/web/src/lib/seo/index.ts` to the recorded value (`undecided` → `allow-all`); `robots.ts`
   already reads it (references/seo.md §8).
4. Write `.wp2next/seo/aeo-<date>.md`: findings with evidence level, the recorded policy, and a short
   "what we deliberately don't do" list (chunking content for AI, buying "AI SEO" mentions, fake
   reviews).

## 6. fix (edits; approved items only)

1. Inputs: the latest parity/audit/aeo report. List the proposed fixes in two groups and get a yes
   for the list (one yes covers the listed code changes; external actions still need their own yes):
   - **Safe** (no visible change, no URL change): metadata values that restore WordPress's (titles,
     descriptions, canonicals, robots directives such as `max-image-preview:large`, OG/Twitter),
     JSON-LD components and graph fixes, removing self-serving review markup (`references/seo.md` §7),
     `sitemap.ts` (images, missing pages, excluding noindex), `robots.ts` (the recorded AI crawler
     preset, internal routes, `Sitemap:` line), `X-Robots-Tag` headers for internal routes,
     `/sitemap_index.xml` → `/sitemap.xml` redirect, llms.txt (only if `seo.llmsTxt`), the IndexNow
     key and webhook route (only if `seo.indexNow`).
   - **Departures** (visible copy, headings, URLs, new pages, removing content): need approval as a
     departure. In pixel mode before `parity.signedOff` they wait. URL changes go through
     `optimize redirects`.
2. Work on a branch: `git switch -c wp2next/seo-fix-$(date +%F)` (clean tree first; never stash for the
   user).
3. Code changes follow the process rules (shared components, CSS Modules, no inline styles; `<JsonLd>`
   lives in `components/seo/`). Values come from Sanity or `wp2next.json`, never hard-coded.
4. **Content values** (SEO titles, descriptions, OG images, alt text) are written to Sanity **as
   drafts**, never published: use `references/content.md` §7 (draft-write recipe) via `$S run --`.
   The client reviews and publishes in Studio. `content meta` shares this path.
5. External actions, each with its own yes: creating the IndexNow Sanity webhook (`references/infra.md`),
   adding `INDEXNOW_KEY` to Vercel env, submitting sitemaps in Search Console / Bing.
6. Verify: `pnpm lint`, `pnpm typecheck`, `$S run -- pnpm build`, then re-run `seo parity` (before
   launch) or the audit scan (after) and show the before/after counts. In pixel mode also re-run the
   visual parity capture for touched templates (`references/commands/optimize.md` §7): fixes must not
   change a pixel.
7. Commit with a message listing the fixes; record departures; report which Sanity drafts await
   publishing in Studio.

## 7. Companion

If installed, the Sanity `seo-aeo-best-practices` skill can inform metadata, sitemap and JSON-LD
patterns. Apply wp2next's overrides (`references/companions.md`): no `next/image`, no `next/font`, no
Tailwind utilities or `prose`; FAQ markup only for visible Q&A; never recommend llms.txt as a ranking
lever. Where it conflicts with `references/seo.md`, `references/seo.md` wins.

## 8. Output to the user

One short summary: mode, target, counts (blockers / warnings / approved / info), the top five items
with their fixes, the report path, and the next step (fix list, departure questions, or "gate passed").
Never paste the JSON. Never claim rankings or AI citations will change; say what was checked.

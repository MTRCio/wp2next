# apps/web/

The wp2next project website, [wp2next.mtrc.io](https://wp2next.mtrc.io). It presents the project,
publishes the repo's `docs/` as pages, carries the legal pages, and hosts the completed-migration
counter.

It is a separate Next.js 16 app (`@wp2next/web`) in this repo's pnpm workspace, laid out the way
wp2next lays out the sites it builds (`apps/web` plus `packages/*`; the brand source lives in
`packages/brand`). It is not part of the skill: `npx skills add` only installs `skills/wp2next/`.
Design and copy: [`PRODUCT.md`](PRODUCT.md), [`DESIGN.md`](DESIGN.md).

The site's design was developed and reviewed with [Impeccable](https://impeccable.style), the
design skill by [Paul Bakaus](https://www.paulbakaus.com) (Apache-2.0,
[repo](https://github.com/pbakaus/impeccable)), through its critique, audit and polish passes.
`PRODUCT.md`, `DESIGN.md` and `.impeccable/` are the files it reads and writes. It is an independent
project, not affiliated with MTRC or wp2next. How wp2next itself uses it:
[README](../../README.md#optional-impeccable).

## Routes

| Route | What it is |
|---|---|
| `/` | Home: what wp2next does, costs, ownership, the live migration count |
| `/start/`, `/start/<step>/` | "Move my site", for site owners: `docs/start/**` |
| `/guides/`, `/guides/<page>/` | "Run migrations": `docs/guides/**` |
| `/reference/`, `/reference/<page>/` | Commands, config, environment variables, scripts: `docs/reference/**` |
| `/docs/` | The docs index: `docs/README.md` |
| `/glossary/`, `/faq/` | `docs/glossary.md`, `docs/faq.md` |
| `/privacy/`, `/terms/`, `/accessibility/` | Legal pages from `content/legal/` |
| `/brand/`, `/components/` | Internal: the brand guide and the component library. Never linked, never indexed, off in production unless switched on (see the env table) |
| `POST /api/report/` | Counter intake (below) |
| `GET /api/count/` | Counter totals (below) |
| `GET /api/region/` | `{ consentRequired }` for the analytics banner; answers yes/no only, never the country |
| `/sitemap.xml`, `/robots.txt` | Generated from the published routes; internal routes are left out |

## Docs, rendered from `docs/**/*.md`

`src/lib/docs.ts` reads the repo's `docs/**/*.md` at build time and renders them through the
pipeline in `src/lib/markdown/` (remark, GFM, slugs and heading anchors, glossary terms, tool and
operating-system blocks). Every docs route is static. `src/lib/markdown/routes.ts` maps files to
routes (`docs/start/X.md` → `/start/X/`, a folder's `README.md` → the folder's route) and rewrites
relative links between docs; links that leave `docs/` point at the file on GitHub. Files outside
`start/`, `guides/`, `reference/`, `README.md`, `glossary.md` and `faq.md` are not published.

Edit the Markdown in `docs/`, not this app. The build reports broken links and missing step markers;
`WP2NEXT_DOCS_STRICT=1` turns those warnings into a build failure. Writing rules:
[`docs/CONVENTIONS.md`](../../docs/CONVENTIONS.md).

## Legal pages, from `content/legal/`

`content/legal/{privacy,terms,accessibility}.md` hold the approved text. `src/lib/legal.ts` renders
them at build time; the footer order and routes come from `LEGAL` in `src/lib/site.ts`. Change the
wording only with sign-off, in the Markdown files.

## Completed-migration counter

| Route | Purpose |
|---|---|
| `POST /api/report/` | Receives an anonymous report from `skills/wp2next/scripts/report.py send` when a user has set `report.endpoint`. Strict schema (`src/lib/report.ts`), 2 KB limit, dedupe by `reportId`, daily rate limit per salted IP hash (raw IPs are never stored). Returns `202 {status: "counted" \| "duplicate"}`. Showcase entries go to a pending list for manual review. |
| `GET /api/count/` | Reports received here plus GitHub issues labeled `migration-completed`, with a breakdown by mode, source type, size, agent and month. The GitHub figure is cached for an hour. |

The payload contract lives in `src/lib/report.ts`. Keep it in step with `report.py`. Storage is
behind the `ReportStore` interface in `src/lib/store.ts`. Maintainers' side (what counts, verifying
reports, the showcase): [`docs/guides/maintainers.md`](../../docs/guides/maintainers.md).

## Analytics and consent, in `analytics/`

GA4 through Google Tag Manager, on the production deployment only (`VERCEL_ENV=production` at build
time). This site uses its **own consent banner, not a third-party CMP**: visitors in the EU/EEA, the
UK and Switzerland (or an unknown country) are asked first and nothing from Google loads until they
accept; everyone else has analytics on by default and can turn it off under **Cookie settings** in
the footer. Global Privacy Control counts as an opt-out. The choice is kept in `localStorage`
(`wp2next.analytics`), not a cookie.

Code: `src/lib/analytics.ts`, `src/lib/consent.ts`, `src/components/analytics/`. Behavior, events,
the GTM import file (`analytics/gtm-container.json`, built by `analytics/build-container.py`), the
GA4 settings checklist, testing, and every place this differs from the skill's
`references/analytics.md`: [`analytics/README.md`](analytics/README.md).

## Environment variables

| Variable | Default | Effect |
|---|---|---|
| `NEXT_PUBLIC_SITE_INDEXABLE` | unset (noindex) | `true` lets search engines index the site: drops the site-wide `X-Robots-Tag: noindex` header, the robots meta tag and the `Disallow: /` in `robots.txt`. `/brand/` and `/components/` stay noindex regardless. Read at build time |
| `NEXT_PUBLIC_DISABLE_ANALYTICS` | unset | Any value turns analytics off everywhere (CI sets it) |
| `NEXT_PUBLIC_ANALYTICS_FORCE` | unset | `1` turns analytics on outside Vercel production, for testing a local `next build && next start` |
| `WP2NEXT_BRAND_ROUTE` | auto | `on` or `off` for `/brand/` and its exported files. Auto = on in `next dev` and Vercel previews, off in production. Server-only; read at build time, so a change needs a redeploy |
| `WP2NEXT_COMPONENTS_ROUTE` | auto | The same switch for `/components/` |
| `REPORT_SALT` | a dev-only value | Secret, random. Salts the IP hash used for the counter's rate limit. Set it in every deployed environment |
| `REPORT_STORE` | `memory` | Which `ReportStore` to use. Only `memory` exists today; any other value fails until it is implemented |

Also read, optional: `NEXT_PUBLIC_SITE_URL` (canonical origin, default `https://wp2next.mtrc.io`),
`REPORT_DAILY_LIMIT` (reports per IP hash per day, default 20), `GITHUB_TOKEN` (read-only, raises the
GitHub search rate limit), `COUNT_GITHUB_REPO` and `COUNT_GITHUB_QUERY` (what the counter searches
on GitHub), and `WP2NEXT_DOCS_STRICT` (above).

## Before launch

- **Durable counter store.** `src/lib/store.ts` keeps counts in memory, so they vanish on every
  deploy or cold start. Implement `ReportStore` for a durable store (a Redis/KV service from the
  Vercel Marketplace, or Postgres) and select it with `REPORT_STORE`. Its credentials come from env.
- **Then point the skill at it:** set the default `report.endpoint` to
  `https://wp2next.mtrc.io/api/report/`.
- **Set `REPORT_SALT`** in production.
- **Open the site to search:** set `NEXT_PUBLIC_SITE_INDEXABLE=true` on the production environment
  and redeploy.
- **Vercel project:** Root Directory `apps/web`, framework preset Next.js, no `vercel.json` (the
  same as the skill's own recipe).

## Toolchain

- **Node 24.** The repo root has `.nvmrc` (`24`) and `engines.node` is `>=24 <25`. Use fnm
  (`fnm env --use-on-cd`) or nvm (`nvm use`). Vercel picks Node 24.x from `engines.node`.
- **pnpm 11**, pinned in the root `package.json` (`"packageManager": "pnpm@11.10.0"`). Install it
  with `npm install -g pnpm@11.10.0` (not Corepack). Vercel reads `packageManager`; don't override
  its install command.
- `pnpm-lock.yaml` is the only lockfile. CI and Vercel run `pnpm install --frozen-lockfile`.
- Shared versions live in the `catalog:` in `pnpm-workspace.yaml`; this package references them as
  `"catalog:"`.
- pnpm 11 runs install scripts only for packages listed under `allowBuilds` in
  `pnpm-workspace.yaml`, each with a reason. This app currently needs none.

## Run

```bash
pnpm install                          # from the repo root
pnpm dev                              # runs @wp2next/web on localhost:3000
pnpm --filter ./apps/web lint         # ESLint, style rules, DESIGN.md and en-US checks
pnpm --filter ./apps/web typecheck
pnpm --filter ./apps/web build
```

Try the counter locally:

```bash
curl -s -X POST localhost:3000/api/report/ -H 'content-type: application/json' \
  -d '{"schema":1,"reportId":"3f1c2a7e-9b4d-4c1a-8e2f-0a1b2c3d4e5f","wp2nextVersion":"2.0.0","mode":"pixel","sourceType":"gutenberg","pageCountBucket":"11-50","agent":"claude-code","month":"2026-12"}'
curl -s localhost:3000/api/count/
```

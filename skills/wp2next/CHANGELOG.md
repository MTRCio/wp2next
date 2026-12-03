# Changelog

All notable changes to the wp2next skill are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This file is the authority on versions. `SKILL.md` `metadata.version` and
`.claude-plugin/plugin.json` `version` must match the newest release below (see `RELEASING.md`).

Every release has a **Migration notes** section. It lists config-key changes, reference scripts
that projects copy and that changed, and what to run on existing projects (`wp2next upgrade`). If
nothing changes, it says "None."

How versions map to projects: each project records the wp2next version that built it in
`wp2next.json` `wp2next.version`. `wp2next upgrade` reads the Migration notes of every release
between that version and the installed one.

## [Unreleased]

## [2.1.0] - 2026-12-03

### Changed

- **`contribute` fills in the new pull request checklist.** It names the AI tool it ran in and
  ticks "I have read every line of the diff" only after the user confirms they read it, as
  CONTRIBUTING.md now asks of AI-assisted contributions.
- **`references/companions.md` lists Impeccable.** A new entry names its creator (Paul Bakaus),
  license and source, says where wp2next uses it (`critique`, `audit`, `polish`, `facelift`,
  `migrate` phase 10, `doctor`, `init`), points to `references/impeccable.md` for detail, and tells
  the agent to name Impeccable as the source when a report or summary carries its findings.
- **`init` offers to install Impeccable.** When `quality.useImpeccable` is on (the recommended
  answer), `init` now checks for Impeccable and, if it's missing or older than 4.4, offers the
  install or update for your AI tool. Before, nothing installed it, so `critique`, `audit`,
  `polish`, `facelift` and phase 10 found it missing at first use. Saying no can set
  `quality.useImpeccable` to `false`, so those commands use their built-in checklists without asking.

### Migration notes

None. To get the offer on an existing install, re-run `wp2next init`, or run `wp2next doctor`,
which already reports a missing Impeccable with its install command.

## [2.0.0] - 2026-12-01

First public release. 1.x was a single-file Claude Code skill: a fixed list of
inputs, one pipeline (Next.js 15, Google Tag Manager, 1Password or `.env` files) and the 12
phases. 2.0.0 keeps the 12 phases and the parity tooling and rebuilds everything around them so
anyone with a WordPress site can use it, with any of the main AI coding tools.

### Added

- **Sub-commands.** One skill that dispatches on its first word, 22 in all: `init`, `doctor`,
  `migrate`, `status` (with `--dashboard`), `tracking`, `seo`, `content`, `critique`, `audit`,
  `polish`, `facelift`, `optimize`, `compliance`, `handoff`, `upgrade`, `update`, `changelog`,
  `uninstall`, `report`, `feedback`, `contribute`, `help`. Instructions for each live in
  `references/commands/<cmd>.md`.
  - Works as `/wp2next <cmd>` (Claude Code skills-folder installs, Cursor), `$wp2next <cmd>`
    (Codex) or plain language ("wp2next doctor"). The Claude Code plugin namespaces everything:
    one `/wp2next:<cmd>` wrapper per sub-command (`commands/<cmd>.md`), and the router itself as
    `/wp2next:wp2next <cmd>`.
  - Anything that names a site with no sub-command runs `migrate`.
- **Agent-agnostic install.** Claude Code plugin (`wp2next@mtrc` marketplace), the skills CLI
  (`npx skills add`), a git clone with symlinks (junctions on Windows), or a hand copy. Codex,
  Cursor and other agents that read `~/.agents/skills` are covered.
- **The Claude desktop app is the primary tool.** The docs assume most people run wp2next in the
  Claude app's **Code** tab on macOS or Windows, and list it first wherever a tool is chosen; Claude
  Code in a terminal, Codex (ChatGPT desktop app or CLI) and Cursor are the alternatives. The app
  is covered end to end: install (Mac, Windows x64 and ARM64, Linux beta), plan, picking a project
  folder, permission modes, installing the plugin (**Customize → Plugins**, with the Terminal pane
  and the `claude plugin` CLI as the documented fallback), slash commands and the Terminal pane.
  Docs tools blocks are now **Claude desktop**, **Claude Code (terminal)**, **Codex**, **Cursor**;
  the website's tool picker offers "Claude desktop" first and recommends it (tool id
  `claude-desktop`; a stored `claude-code` choice still means the terminal). Parts of the
  desktop plugin route aren't confirmed in Anthropic's docs and are marked UNVERIFIED.
- **Native Windows support.** wp2next runs on Windows 10 and 11 without WSL; Windows 11 is
  recommended because Playwright doesn't support Windows 10 natively.
  - The bash-only pieces of the skill are ported to Python and Node, so one set of commands works
    in PowerShell 7, Git Bash, macOS and Linux. Python is called as `$PY`: the first of `python3`,
    `python` or `py -3` that actually starts (checked with `-c 1`, which skips the Microsoft Store
    `python3` alias).
  - `scripts/secrets.py`: full port of `secrets.sh` with the same verbs, backends, env and config
    keys and store format. Values never go in argv (except for the ksm and bws CLIs, which only
    take them that way; it warns). On Windows, `run` waits for the child and returns its exit
    code, finds programs through `PATHEXT`, runs `.sh` through Git Bash and `.py` through the
    current Python, and refuses arguments that `cmd.exe` would misread when the target is a
    `.cmd`/`.bat`. The keychain backend stops with a clear error off macOS. Fix: values containing
    a carriage return are written in double quotes (`@next/env` turned the raw character into a
    line feed).
  - `scripts/fsutil.py`: `copy-tree` (replaces `rsync`), `replace` (replaces `sed -i`),
    `image-size` (PNG, JPEG, GIF, WebP, AVIF/HEIC, BMP, SVG; replaces `sips`), `random-hex`
    (replaces `openssl rand -hex`), `open` (also from WSL) and `which` (warns about the Store
    `python` alias).
  - `scripts/selftest.py`: checks the scripts work on this computer; `doctor` runs it
    (`--quiet`, with optional `--keychain` and `--next-env DIR`).
  - `SKILL.md` gains a Windows section (detecting the OS, `$PY`, scripts over shell pipelines,
    Local over TCP, no `&&` in Windows PowerShell 5.1, no Claude Code sandbox on native Windows).
    `migrate` uses `export-wp.py --sql` for its database queries, `fsutil.py` for copies,
    replacements and generated secrets, and `redirect-audit.mjs` for the cutover redirect check.
  - `doctor` adds Windows rows: PowerShell version, execution policy, winget, the Python launcher,
    Git for Windows, Local's Windows install, long paths, line endings, Chrome, Node 24 (pinned by
    number: Node 26 is now the active LTS) and Playwright on Windows 10.
  - Line endings: a `.gitattributes` (`* text=auto eol=lf`; `.ps1`/`.cmd`/`.bat` CRLF; binary
    types) in this repo and in the phase 3 scaffold.
  - WSL2 is documented as an advanced path for agencies (mirrored networking to reach Local's
    MySQL, repo inside `~`, hosts entry).
- **New guides.** `docs/guides/windows.md` (native setup in ten steps, the WSL2 path, what works
  where, Windows troubleshooting); `docs/guides/dns-cutover.md` (the full cutover runbook: finding
  the DNS host, copying every record, email continuity for Google Workspace, Microsoft 365, SPF,
  DKIM, DMARC and the Resend sending subdomain, two-record switch vs nameservers, apex and `www`,
  SSL and CAA, Cloudflare, timeline, check commands for macOS and Windows, rollback, when to cancel
  the old hosting); `docs/guides/google-tracking-setup.md` (GA4, Tag Manager and importing
  `docs/analytics/gtm-container.json`, Consent Mode with a banner template, Search Console Domain
  property, product links, Bing, checks, with dated click paths). The owner pages
  `docs/start/7-go-live.md` and `docs/start/optional/analytics-and-tags.md` are rewritten around
  them, and the FAQ answers Windows, email during the DNS switch, DNS timing and undoing the
  switch.
- **Docs: OS blocks.** `<!-- os -->` blocks (**macOS**, **Windows**, optional **Linux**) sit
  beside tools blocks and can nest inside them (`docs/CONVENTIONS.md`). The website has an OS
  picker that suggests the reader's system from the browser, can be changed, and is remembered
  like the tool choice.
- **Config.** User defaults in `${XDG_CONFIG_HOME:-~/.config}/wp2next/config.json` and per-site
  settings in `<repo>/wp2next.json` (committed). Precedence is project, then user, then built-in
  default. Neither file ever holds a secret. `scripts/config.py`
  (`path | show | get | set | unset | validate | init-project`) reads and writes them and
  validates enums, ID formats and phase keys. It refuses values that look like secrets. Schema:
  `references/config.md`.
- **Interview.** `references/interview.md` is the single source of questions. `init` asks for
  your global defaults once: role, account owners, plans, naming patterns, secret store,
  tracking, quality and agent. `migrate` asks the per-site questions in batches, detects what it
  can first (Local site, plugins, trackers, CMP, breakpoint) and echoes a table back before it
  does anything. A chat fallback covers agents with no question tool.
- **Secrets, manager-agnostic.** `scripts/secrets.py` (`put`, `has`, `run -- <cmd>`, `list`,
  `env-file`, `push-vercel`, `info`; there is no `get`; `scripts/secrets.sh` is a small wrapper
  that runs it, for older instructions) supports 1Password, Keeper, Bitwarden, Doppler, Infisical,
  macOS Keychain, Vercel env and gitignored dotenv files. Values never reach chat, argv, logs or
  config. Guide: `references/secrets.md`, `docs/guides/secrets.md`.
- **Tracking, proposed rather than assumed.** The interview proposes the Google stack (GA4 +
  GTM + Search Console) and you confirm it or pick another. Other analytics options are HubSpot,
  Plausible, Fathom, Matomo, PostHog, Vercel Analytics or none. You can skip the tag manager and
  integrate scripts directly. Bing Webmaster Tools is optional. `tracking` rebuilds
  `docs/analytics/README.md` and, with GTM, the import file `docs/analytics/gtm-container.json`
  (`references/gtm-container.py`, rewritten). Provider details: `references/analytics-providers.md`.
- **Consent management.** The interview asks whether the site needs a consent banner. You can
  keep the existing one (detected from WordPress plugins and scripts) or pick Termly, CookieYes,
  Cookiebot, another CMP, or none. Complianz is WordPress-only and is flagged for replacement.
  Config: `tracking.cmp`, `tracking.consent`.
- **Forms and CRM delivery.** Forms are multi-destination: `forms.destinations` is an ordered
  list of `resend`, `hubspot`, `monday` and `webhook` (default `["resend"]`; typical
  `["resend","hubspot"]` or `["resend","monday"]`). `/api/contact` validates, checks the honeypot
  and delivers to each one (adapters in `apps/web/src/lib/forms/`, from
  `references/forms/`).
  - **Resend** is the recommended default and the safety net: sending-only key restricted to a
    verified sending subdomain, `reply_to` set to the visitor, one idempotency key per submission.
  - **HubSpot** uses a service key (`HUBSPOT_SK`; HubSpot stopped creating legacy private apps on
    2026-10-26). The portal ID is read from the account, never typed in. Per form, `form` mode
    (marketing contact via the Forms API, with the `hubspotutk` cookie when consented and the legal
    consent text) or `crm` mode (non-marketing contact via the CRM API). A daily-limit 429 is not
    retried.
  - **monday.com** uses `MONDAY_API_TOKEN` from a user the client owns, `API-Version: 2026-10`,
    and per-form board, group and column IDs in `forms.monday.boards`. Items never land in a
    board's top group; every field also goes into an update on the item.
  - Rule: with email in the list, a skipped or failed CRM write is logged and reported but the
    lead is kept; when a CRM is the only destination and it fails, the route returns 502 so the
    visitor retries. Form GUIDs and board, group and column IDs are IDs, not secrets, and live in
    `wp2next.json`; keys go through `scripts/secrets.py` and Vercel env.
  - Interview: destinations multiSelect (Resend recommended) with follow-ups per CRM. `doctor`
    checks that each needed key is stored (names only). `handoff` covers Resend domain and key,
    HubSpot key and monday token rotation and ownership. `compliance` checks marketing-consent
    wording for HubSpot form mode. Guide: `docs/guides/forms-and-crm.md`.
- **SEO and AI search** (`seo [parity|audit|aeo|fix] [url|all]`).
  - `parity` (read-only launch gate, also run at the phase 8 checkpoint): per URL, WordPress
    (rendered HTML plus Yoast or Rank Math data) vs the Next production build: title, meta
    description, canonical, robots, Open Graph and Twitter tags, hreflang, JSON-LD types and key
    fields, H1, image alt coverage and status code, plus sitemap URL set and robots.txt. A missing
    or regressed item blocks launch unless approved as a departure. Reports in `.wp2next/seo/`.
  - `audit`: metadata length and duplicates, canonical and robots conflicts, internal links and
    orphans, Core Web Vitals from the Lighthouse runs, local JSON-LD checks, Search Console data
    when connected, redirect findings.
  - `aeo`: entity consistency (name, address, phone), Organization or LocalBusiness schema with
    `sameAs`, answer-shaped content, authorship and freshness, Bing and IndexNow readiness,
    optional `llms.txt` (off by default), and a robots.txt AI-crawler policy the user picks
    (`seo.aiCrawlers`); wp2next never decides it. Evidence levels are labeled. FAQ markup only
    for real, visible questions and answers (FAQ rich results were retired in May 2026).
  - `fix`: applies approved safe fixes through Sanity fields and code; visible copy or URL
    changes go through departures.
  - Script: `scripts/seo-scan.mjs` (no dependencies; reads the whole page because Next 16 can
    stream metadata into the body, plus one fetch with a social-crawler user agent). Config:
    `seo` (`aiCrawlers`, `llmsTxt`, `indexNow`, `lastParity`, `lastAudit`).
- **Content** (`content [audit|voice|refresh|alt|meta|faq] [page|all]`). Audit (stale dates,
  prices and staff, thin or duplicate pages, broken links and images, missing alt text,
  readability, legal page age, AI-writing tells), a voice guide in `docs/content/voice.md`,
  rewrites that keep every fact and never invent claims, testimonials, numbers, credentials or
  prices, and alt text, meta and FAQ drafts. Every edit is a Sanity draft (or one Content
  Release); nothing is published by the agent. In pixel mode copy changes wait for parity
  sign-off. Optional companion: Humanizer (MIT), which edits for human readers. Files:
  `references/commands/content.md`, `references/content.md`, `docs/guides/content.md`. Config:
  `content` (`voiceGuide`, `lastAudit`).
- **`optimize ia`, `optimize redirects`, `optimize structure`** (also part of `optimize all`;
  gated on parity sign-off, or available in faithful and facelift mode; every change is a
  proposed departure).
  - `ia`: crawl of the Next build (link graph, depth, orphans), WordPress leftovers (date,
    author and attachment archives, tag sprawl, "Uncategorized"), thin or duplicate pages, menus
    vs traffic, slug hygiene → `.wp2next/optimize/ia-<date>.md` with a before/after tree.
  - `redirects`: chains and loops, missing old slugs (`_wp_old_slug`), legacy WordPress
    patterns (`?p=`, `?page_id=`, `/feed/`, uploads, `/index.php/`), Search Console 404s,
    trailing-slash and case consistency → `.wp2next/optimize/redirects-<date>.csv`. Implemented
    in `next.config` `redirects()` or an optional Sanity `redirect` type. Script:
    `scripts/redirect-audit.mjs`.
  - `structure`: finds content that should be documents (team, locations, services,
    testimonials, FAQs, events, jobs, and more), proposes Sanity types, an idempotent migration
    that writes drafts, and references in place of copies; pixel mode keeps rendering identical.
- **Brand package and internal routes.**
  - `packages/brand` (`@{code}/brand`): one JSON file per brand (identity, edition, colors,
    type, marks, sign-off), logo SVGs and `design-md.mjs`, which writes the root `DESIGN.md`
    (generated, don't edit) and checks for drift against `tokens.css`. Seeded in phase 5 from
    WordPress (logos, site icon, colors, fonts), status "Proposed" until signed off; font
    licenses "unconfirmed" until confirmed. `apps/web/DESIGN.md` is the hand-written site design
    system and the only one impeccable writes. `docs/brand-signoff.md` gates release.
  - `/brand/` (brand guide: logos, typography, color, applications with an email-signature
    builder, downloads of generated exports only) and `/components/` (the component library).
    Never linked, `X-Robots-Tag: noindex, nofollow`, never in the sitemap. robots.txt disallows
    `/components/` but intentionally **not** `/brand/`: Google only sees a noindex on a page it may
    fetch, so a shared guide link could otherwise be indexed as a bare URL. This supersedes the
    design spec's "always disallow both"; don't "fix" it back (seo-scan.mjs and compliance-scan.mjs
    warn when `/brand/` is disallowed).
  - Env switches, server-side: `WP2NEXT_BRAND_ROUTE` and `WP2NEXT_COMPONENTS_ROUTE` = `on` |
    `off`. Default on in development and Vercel previews, off in production. Read by
    `routeEnabled()` in `apps/web/src/lib/site.ts`; a disabled route 404s. Recorded in
    `wp2next.json` `routes` (`auto`, `on`, `off`). Guide: `references/brand.md`.
- **Compliance scan** (`compliance`, read-only, not legal advice). Checks privacy, terms and
  cookie pages against the trackers that actually fire, the consent banner, US state privacy
  (Do Not Sell/Share, GPC), GDPR/UK where relevant, WCAG 2.2 AA (axe-core + manual checklist),
  form consent (CAN-SPAM, TCPA), industry triggers and security headers. It runs on the
  WordPress baseline and as the pre-launch gate. Reports go to `.compliance/reports/`
  (`scripts/compliance-scan.mjs`, `references/compliance-checklist.md`).
- **Handoff** (`handoff`). A runbook for moving GitHub, Vercel, Sanity, analytics and Google
  accounts, domain and DNS, CMP, forms provider and secrets (share, then rotate) to the client,
  and for removing the maker's access. It writes `HANDOFF.md` and asks before every external
  action.
- **Design side processes.** `critique`, `audit` and `polish` run the impeccable skill without
  blocking the main build. `facelift` gives a new visual layer while keeping content, URLs, SEO,
  forms and tracking. `optimize` runs companion review skills; before parity is signed off it
  only applies fixes that change nothing visible.
- **Companion skills.** `references/companions.md` says which skills (Sanity agent-toolkit,
  Vercel and React guidance, Playwright, and others) wp2next loads, when, and with which
  overrides. `init` offers to install them and `doctor` checks for them.
- **Lighthouse and status dashboard.** `scripts/lighthouse.mjs` takes mobile and desktop
  baselines of WordPress and the Next build. `status --dashboard` builds one self-contained HTML
  status page (`scripts/status-dashboard.py`).
- **Playbooks.** `references/playbooks/` holds per-builder guides (Gutenberg, PHP template
  themes, block themes via REST) and an index of detection signals. Elementor, Divi, WPBakery,
  Beaver Builder, Bricks, Oxygen and Avada have starter stubs marked "needs contribution".
  `contribute` turns your migration notes into a playbook pull request after a scrub check
  (`scripts/scrub-check.py`). `feedback` drafts a GitHub issue with no site details.
- **Migration counter (`report`).** Opt-in count of a completed migration for the project's
  public counter. Offered once when the phase-12 checkpoint passes ("Count anonymously",
  "Count and list in the showcase" with the client's permission, or "No"), and runnable any
  time as `wp2next report`. `scripts/report.py check` confirms completion (phases 1–12 done,
  production domain answers 200 and is not a Vercel preview, parity signed off or facelift
  mode, no `seo parity` blockers); `draft` builds an anonymous payload (version, mode, builder
  type, page-count range, agent, month, random report ID) that must pass
  `scripts/scrub-check.py`. Sent only after a yes, once per report ID (`--resend` to override):
  as a GitHub issue on MTRCio/wp2next with the `migration-completed` label (issue form
  `.github/ISSUE_TEMPLATE/migration-completed.yml`), or to an HTTPS `report.endpoint` when set.
  Never automatic, never in CI. Maintainer guide: `docs/guides/maintainers.md`.
- **Versioning and self-update.** This changelog, `scripts/version.py` (installed version,
  install method, latest version, changelog, projects to upgrade, release check), and the
  `update`, `changelog` and `uninstall` sub-commands. `RELEASING.md` at the repo root.
- **Human docs** in the repo's `docs/`, in two tracks with the same facts at different depths:
  `docs/start/` ("Move my site": seven plain-language steps for site owners, optional extras, and
  what to do if it stops) and `docs/guides/` (for people who run migrations: quick start,
  concepts, AI environments, accounts and plans including Resend, HubSpot and monday.com, MCP and
  CLI tools, companion skills, secrets, forms and CRM, tracking and search, content, compliance,
  handoff, facelift, getting WordPress into Local, updating, troubleshooting). Plus
  `docs/reference/` (one page per command, config keys, environment variables, scripts),
  `docs/glossary.md`, `docs/faq.md` and authoring conventions in `docs/CONVENTIONS.md`. The old
  `docs/getting-started.md` is split between `docs/start/` and `docs/guides/quick-start.md`, and
  the topic guides moved from `docs/<guide>.md` to `docs/guides/<guide>.md`. `doctor` and `help`
  link to the new paths.

### Changed

- **US English throughout.** The skill's references, scripts, docs and messages use en-US
  spelling (color, behavior, license, gray, canceled, ...). The brand schema's sign-off kind is
  `color-change`; the older spelling `colour-change` is still accepted.
- **Next.js 16** replaces Next.js 15 as the target: `next@^16.4.6`, React 19.3,
  `typescript@^6`, next-sanity 13. Projects run on Node 24 (see Toolchain below).
  - Lint runs through the ESLint CLI with flat config (`next lint` is gone and `next build` no
    longer lints, so checkpoints run `pnpm lint`).
  - Turbopack is the default; `cacheComponents` stays off so `export const revalidate` keeps
    working.
  - `images.qualities: [75]`. `priority` is now `preload`. `middleware` is now `proxy.ts`.
  - Parity notes: Lightning CSS rounds to 5 decimals, CSS Module order follows import order,
    production class names are shorter, and parity always compares the production build.
- **Toolchain: Node 24 LTS and pnpm 11.10.0** (was Node 22 and pnpm 9), for new projects and for
  this repo.
  - Root `package.json`: `"packageManager": "pnpm@11.10.0"` and
    `"engines": {"node": ">=24 <25"}`, and the same `engines` in `apps/web/package.json` (the
    deployed app: Vercel builds on Node 24 from it). `.nvmrc` holds `24`; CI uses
    `actions/setup-node` with `node-version-file: .nvmrc`. No other Node pins.
  - `pnpm-workspace.yaml` (`apps/*`, `packages/*`) with a `catalog:` for shared versions (react,
    next, typescript, `@types/node` ^24, sanity ^6, `@sanity/client` ^8, next-sanity ^13,
    styled-components ^6.1.15, eslint ^9, eslint-config-next, tsx, dotenv) and `allowBuilds`: pnpm
    11 runs install scripts only for packages listed there, each with a reason. Internal packages
    use `workspace:*` (`apps/web` links `@{code}/sanity` and `@{code}/brand`); every import is
    declared where it is used; no hoisting settings.
  - `migrate` phase 3 has complete templates for the from-scratch path (root `package.json`,
    `apps/studio`, `packages/sanity`, `packages/brand`, `apps/web/postcss.config.mjs`), tested
    end to end: install, frozen install, lint, typecheck, web and Studio builds. The `.gitignore`
    list adds `dist/`, `.sanity/`, `*.tsbuildinfo`, `.DS_Store` and `*.pem` (create-next-app's own
    `apps/web/.gitignore` is deleted). The reference-repo rename is its own guarded block.
  - `references/scaffold.md` holds the phase 3 files that had no template: `.vercelignore`,
    `.claude/launch.json`, the root layout (replacing create-next-app's), `globals`/`base`/`tokens`
    CSS, `lib/site.ts`, `lib/revalidate.ts`, `/api/revalidate`, an empty-scaffold `sitemap.ts`,
    `Library.module.css`, the `ui/` primitives, `SkipLink` and `apps/web/DESIGN.md`. The brand
    guide routes and the tracking files move to phase 5 (they need the brand file and the tracking
    choices); `lib/seo/index.ts` is created in phase 3. The scaffold's `package.json` scripts are
    written with one `pkg set --json` call.
  - `design-md.mjs --check` (the brand lint) passes with a warning while `packages/brand/brands/`
    is empty, so `pnpm lint` passes on the empty scaffold.
  - Only `pnpm-lock.yaml` is committed; CI and Vercel run `pnpm install --frozen-lockfile`, and
    Vercel's install command is never overridden.
  - Inside a repo: `pnpm --filter <pkg> <script>` instead of `cd`, and `pnpm dlx` instead of `npx`.
    The Sanity CLI runs as the Studio's own copy (`pnpm --filter @{code}/studio exec sanity …`).
  - Setup docs install Node 24 with fnm or nvm (reading `.nvmrc`), or on Windows with
    `winget install --id OpenJS.NodeJS.24 -e`, always by number: since 2026-10-28 an installer's
    "LTS" choice gives Node 26. pnpm with `npm install -g pnpm@11.10.0`, not Corepack and not
    Homebrew's keg-only `node@24`.
    Troubleshooting covers `ERR_PNPM_IGNORED_BUILDS` (→ `allowBuilds`) and pnpm 11 ignoring
    `${VAR}` auth lines in a project `.npmrc`.
- **Modes.** Pixel parity, faithful and facelift are all first-class, and the mode is recorded
  in `wp2next.json` `mode`.
- **Forms.** 1.x had one adapter (`webhook` or `resend`) in `forms.provider`. 2.0.0 delivers to
  every destination in `forms.destinations`, and Resend is the recommended default (see Added).
  `forms.provider` remains only as a deprecated alias.
- **Component library route.** `/dev/` is now `/components/` (route folder
  `apps/web/src/app/components/`; shared components stay in `apps/web/src/components/`). The old
  `ENABLE_DEV_ROUTE` switch is replaced by `WP2NEXT_COMPONENTS_ROUTE`.
- **Naming.** Repo, Vercel project, Sanity project and Studio host names come from
  `naming.*` patterns in your config (defaults `{code}-site`, `{code}-web`, `{code}`,
  `{code}`), not a fixed prefix.
- **Gotchas** moved into the playbooks. `references/gotchas-*.md` are now pointers.
- `references/check-styles.mjs` also flags CSS Modules features that Turbopack does not
  support (standalone `:global`/`:local`, `@value`, `:import`/`:export`, `composes` from a
  non-module).

### Removed

- The fixed 11-question "Step 0" in SKILL.md. The interview in `references/interview.md`
  replaces it.
- The assumption that every site uses GTM, and that secrets live in 1Password or `.env` files.
  Both are now choices.

### Migration notes

**For the skill install (1.x copies).**

- Instructions or notes that call `scripts/secrets.sh` keep working on macOS and Linux (it now runs
  `secrets.py`). On Windows, call `secrets.py` with Python instead.

- 1.x copies have no version field. `scripts/version.py check` reports them as "1.x, no version
  field". Remove the old folder, usually `~/.claude/skills/wp2next`, before or while installing
  2.0.0. Two skills with the same name confuse the agent. `wp2next uninstall` lists every copy
  it finds (`version.py locations`).
- If you install the 2.x plugin, do not keep a copy of the repo root under `~/.claude/skills/`.
  It would load as a second plugin with the same name.

**For your defaults (new in 2.0.0).**

- There was no user config in 1.x. Run `wp2next init` once. Answers that 1.x asked on every run
  map to config keys as follows:

  | 1.x input | 2.0.0 key |
  |---|---|
  | Client code, display name, domain | `wp2next.json` `code`, `displayName`, `domain` |
  | Parity mode (pixel / faithful) | `parity.defaultMode` (user), `mode` (project): `pixel`, `faithful`, `facelift` |
  | Sanity org ID | `sanity.org` |
  | Vercel team | `vercel.team` |
  | 1Password account / `.env` | `secrets.backend` (`1password`, `dotenv`, and others) + `secrets.account` |
  | Forms provider | `forms.destinations` (ordered list: `resend`, `hubspot`, `monday`, `webhook`) |
  | Local site slug | `wp2next.json` `localSlug` |
  | Repo location | `paths.reposDir` + `naming.repo` (project: `repo`) |
  | GTM / GA4 / Ads IDs (asked in phase 5) | `tracking.gtm`, `tracking.ga4`, `tracking.tags.google-ads` |

**Config keys renamed or added in 2.0.0.**

- `forms.provider` → `forms.destinations`. A string becomes a one-item list (`"resend"` →
  `["resend"]`); a list is kept in order. `config.py validate` migrates it in the user config and
  in `wp2next.json`; `forms.provider` is still read as an alias (= the first destination) for
  older files, but new writes use `forms.destinations` only. Per-CRM IDs go under
  `forms.hubspot.forms` and `forms.monday.boards`.
- New keys: `seo` (`aiCrawlers`, `llmsTxt`, `indexNow`, `lastParity`, `lastAudit`), `content`
  (`voiceGuide`, `lastAudit`), `routes` (`brand`, `components`: `auto` | `on` | `off`),
  `parity.signedOff`, `lighthouse.lastRun`, `status.dashboardUrl`, `optimize.lastRun`,
  `report` (`status`, `mode`, `id`, `sentAt`, `issueUrl`, `endpoint`), `wp2next.version`
  (project); `companions`, `install.method`, `report.endpoint` (optional) (user).
- Env: `ENABLE_DEV_ROUTE` → `WP2NEXT_COMPONENTS_ROUTE` (`on` | `off`); new
  `WP2NEXT_BRAND_ROUTE`. New secrets: `HUBSPOT_SK`, `MONDAY_API_TOKEN` (only when those
  destinations are used). `RESEND_API_KEY`, `FORMS_FROM`, `FORMS_TO`, `FORMS_WEBHOOK_URL` and
  `FORMS_WEBHOOK_TOKEN` keep their names.

**For projects built with 1.x.**

1. 1.x projects have no `wp2next.json`. In the project folder, run `wp2next status`. It offers
   to create the file (`config.py init-project wp2next.json --code <code> --domain <domain>`) and
   fills `phases` from what it finds. Then:
   - Set `wp2next.version` to `"1.0.0"`, so `upgrade` knows where to start.
   - Record the names the project really uses (`repo`, `vercelProject`, `studioHost`,
     `sanity.projectId`). The new naming defaults then never rename anything.
   - Record the tracking the project already has: `tracking.analytics: "ga4"`,
     `tracking.tagManager: "gtm"`, plus its IDs.
2. Run `wp2next upgrade` on a branch. It takes a parity and Lighthouse baseline of the current
   production build, then moves the project from Next.js 15 to 16:
   - It runs the official codemod and applies the Next 16 checklist: lint script, `proxy.ts`,
     `preload`, `images.qualities`, `typescript@^6`, next-sanity 13.
   - It asks about each copied reference script that changed, re-runs parity against the
     baseline, and sets `wp2next.version` to `2.0.0`.
3. Copied reference scripts changed in 2.0.0. `upgrade` diffs every copied file and asks per
   file, so treat this list as a guide:
   - `check-styles.mjs`: new CSS Modules checks.
   - `gtm-container.py`: rewritten; reads `wp2next.json`, supports more tags and direct
     integration. All file I/O is UTF-8, which fixes a crash on native Windows when writing the
     README.
   - `export-wp.py`: connects to Local over TCP when there is no live socket (always on Windows),
     reads the connection from Local's site config, finds Local's bundled `mysql` client, reads and
     writes UTF-8, and adds `--host`, `--port`, `--socket`, `--mysql`, `--user`, `--database`,
     `--local-data`, `--out`, `--print-connection` and read-only `--sql`.
   - `extract-fixtures.ts`: reads image sizes from the file header itself instead of calling `sips`.
   - `capture.ts`, `seed-upsert.ts`, `forms/resend.ts`: comments now name `secrets.py`.
   - `seed-upsert.ts`: small fix.
   - `contact-route.ts`: split into the `lib/forms/` adapters (Resend, HubSpot, monday.com,
     webhook).
   - New: `references/brand/design-md.mjs` (brand package) and the `/brand/` and `/components/`
     route templates in `references/brand/`.
   - Anything touched by the Next 16 checklist: the parity scripts
     (`capture.ts`, `parity.ts`, `shot.ts`, `inspect.ts`), because class names and the build
     changed.
4. **Line endings.** If the project has no `.gitattributes`, `upgrade` adds the one from
   `references/scaffold.md`, commits it, then runs `git add --renormalize .` and commits again (line
   endings only). Needed before anyone works on the project from Windows.
5. **Component library `/dev/` → `/components/`.** `upgrade` moves
   `apps/web/src/app/dev/` to `apps/web/src/app/components/`, gates it with
   `routeEnabled("components")` from `lib/site.ts`, updates robots.txt and the noindex header
   for `/components/:path*`, and replaces `ENABLE_DEV_ROUTE` with `WP2NEXT_COMPONENTS_ROUTE` in
   Vercel env (with your yes). No redirect: the route was never linked or indexed. Watch for a
   name clash with the shared `apps/web/src/components/` folder: only the route folder lives
   under `src/app/`.
6. **Forms.** `forms.provider` is migrated to `forms.destinations`; the adapter file is replaced
   by `apps/web/src/lib/forms/` (asked per file like other reference scripts). Consider adding
   `resend` first if the site only posted to a webhook or CRM.
7. **Brand package (optional).** To add `packages/brand`, `/brand/` and `WP2NEXT_BRAND_ROUTE`
   to an existing project, follow `references/brand.md` (seed from the current `tokens.css` and
   logo files). Nothing breaks without it.
8. Projects on 1Password Environments keep working: choose `secrets.backend: "1password"`.
   Projects on `.env` files choose `dotenv`. Nothing has to move.
9. Optional, after the upgrade: run `seo audit` and `compliance` against the live site, and
   `handoff` if the client has not taken over the accounts yet.

**For projects on pnpm 9 or Node 22 (1.x and pre-release 2.0.0 builds).**

Install Node 24 (fnm or nvm) and `npm install -g pnpm@11.10.0` first. `wp2next upgrade` then, on
its branch:

1. Sets `"packageManager": "pnpm@11.10.0"` and `"engines": {"node": ">=24 <25"}` in the root
   `package.json`, the same `engines` in `apps/web/package.json`, writes `.nvmrc` (`24`) and removes
   other Node pins (`.node-version`, volta, `engines` in other packages).
2. Moves `@types/node` to ^24 (in the `catalog:` if the project has one; adds the catalog for
   shared versions if it doesn't).
3. Runs `pnpm install`, adds every package pnpm 11 reports as blocked (`ERR_PNPM_IGNORED_BUILDS`)
   to `allowBuilds` in `pnpm-workspace.yaml` with a reason (usually some of `esbuild`, `sharp`,
   `@parcel/watcher`, `unrs-resolver`), and regenerates `pnpm-lock.yaml`. Other lockfiles are
   deleted.
4. Removes hoisting settings (`shamefully-hoist`, `node-linker=hoisted`, broad
   `public-hoist-pattern`) and declares the imports that relied on them. Moves any `${VAR}` auth
   line out of the project `.npmrc` (pnpm 11 ignores it).
5. Updates CI to `actions/setup-node` with `node-version-file: .nvmrc` and
   `pnpm install --frozen-lockfile`, and checks that Vercel's install command is not overridden.
6. Verifies `pnpm lint`, `pnpm typecheck` and the production build, then re-runs parity against
   the baseline.

[Unreleased]: https://github.com/MTRCio/wp2next/compare/wp2next--v2.1.0...HEAD
[2.1.0]: https://github.com/MTRCio/wp2next/compare/wp2next--v2.0.0...wp2next--v2.1.0
[2.0.0]: https://github.com/MTRCio/wp2next/releases/tag/wp2next--v2.0.0

---
name: wp2next
description: Move a WordPress site to Next.js 16 + React 19 + Sanity on Vercel (Tailwind v4 tokens only, CSS Modules) in pixel-parity, faithful or facelift mode. Sub-commands - init, doctor, migrate (12-phase port), status, tracking, seo (WP vs Next parity, audit, AI search), content (audit, voice, rewrites as Sanity drafts), critique, audit, polish, facelift, optimize (reviews, IA, redirects, structured content after parity sign-off), compliance (not legal advice), handoff, upgrade, update, changelog, uninstall, report (opt-in count of a completed migration for the project's public counter), feedback, contribute, help. Forms go to Resend email, HubSpot, monday.com or a webhook. Use when asked to "port this WordPress site to Next", "migrate WP to Next/Sanity", "move <site> off WordPress", "redesign my migrated site", "check SEO before launch", "check my wp2next setup", "hand the site over to the client", or when the user types "wp2next <sub-command>".
argument-hint: "[init | doctor | migrate | status | tracking | seo | content | critique | audit | polish | facelift | optimize | compliance | handoff | upgrade | update | changelog | uninstall | report | feedback | contribute | help] [args]"
license: MIT
metadata:
  version: "2.0.0"
  homepage: "https://github.com/MTRCio/wp2next"
---

# wp2next: WordPress → Next.js + Sanity

wp2next rebuilds a WordPress site (normally running in Local, `https://{LOCAL_SLUG}.local`) as a pnpm
monorepo: `apps/web` (Next.js 16, React 19, Tailwind v4 as a token engine only, CSS Modules),
`apps/studio` (Sanity Studio, Sanity-hosted) and `packages/sanity` (schema, queries, projection types,
seed), deployed on Vercel. This file is the router. Each sub-command's full instructions live in
`references/commands/<cmd>.md`; read that file before doing the sub-command.

Arguments passed to this skill: `$ARGUMENTS`

---

## 1. Find the skill folder, Python and the secret store

Commands below use three placeholders. Shell state does not persist between tool calls in most
agents, so write each one out in full in every command (or set it at the start of the same command).

- **`$SKILL`**: this skill's folder (the one holding this SKILL.md). Claude Code (desktop app or
  terminal) fills it in here: `${CLAUDE_SKILL_DIR}`. Elsewhere, use the folder you loaded this file
  from (often `~/.agents/skills/wp2next`, `~/.claude/skills/wp2next` or `~/.cursor/skills/wp2next`;
  on Windows `~` is `C:\Users\<you>`).
- **`$PY`**: the Python 3.9+ command. Resolve it once per session: run `python3 -c 1`, then
  `python -c 1`, then `py -3 -c 1`; the first that exits 0 is `$PY`. Test by running, never by
  `command -v` / `Get-Command`: on Windows `python3` is often a Microsoft Store alias that exists but
  fails. None works → `doctor`'s Python row. Example on Windows: `py -3 "C:/Users/me/.claude/skills/wp2next/scripts/config.py" show`.
- **`$S`**: the secret store, `$PY "$SKILL/scripts/secrets.py"` (`references/secrets.md`).

## 1b. Claude desktop app, Windows and other shells

**Claude desktop app first.** Most users run wp2next in the Claude desktop app's **Code** tab (macOS
or Windows). It is the same Claude Code engine and reads the same `~/.claude` (skills, plugins,
settings, CLAUDE.md), so "Claude Code" in these files includes it. Where it differs: the user types
slash commands in the prompt box (`/` lists them; plugin skills are `/wp2next:<cmd>`); plugins are
added in the app (**+ → Add plugins**, or **Customize → Plugins**), not with `/plugin`; a step that
needs the user at a terminal goes in the app's terminal pane (**Ctrl+`**); the `claude` CLI may not be
installed, so check `claude --version` before running `claude plugin …` or `claude mcp …`. Details:
`references/companions.md` §1.

**Shell-neutral commands.** Find the OS once (`$PY -c "import platform;print(platform.system())"` →
`Darwin`, `Linux`, `Windows`) and which shell your tool runs: bash (macOS, Linux, WSL, Git Bash) or
PowerShell. On Windows, Claude Code uses Git Bash when Git for Windows is installed, PowerShell
otherwise; Codex and Cursor default to PowerShell.
- Prefer commands that work in every shell: `$PY "$SKILL/scripts/…"`, `node`, `pnpm`, `git`, `gh`,
  `vercel`. Use the scripts instead of shell tools: `fsutil.py copy-tree` (not `rsync`), `fsutil.py
  replace` (not `sed -i`), `fsutil.py image-size` (not `sips`), `fsutil.py random-hex 32` (not
  `openssl rand`), `fsutil.py open` (not `open`/`start`/`xdg-open`), `fsutil.py which <tool>`.
- `bash` blocks need bash. In PowerShell use the `powershell` variant next to it where one is shown,
  or translate: `X=$(cmd)` → `$X = cmd`, `2>/dev/null` → `2>$null`, `test -f` →
  `Test-Path`, `grep` → `Select-String`, `VAR=x cmd` → `$env:VAR='x'; cmd`, heredocs → write the
  file with your file tool. In `$PY -c "…"` one-liners keep the code in double quotes with only single
  quotes inside, and open files with `encoding='utf-8'`.
- Windows PowerShell 5.1 can't parse `&&` or `||`: run each step as its own command (PowerShell 7,
  `pwsh`, can). There `curl` means `Invoke-WebRequest`: write `curl.exe`. Arguments with JSON inside
  (`'{"a":1}'`) need PowerShell 7.3+; 5.1 drops the inner double quotes.
- **Local on Windows**: MySQL is TCP only (`127.0.0.1`, the port on the site's **Database** tab,
  which can change after a restart); there is no socket. `references/export-wp.py` finds the
  connection on every OS (`--sql` for read-only queries, `--port` to override). Local's **Open Site Shell** is cmd.exe: use
  double quotes there. `~/Local Sites` is `C:\Users\<you>\Local Sites`; quote paths with spaces.
- **Commands for the user to run** (a `secrets.py put KEY`, a login, anything they paste
  themselves) are written for the user's terminal, not your shell: never `$PY`, `$SKILL`,
  `${CLAUDE_SKILL_DIR}`, `~` or `&&` in them; write the resolved interpreter and an absolute path in
  double quotes. On Windows that means PowerShell: `py -3 "C:\Users\<you>\…\scripts\secrets.py" put
  RESEND_API_KEY` (not `python3`, not `/c/Users/…`), and a `Set-Location "C:\…\<project>"` line given
  separately. Never run `put` yourself without a pipe: your shell has no terminal for the hidden
  prompt (`references/secrets.md`).
- Native Windows has no Claude Code sandbox (WSL2 only): the permission prompts are the guard.
  Human guide: `docs/guides/windows.md` (native Windows first; WSL2 is the advanced path).

## 2. Parse the sub-command

1. Get the argument text.
   - Claude Code (desktop app or terminal): the `Arguments` line above (filled in automatically). Plugin installs namespace
     everything: each wrapper (`/wp2next:init …`) names the sub-command for you, and this router is
     `/wp2next:wp2next <cmd>`. Bare `/wp2next <cmd>` is the form for skills-CLI, git or copy installs.
   - Codex (`$wp2next init …`), Cursor (`/wp2next init …`), Copilot, Gemini and others: if the
     `Arguments` line shows an unfilled dollar-sign placeholder, read the arguments from the user's
     message: the words after `wp2next`.
   - Plain language ("wp2next facelift the about page", "run the wp2next doctor"): same rule.
2. Normalize the first word: lowercase it and strip a leading `/`, `$`, `wp2next`, `wp2next:` or `:`.
3. Look it up in the router table (aliases included). The rest of the text is that sub-command's
   arguments.
4. No first word, or one that is not a sub-command:
   - It names a site (a `*.local` host, a domain, a Local folder, a URL) or asks to port/migrate:
     run `migrate`, passing the whole text as its arguments.
   - It is empty: run `migrate`. If there is no user config yet, first say so and offer `init`
     (recommended) or continue with built-in defaults.
   - Anything else: run `help`, then ask what they want.
5. Say which sub-command you are running in one line, then read its file.

## 3. Router

"Edits?" says what the sub-command may change. Every change outside the repo still needs its own yes
(§5).

| Sub-command | Aliases | What it does | Edits? | Instructions |
|---|---|---|---|---|
| `init` | setup, configure, defaults | Interviews for global defaults, offers companion skills, records how wp2next was installed, then runs `doctor` | No code (writes the user config) | `references/commands/init.md` |
| `doctor` | check, verify, preflight | Checks tools, versions, logins, MCP servers, companion skills, Lighthouse/Chrome, the wp2next version and duplicate installs; prints fixes with doc links | No | `references/commands/doctor.md` |
| `migrate [site]` | port, start, build, new | The full 12-phase port with the project interview; writes `wp2next.json` in the new repo | Yes | `references/commands/migrate.md` |
| `status [--dashboard]` | progress, where, dashboard | Reports phase, next checkpoint, parity, Lighthouse, compliance and handoff state; `--dashboard` builds one self-contained HTML page | No code (`--dashboard` writes `.wp2next/status.html`) | `references/commands/status.md` |
| `tracking` | analytics, gtm | Rebuilds the tracking setup from `wp2next.json` `tracking`: `docs/analytics/README.md`, plus `docs/analytics/gtm-container.json` when `tracking.tagManager` is `gtm` | `docs/analytics/` and `wp2next.json` → `tracking` | `references/commands/tracking.md` |
| `seo [parity\|audit\|aeo\|fix] [url\|all]` | search, aeo, metadata | `parity` (default before launch): WP vs Next prod build per URL (title, description, canonical, robots, OG, hreflang, JSON-LD, H1, alts, status, sitemap, robots.txt), a launch gate. `audit` (default after launch), `aeo` (entities, schema, answer-shaped content, AI-crawler policy the user picks) → `.wp2next/seo/` | Only `fix`: approved safe fixes; visible copy or URL changes are departures | `references/commands/seo.md` |
| `content [audit\|voice\|refresh\|alt\|meta\|faq] [page\|all]` | copy, rewrite, voice | Content audit, voice guide (`docs/content/voice.md`), rewrites, alt text, meta and FAQ drafts. Never invents facts; pixel mode waits for parity sign-off | Sanity **drafts** only (never published) and `docs/content/` | `references/commands/content.md` |
| `critique [target]` | review, ux | impeccable critique as a side process → report | No | `references/commands/critique.md` |
| `audit [target]` | a11y, accessibility | impeccable audit as a side process → report | No | `references/commands/audit.md` |
| `polish [target]` | finish | impeccable polish on an isolated branch/worktree → diff for review | Yes, isolated | `references/commands/polish.md` |
| `facelift [target]` | redesign, restyle | New visual layer; keeps content, IA, URLs, SEO, forms, tracking | Yes | `references/commands/facelift.md` |
| `optimize [all\|ia\|redirects\|structure\|<skill-or-area>]` | perf, performance, improve | Companion review skills as a side process, with Lighthouse before/after; `ia` (site structure, orphans, nav vs traffic), `redirects` (legacy WP URLs, chains, GSC 404s), `structure` (repeated content → Sanity document types). Gated on parity sign-off (§6) | Yes: safe fixes, each verified by a parity re-run; design, IA and URL changes only as approved departures | `references/commands/optimize.md` |
| `compliance [url\|all]` | privacy, legal, gdpr, ccpa, scan | Gap scan: privacy/terms/cookie pages vs trackers that fire, consent banner (CMP), GPC and US state rules, WCAG 2.2 AA (axe-core + manual checklist), form consent, industry triggers, security headers → `.compliance/reports/<YYYY-MM-DD>.md` (+ `.json`). Not legal advice | No | `references/commands/compliance.md` |
| `handoff` | handover, transfer, offboard | Client transfer runbook: GitHub, Vercel, Sanity, analytics/Google, domain/DNS, CMP, forms, secrets share + rotation, removing maker access → `HANDOFF.md`. Confirms each external action | `HANDOFF.md` and `wp2next.json` | `references/commands/handoff.md` |
| `upgrade` | upgrade-project | Brings a project built by an older wp2next (`wp2next.json` `wp2next.version`) up to this version: codemods, deps, config and script changes, parity re-check | Yes, on branch `wp2next/upgrade-<version>` | `references/commands/upgrade.md` |
| `update` | self-update | Updates the installed wp2next skill by its install method, shows the changelog delta, validates the user config | No project code (replaces the skill's own files after a yes) | `references/commands/update.md` |
| `changelog [installed\|latest\|<version>\|since <version>]` | changes, whatsnew, news | Shows release notes from `CHANGELOG.md`, including migration notes | No | `references/commands/changelog.md` |
| `uninstall` | remove | Removes the skill install by its method; asks separately about the user config; never touches projects or companion skills | No project code (removes the skill after a yes) | `references/commands/uninstall.md` |
| `report [check\|draft\|send] [--showcase] [--resend]` | count, counter, completed | Opt-in count of a **completed** migration for the project's public counter: checks completion (phases 1–12 done, production domain live, parity signed off or facelift, no `seo parity` blockers), drafts an anonymous payload (scrub-checked), shows it, and sends only after a yes (GitHub issue now, `report.endpoint` later). Offered once at the phase-12 checkpoint; never automatic | No code (`wp2next.json` → `report`) | `references/commands/report.md` |
| `feedback [bug\|idea\|lesson]` | issue, bug | Drafts a scrubbed GitHub issue for MTRCio/wp2next; posts only after a yes | No | `references/commands/feedback.md` |
| `contribute` | share, playbook | Turns this build's notes into a scrubbed playbook and, with a yes at each step, a pull request | No project code (writes in a wp2next fork) | `references/commands/contribute.md` |
| `help` | ?, commands | Lists commands, how to call them in each tool, where config lives | No | `references/commands/help.md` |

Side processes (critique, audit, polish, optimize, `seo audit`, `content audit`) run without blocking the main thread: a background
subagent in Claude Code, a separate session or terminal tab elsewhere, inline if neither exists.
Details are in each command file. `compliance` is read-only and runs against the WordPress baseline
(before migrating) and the Next build (pre-launch gate). `handoff`, `update`, `uninstall`, `report`,
`feedback` and `contribute` act outside the repo, so every such step waits for its own yes.

## 4. Config

Two JSON files, **never secrets in either**. Schema and full example: `references/config.md`,
`references/config.example.json`.

| File | Where | Holds |
|---|---|---|
| User config | `${XDG_CONFIG_HOME:-~/.config}/wp2next/config.json` | Defaults: role, account owners, plans, naming patterns, secret backend, `forms.destinations`, tracking, parity mode, agent, `companions`, `install.method`, `report.endpoint` (optional) |
| Project config | `<repo>/wp2next.json` (committed) | Site: code, domain, Local slug, names, Sanity project, mode, breakpoint, `forms` (`destinations`, HubSpot form GUIDs, monday board/group/column IDs: IDs, not secrets), tracking (`analytics`, `tagManager`, `searchConsole`, `cmp`, `consent`, IDs), `seo` (`aiCrawlers`, `llmsTxt`, `indexNow`), `content`, `routes` (`brand`, `components`), `compliance`, `handoff`, `phases`, `departures`, `wp2next.version`, `parity.signedOff`, `lighthouse.lastRun`, `optimize.lastRun`, `status.dashboardUrl`, `report` (`status`, `mode`, `id`, `sentAt`, `issueUrl`, `endpoint`) |

Precedence: **project > user > built-in default** (objects deep-merge). `forms.provider` is the
deprecated single-value form of `forms.destinations` (= its first item); `config.py validate`
migrates it. Write `forms.destinations` only.

Read and write config only through the helper (Python 3 standard library, 3.9+):

```bash
$PY "$SKILL/scripts/config.py" path                       # user config path
$PY "$SKILL/scripts/config.py" show [--scope user|project|defaults] [--expand]
$PY "$SKILL/scripts/config.py" get vercel.team             # merged value; exit 1 if unset
$PY "$SKILL/scripts/config.py" get naming.repo --expand    # {code} → project code
$PY "$SKILL/scripts/config.py" set vercel.plan pro         # user config
$PY "$SKILL/scripts/config.py" set phases.3 done --project # nearest wp2next.json
$PY "$SKILL/scripts/config.py" validate [--project FILE]
$PY -c "import os;os.makedirs('{REPO_DIR}',exist_ok=True)"         # create the repo folder (any shell)
$PY "$SKILL/scripts/config.py" init-project {REPO_DIR}/wp2next.json --code acme --domain example.com
```

- Load config at the start of every sub-command (`show`). Use its values as the pre-filled defaults
  of every question; never re-ask a value config already fixes, but show it in the echo-back table.
- `set` validates against the schema (enums, ID formats, phase keys) and refuses secret-looking
  values. Fix the value; do not use `--force` unless the user asks.
- A missing user config is fine: built-in defaults apply. Suggest `init` once, don't nag.

## 5. Global safety rules (every sub-command)

- **Confirm before creating or changing anything outside the repo**: Sanity projects, datasets,
  tokens, CORS origins, Studio deploys, GitHub repos, issues, forks and pull requests, Vercel
  projects/env/domains, webhooks, DNS, GTM publishes, Search Console properties, CMP accounts,
  Resend domains and API keys, HubSpot service keys and forms, monday.com boards and items,
  Sanity document writes (drafts included),
  account transfers and access removals, secret-store entries, skill installs, updates and removals.
  Say what will be created, where, and under which account; wait for an explicit yes. One yes covers
  one action.
- **Never print secrets.** No secret in chat, logs, commits, argv, `.env.example`, `wp2next.json`
  or the user config.
  - Store and use them through the secret store: `$S` (`put KEY` reads stdin
    or a hidden prompt; `run -- <cmd>` injects; `list` shows names only; there is no `get`).
    See `references/secrets.md`.
  - Never `cat`, `grep`, `head` or `source`-and-echo a `.env*` file. Never show the output of
    `vercel env pull`, `env`, `printenv` or any command that prints a secret value.
  - Tokens never go under `NEXT_PUBLIC_*`. Deploy-time values also go to Vercel env.
  - If a secret appears in output by accident, say so and tell the user to rotate it.
- **Never read or export PII tables**: `wp_users`, `wp_usermeta`, `wp_comments`, `wp_gf_entry*`,
  other form-entry tables (WPForms, Flamingo, Elementor submissions), or `wp_wc_*` orders.
- **WordPress is read-only.** Never write to the Local database or the live site. Never change DNS
  or the live host without an explicit request.
- **Nothing is hardcoded to a previous site.** When copying from a reference build, grep for its
  code, domain, IDs, names and phone numbers afterwards and replace each one.
- **Nothing private leaves the machine.** `feedback`, `report` and `contribute` share only generic
  facts (wp2next version, agent, OS, install method, phase, mode, builder). `report` adds a display
  name and domain only in showcase mode, with the client's permission confirmed. Run `scripts/scrub-check.py`
  on every draft and never include the domain, code, names, IDs, paths, emails, phones or secrets.
- **The permission system is the user's.** If a step is blocked by a permission prompt or classifier,
  hand the user the exact command; do not look for a way around it.
- **Content is never published by an agent.** `content`, `seo fix` and `optimize structure` write
  Sanity drafts (or one Content Release); the client reviews and publishes in Studio. Never invent
  claims, testimonials, numbers, credentials or prices: ask.
- **Compliance output is not legal advice.** Say so in every `compliance` report and summary;
  findings that depend on business facts (revenue, regions, industry) are marked needs-human.
- **Record decisions**: departures from WP go in the project CLAUDE.md and `wp2next.json` `departures`.

---

## 6. Process rules (non-negotiable)

The one canonical copy is `references/process-rules.md` → "Rules (verbatim)". Paste **that block**
(with `{BP}` filled from `wp2next.json` `breakpoint`) into the project's CLAUDE.md; never paste this
summary. The same file has the rationale and patterns. In short:

- **No inline styles**, no helper or utility classes in markup (Tailwind v4 is only the token engine;
  variants are `data-*` attributes; `<VisuallyHidden>` replaces `.sr-only`).
- **CSS first**: one CSS Module per component, mobile-first, one `@media (width >= {BP}px)` block that
  transcribes WP's values; tokens live once in `tokens.css`, no raw colors in modules.
- **Shared components, not hand-rolled ones.** Every button, image, icon, link, field, section and
  heading goes through `apps/web/src/components/` (`ui`, `layout`, `forms`). They are reviewed in the
  component library at `/components/` (route folder `apps/web/src/app/components/`) before a page
  uses them. Something new becomes a shared component first.
- **Enforced by `pnpm lint`** (ESLint flat config via the ESLint CLI + `check-styles.mjs`). `next build`
  no longer lints, so every checkpoint runs `pnpm lint`.
- **Toolchain: Node 24 LTS + pnpm 11.** Root `package.json` pins `"packageManager": "pnpm@11.10.0"`;
  `"engines": {"node": ">=24 <25"}` sits in the root `package.json` and in `apps/web/package.json`
  (the deployed app, Vercel's Root Directory), nowhere else; `.nvmrc` is `24` (no `.node-version`/volta). Commit only
  `pnpm-lock.yaml`; CI and Vercel run `pnpm install --frozen-lockfile` (never override Vercel's
  install command). `pnpm-workspace.yaml` lists `apps/*` and `packages/*`, a `catalog:` for shared
  versions (`@types/node` ^24) and `allowBuilds` (only what pnpm reports as blocked, each with a
  reason). Internal deps use `workspace:*`; declare every import, no hoisting settings. Use
  `pnpm --filter <pkg> <script>` (not `cd`) and `pnpm dlx` (not `npx`) inside the repo; the Sanity
  CLI is the Studio's own copy (`pnpm --filter @{code}/studio exec sanity …`). No auth
  `${VAR}` lines in a project `.npmrc` (pnpm 11 ignores them). Install: fnm/nvm + `npm i -g pnpm@11.10.0`, no Corepack.
- **Parity is measured on the production build** (`next build && next start`) with `data-parity`
  selectors, never `next dev` or hashed class names.
- **Every form goes through `/api/contact`** and `lib/forms/`: validate, honeypot, then deliver to
  each destination in `wp2next.json` `forms.destinations`, in order: `resend` (email, the default
  and the safety net), `hubspot`, `monday`, `webhook`. With email in the list, a failed CRM write is logged
  and reported but the lead is kept; when a CRM is the only destination and it fails, the route
  returns 502 so the visitor retries. Recipients, from-addresses, form GUIDs and board IDs come from
  env and `wp2next.json`, never code. Setup: `docs/guides/forms-and-crm.md`.
- **Parity gate for companion skills**: until `parity.signedOff`, only the pre-parity companions in
  `references/companions.md`, with their overrides (no `next/image`, `next/font`, Tailwind utilities
  or `prose`). Look-changing work waits for `optimize` or becomes an approved departure. Facelift
  mode has no parity gate.
- **Internal routes** `/brand/` and `/components/` are never linked or indexed (noindex header and
  meta, not in the sitemap; robots.txt disallows `/components/` but not `/brand/`) and 404 when `routeEnabled()` in `lib/site.ts` says off:
  `WP2NEXT_BRAND_ROUTE` / `WP2NEXT_COMPONENTS_ROUTE` = `on`|`off`, default on in development and
  previews, off in production. Pattern: `references/brand.md`.

In facelift mode these rules still apply in full; only the values (tokens, layout) change.

---

## 7. The 12 phases (map)

Full steps, commands and checkpoints: `references/commands/migrate.md` → the matching phase. Each
phase ends with a **checkpoint**; don't start the next phase until it passes. Phases 1-12 are
tracked in `wp2next.json` `phases` (phase 0 is not): after a checkpoint passes, run
`config.py set phases.<N> done --project` (and `in-progress` when you start one).

| # | Phase | Produces | Checkpoint (short) | Mode notes |
|---|---|---|---|---|
| 0 | Interview | Echo-back table, `wp2next.json` (with `wp2next.version`) | User said yes to the table | Questions in `references/interview.md` |
| 1 | Inventory | Findings list (read-only DB queries, `export-wp.py`), matched playbook | Pages, posts, menus, forms, tracking, CMP (`tracking.cmp.detectedFromWp`), fonts, breakpoints, redirects listed; builder matched in `references/playbooks/index.md` (no match → `.wp2next/notes/<builder>.md`) | All modes; optional `compliance` baseline on the WP site |
| 2 | Snapshot | `content/wordpress-site/`, `content/rendered/*.html`, `assets/site-media/` | One rendered file per URL; media copied | All modes |
| 3 | Scaffold | Monorepo (`.gitattributes` with LF endings, Node 24, pnpm 11.10.0 workspace + catalog + `allowBuilds`, Next 16, ESLint flat config, `typescript@^6`, `packages/brand`), scripts from `references/`, `/brand/` and `/components/` routes behind `routeEnabled()` | `pnpm lint` and `pnpm typecheck` pass; no stray reference-build names | All modes |
| 4 | Parity baseline | `pages.ts`, `capture.ts` probes, WP screenshots, WP Lighthouse baseline (`scripts/lighthouse.mjs --label wp`) | Baseline at 390/1440/1920/2560; every probe resolves | facelift: content baseline (URLs, headings, links, forms) |
| 5 | Tokens & chrome | `tokens.css`, `base.css`, fonts, header/footer, tracking wiring (GTM or direct, per `tracking.tagManager`), brand package seeded from WP (logos, colors, fonts; status "Proposed") → root `DESIGN.md` | `/components/` shows tokens and chrome; `/brand/` renders; header/footer within 0.5px (pixel) | facelift: tokens come from the new `apps/web/DESIGN.md` |
| 6 | Content contract | Projection types, GROQ, `PageBuilder` | `pnpm typecheck` passes on fixtures or queries | All modes |
| 7 | Sanity | Project, schema, converter, idempotent seed, Studio | Studio loads and saves; CORS check passes; seed reruns cleanly | **Confirm before creating** |
| 8 | Blocks & routes | Blocks, WP URLs, redirects, metadata, sitemap, `/api/contact` (forms destinations), `/api/revalidate` | Every WP URL returns 200 or its redirect; `seo parity` run; lint/typecheck/build pass | All modes |
| 9 | Parity loop | `pnpm parity` report on the prod build, Next Lighthouse run | Same document heights; probes within 0.5px (pixel); user signs off → `parity.signedOff` | faithful: review only; facelift: content parity. After sign-off, offer `optimize` |
| 10 | Mobile + quality | Phone/tablet layouts, impeccable critique/audit | Approved departures recorded | `critique`/`audit`/`optimize` as side processes; `compliance` as the pre-launch gate |
| 11 | Infrastructure | GitHub repo, Vercel project + env (forms keys, `WP2NEXT_*_ROUTE` switches), Sanity webhook | Push deploys; Studio edit shows; one real submission per form reaches every destination; robots disallow-all | **Confirm before each resource** |
| 12 | CLAUDE.md + cutover | Project CLAUDE.md, cutover checklist, `docs/analytics/README.md`, `docs/brand-signoff.md`; tracking on in Production, gates A/B/C, `NEXT_PUBLIC_SITE_INDEXABLE=true`, domain and DNS, post-launch re-scan (`HANDOFF.md` comes from `handoff`) | Every CLAUDE.md section filled; `seo parity` has no unapproved regression; no open high-severity `compliance` finding; no Accessibility/SEO Lighthouse regression vs WP; `/brand/` and `/components/` send `X-Robots-Tag: noindex` | Tracking: `tracking`; client transfer: `handoff`; after launch: `seo audit`, `content`; lessons: `contribute`; once passed, offer `report` once |

Placeholders used across the references, and where their values come from:

| Placeholder | Source |
|---|---|
| `{code}` / `{CODE}` | `wp2next.json` `code` (lower / upper case) |
| `{DISPLAY_NAME}`, `{DOMAIN}`, `{LOCAL_SLUG}` | `displayName`, `domain`, `localSlug` |
| `{REPO_DIR}`, `{REPO_NAME}`, `{GITHUB_OWNER}` | `paths.reposDir` + `repo`, `repo`, `github.owner` |
| `{VERCEL_PROJECT}`, `{VERCEL_TEAM}` | `vercelProject`, `vercel.team` |
| `{SANITY_ORG}`, `{STUDIO_HOST}` | `sanity.org`, `studioHost` |
| `{BP}` | `breakpoint` (WP's own mobile-menu switch width, measured in phase 1) |
| `{REFERENCE_REPO}` | Optional previous wp2next build to copy from (asked in the interview) |

---

## 8. Reference files

Read the one a phase or sub-command points to, when it points to it. Don't preload them all.

| File | What it is |
|---|---|
| `references/commands/*.md` | One file per sub-command (router table above) |
| `references/interview.md` | The init and migrate interviews: every question, its recommended answer, the echo-back table |
| `references/config.md`, `references/config.example.json` | Config schema, defaults, precedence, examples |
| `references/companions.md` | Companion skills and plugins (Sanity, Vercel, Next.js, Playwright): source, install per agent, when wp2next loads each, parity-gated or not, override notes |
| `references/playbooks/index.md` | Detection signals (plugin slugs, theme names, markup, DB meta keys) → the playbook for that builder or theme type |
| `references/playbooks/*.md` | Per-builder playbooks (Gutenberg, PHP-template themes, block themes/REST, page builders) and `_template.md` for new ones |
| `references/gotchas.md` | Lessons learned the hard way (Sanity, Vercel, GTM, Local, parity, Next 16). Read before phase 3 |
| `references/process-rules.md` | The canonical process-rules block (pasted into CLAUDE.md) plus rationale and patterns |
| `references/CLAUDE.template.md` | Template for the new project's CLAUDE.md |
| `references/scaffold.md` | Phase 3 starter files with no other home: `.vercelignore`, `.claude/launch.json`, root layout, styles, `lib/site.ts`, `/api/revalidate`, sitemap, `ui/` primitives, `SkipLink`, `apps/web/DESIGN.md` |
| `references/infra.md` | Sanity, GitHub, Vercel and webhook recipes |
| `references/secrets.md` | Secret-store backends and `scripts/secrets.py` |
| `references/analytics.md`, `references/analytics-providers.md` | Analytics wiring: GTM, or the chosen provider loaded directly when there is no tag manager |
| `references/tracking.md` | Tag keys, ID formats, where to find each ID, consent |
| `references/impeccable.md` | impeccable: detect, install, telemetry, hooks, commands wp2next uses (impeccable writes only `apps/web/DESIGN.md`) |
| `references/brand.md`, `references/brand/` | Brand package (`packages/brand`), phase-5 seeding from WP, `/brand/` and `/components/` route templates, route switches, sign-off |
| `references/content.md` | Content audit checks, voice template, rewrite rules, Sanity draft-write recipe |
| `references/gtm-container.py` | Generates the GTM import file (used by `tracking`) |
| `references/forms.md`, `references/forms/` | `/api/contact` and the forms adapters (Resend, HubSpot, monday.com, webhook) copied into `apps/web/src/lib/forms/` (`contact-route.ts` is only a pointer to this folder) |
| `references/*.ts`, `*.py`, `*.mjs` | Other scripts copied into the new project (export, capture, parity, inspect, seed…) |
| `CHANGELOG.md` | Release notes; each release lists migration notes (config keys, changed reference scripts). Authoritative for versions |
| `scripts/config.py` | Config helper (above) |
| `scripts/secrets.py` | Secret-store shim (`$S`): `put`, `has`, `run`, `env-file`, `list`, `push-vercel`, `info` (no `get`). `scripts/secrets.sh` only forwards to it, for old instructions |
| `scripts/fsutil.py` | Cross-platform file helpers: `copy-tree`, `replace`, `image-size`, `random-hex`, `open`, `which` (§1b) |
| `scripts/version.py` | Installed version, install method and latest available version (used by `doctor`, `update`, `changelog`) |
| `scripts/lighthouse.mjs` | Lighthouse runs (mobile + desktop, median of 3) → `.wp2next/lighthouse/<label>-<date>.json` |
| `scripts/status-dashboard.py` | Builds `.wp2next/status.html` for `status --dashboard` |
| `scripts/scrub-check.py` | Blocks private values in `feedback`, `report` and `contribute` drafts |
| `scripts/report.py` | `check` (completion), `draft` (anonymous or showcase payload) and send/dedupe for `report` |
| `scripts/compliance-scan.mjs` | Browser scan used by `compliance` |
| `scripts/seo-scan.mjs` | Head tags, JSON-LD, H1, alts and status per URL; WP vs Next compare mode (used by `seo`) |
| `scripts/content-audit.mjs` | Content audit (stale facts, thin/duplicate pages, alt, readability, AI-writing tells) and the `facts` before/after check (used by `content`) |
| `scripts/redirect-audit.mjs` | Follows redirects hop by hop: chains, loops, 404/5xx, slash and case variants (used by `optimize redirects`, `seo audit`) |

Version rule: `metadata.version` above, `.claude-plugin/plugin.json` `version` and the top release in
`CHANGELOG.md` are always the same (now 2.0.0). Plugin users get nothing new until that number changes.

Human-facing guides (link these when the user is stuck; don't paste them):
`https://github.com/MTRCio/wp2next/tree/main/docs`. Site owners: `docs/start/` (step-by-step
"Move my site" track, plus `start/if-it-stops.md`). People who run migrations: `docs/guides/`
(quick-start, concepts, ai-environments, windows, accounts-and-plans, mcp-and-cli, companion-skills, secrets,
forms-and-crm, tracking-and-search, seo, content, wordpress-into-local, dns-cutover, google-tracking-setup, facelift, compliance, handoff,
updating, troubleshooting). Per-command pages: `docs/reference/commands/`; config keys:
`docs/reference/config.md`; terms: `docs/glossary.md`; `docs/faq.md`. Contributing: `CONTRIBUTING.md` at the
repo root.

## 9. Finalize

When a build reaches cutover, **fold new lessons back into wp2next** with `contribute`: builder- or
theme-specific lessons become a playbook (new, or an update to an existing one) under
`references/playbooks/`; general gotchas go in `references/gotchas.md`. Never name the client, its
domain, IDs or people; `scrub-check.py` must pass. Note whether the new build would make a better
`{REFERENCE_REPO}` for the next port. Keep SKILL.md under 450 lines and move detail into
`references/`.

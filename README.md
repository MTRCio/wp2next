# wp2next

wp2next is an open-source agent skill that moves a WordPress site to Next.js 16 + React 19 and
Sanity, hosted on Vercel. It works with any coding agent that reads skills: the Claude desktop app
(recommended, on macOS or Windows), Claude Code in a terminal, Codex, Cursor and others. It asks a short interview, then drives the move in 12 checkpointed phases, from a
read-only look at the WordPress database to a cutover checklist. It asks before it creates
anything in your accounts and never prints your passwords or keys. You choose whether the new site
matches the old one pixel for pixel, stays faithful with small fixes, or gets a new design with the
same content and URLs (facelift). It carries lessons from real migrations of Gutenberg sites,
PHP-template themes, block themes and page builders.

An open-source project by [MTRC](https://github.com/MTRCio).

**Start here.** Moving your own site? Follow [Move my site](docs/start/README.md), step by step in
plain language. Running migrations for clients? Use the [quick start](docs/guides/quick-start.md).
Everything else: [docs/](docs/README.md).

## What you get

- **Next.js 16 / React 19**, with Tailwind v4 used only for design tokens, and CSS Modules
- **Sanity** for content: schema, typed GROQ queries, and a repeatable import from the WordPress database
- **Vercel** hosting, with pages refreshed by Sanity webhooks
- **Parity tooling**: Playwright screenshots, per-element size and style diffs, pixel diffs
- **Tracking you confirm, not assume**: Google Analytics 4 + Google Tag Manager + Search Console is
  proposed, and you can pick HubSpot, Plausible, Fathom, Matomo, PostHog, Vercel Analytics or none
  instead. Consent banner (CMP) support, with your existing one detected from WordPress
- **Any password manager**: 1Password, Bitwarden, Keeper, Doppler, Infisical, macOS Keychain,
  Vercel environment variables, or a plain gitignored `.env`
- **Forms that don't lose leads**: every form posts to the site's own `/api/contact`, which emails it
  through [Resend](https://resend.com) (recommended) and can copy it to HubSpot or monday.com, or to
  any webhook. If a CRM copy fails, the email still arrives ([guide](docs/guides/forms-and-crm.md))
- **SEO kept, not hoped for**: `seo parity` compares every URL's title, description, canonical,
  structured data and the sitemap between WordPress and the new site before launch, plus audits for
  search and AI search
- **Content help that never publishes for you**: audit, voice guide, rewrites, alt text and meta
  drafts land in Sanity as drafts for the client to review
- **A brand package and two private pages**: logos, colors and fonts from WordPress become
  `packages/brand` and a root `DESIGN.md`; the site gets a brand guide at `/brand/` and a component
  library at `/components/`, never linked or indexed, and off in production unless you switch them on
- **Compliance gap scan and client handoff** built in (see the table below)
- **Lighthouse before and after**: the WordPress site is measured first, so the new site can be shown
  to be at least as fast and accessible
- **Companion skills, used safely**: Sanity, Vercel, Next.js and Playwright skills are offered at
  `init` and loaded at the right moment; anything that would change the look waits until you sign
  off parity ([guide](docs/guides/companion-skills.md)). [Impeccable](#optional-impeccable) runs the
  design reviews and redesigns.
- **Playbooks per page builder**: Gutenberg, PHP-template themes and block themes are covered; Elementor,
  Divi, WPBakery and others have starter playbooks that grow as people contribute

## Sub-commands

**Set up**

| Command | What it does | Changes code? |
|---|---|---|
| `init` | Asks about your accounts, plans and preferences once, offers companion skills, and saves your defaults | No (writes your config) |
| `doctor` | Checks tools, versions, logins, MCP servers, companion skills, Lighthouse and your wp2next version; prints fixes with links to the guides | No |

**Build the site**

| Command | What it does | Changes code? |
|---|---|---|
| `migrate [site]` | The whole move, in 12 checkpointed phases; writes `wp2next.json` in the new repo | Yes |
| `status [--dashboard]` | Which phase the build is in, the next checkpoint, parity, Lighthouse, compliance and handoff state; `--dashboard` builds a one-page HTML overview | No (the dashboard file only) |
| `tracking` | Rebuilds the analytics checklist, plus the GTM import file when you use GTM | `docs/analytics/` and `wp2next.json` → `tracking` |
| `seo [parity\|audit\|aeo\|fix] [url\|all]` | `parity`: WordPress vs new site per URL (title, description, canonical, robots, social tags, hreflang, structured data, H1, alt text, status) plus sitemap and robots.txt, a launch gate. `audit`: metadata, links, Core Web Vitals, Search Console data. `aeo`: entity consistency, schema, answer-shaped content, and an AI-crawler policy that you choose. `fix`: applies approved fixes | Only `fix`, after your yes |
| `content [audit\|voice\|refresh\|alt\|meta\|faq] [page\|all]` | Finds stale, thin or broken content; writes a voice guide from the site's best copy; drafts rewrites, alt text, meta and FAQ blocks. Never invents facts. Everything is saved as Sanity drafts ([guide](docs/guides/content.md)) | Sanity drafts and `docs/content/` only |
| `compliance [url\|all]` | Read-only gap scan: privacy, terms and cookie pages compared with the trackers that actually fire, consent banner, Global Privacy Control and US state rules, accessibility (WCAG 2.2 AA with axe-core plus a manual checklist), form consent, industry triggers, security headers. Runs on the WordPress site before you start and on the new build before launch. Report in `.compliance/reports/<YYYY-MM-DD>.md`. **Not legal advice** | No |
| `handoff` | Step-by-step transfer to the client: GitHub, Vercel, Sanity, analytics, domain/DNS, consent banner, forms, secrets (share, then rotate), removing your access. Asks before each step and writes `HANDOFF.md` | `HANDOFF.md` and `wp2next.json` |

**Design and quality**

| Command | What it does | Changes code? |
|---|---|---|
| `critique [page]` | Design and UX review with Impeccable, run on the side → report | No |
| `audit [page]` | Accessibility, performance and responsive checks with Impeccable → report | No |
| `polish [page]` | Final design fixes on a separate branch, returned as a diff for you to review | Yes, on a branch |
| `facelift [page]` | New visual design; keeps content, page structure, URLs, SEO, forms and tracking | Yes |
| `optimize [all\|ia\|redirects\|structure\|area]` | Runs companion review skills (performance, accessibility, SEO) with Lighthouse before and after. `ia`: site structure, orphan and deep pages, menus vs traffic. `redirects`: legacy WordPress URLs, chains and loops, Search Console 404s. `structure`: proposes Sanity document types for repeated content (team, locations, services, FAQs). Before parity is signed off it only reports or applies fixes that don't change the look; design, structure and URL changes need your approval | Yes, verified by a parity re-run |

**Keep up to date and give back**

| Command | What it does | Changes code? |
|---|---|---|
| `update` | Updates wp2next itself, the way you installed it, and shows what changed | No (updates the skill, after your yes) |
| `upgrade` | Brings a site built with an older wp2next up to date on a separate branch, then re-checks parity | Yes, on a branch |
| `changelog [installed\|latest\|<version>\|since <version>]` | Release notes, including what changed in config and scripts | No |
| `uninstall` | Removes wp2next; asks separately about your saved settings; never touches your sites | No (after your yes) |
| `report` | Optional: counts your finished migration on the wp2next website's public counter. Checks the site is really done (all 12 phases, live domain, parity signed off, no SEO blockers), shows you the exact anonymous text and sends it only after your yes. Being listed by name in the showcase needs the client's permission | No (saves your answer in `wp2next.json`) |
| `feedback [bug\|idea\|lesson]` | Drafts a GitHub issue with no private details; posts only after your yes | No |
| `contribute` | Turns what you learned into a shareable playbook and, if you agree, a pull request | No (works in a fork of wp2next) |
| `help` | Lists the commands and where your settings live | No |

How to call them:

| Agent | Installed with | Example |
|---|---|---|
| Claude desktop app (Code tab) | the plugin | Type `/` in the message box, or click **+ → Slash commands**: `/wp2next:doctor` (the main skill is `/wp2next:wp2next doctor`) |
| Claude desktop app (Code tab) | `npx skills`, a git clone or a copy | `/wp2next doctor` |
| Claude Code (terminal) | the plugin | `/wp2next:doctor` (one entry per command; the main skill is `/wp2next:wp2next doctor`) |
| Claude Code (terminal) | `npx skills`, a git clone or a copy | `/wp2next doctor` |
| Codex | any | `$wp2next doctor` |
| Cursor | any | `/wp2next doctor` |
| Any agent | any | "wp2next doctor", or describe the job: "move mysite.local to Next.js" |

The guides write commands as `wp2next <command>`; with the plugin (in the Claude app or Claude Code
in a terminal), type `/wp2next:<command>`.

Details for each agent: [docs/guides/ai-environments.md](docs/guides/ai-environments.md).

## Install

Pick one.

**Claude desktop app** (the recommended way; commands appear as `/wp2next:<command>`). In the Claude
app, open **Customize → Plugins**, choose **Add → Add marketplace**, enter `MTRCio/wp2next`, then
install **wp2next**. It arrives in the Code tab the next time you start a session; type
`/reload-plugins` if the commands don't show. The labels may differ slightly in your version of the
app (checked 2026-12). If that route doesn't work for you, open the Code tab's Terminal
pane (Ctrl+`) and use the Claude Code commands below: the app and the terminal share plugins on one
computer ([source](https://code.claude.com/docs/en/plugins/install)). Step by step:
screenshots of where to click: [Install wp2next](docs/start/2-install-wp2next.md).

**Claude Code in a terminal** (commands appear as `/wp2next:<command>`):

```
/plugin marketplace add MTRCio/wp2next
/plugin install wp2next@mtrc
```

or, from any shell: `claude plugin marketplace add MTRCio/wp2next`, then
`claude plugin install wp2next@mtrc`.

**Any agent, with the cross-agent installer** (runs on Node 24, the toolchain baseline;
[source](https://github.com/vercel-labs/skills)):

```bash
npx skills add MTRCio/wp2next -g
```

Add `-a <agent>` (for example `-a codex` or `-a cursor`) to install for one agent only.

**From a git clone** (easy to update later with `git pull`). macOS and Linux:

```bash
git clone https://github.com/MTRCio/wp2next.git ~/.local/share/wp2next
mkdir -p ~/.claude/skills ~/.agents/skills
ln -s ~/.local/share/wp2next/skills/wp2next ~/.claude/skills/wp2next   # Claude app and Claude Code
ln -s ~/.local/share/wp2next/skills/wp2next ~/.agents/skills/wp2next   # Codex, Cursor and other agents
```

Windows (PowerShell 7; a junction needs no administrator rights):

```powershell
git clone https://github.com/MTRCio/wp2next.git "$HOME\wp2next-src"
New-Item -ItemType Directory -Force "$HOME\.claude\skills", "$HOME\.agents\skills" | Out-Null
New-Item -ItemType Junction -Path "$HOME\.claude\skills\wp2next" -Target "$HOME\wp2next-src\skills\wp2next"
New-Item -ItemType Junction -Path "$HOME\.agents\skills\wp2next" -Target "$HOME\wp2next-src\skills\wp2next"
```

Link or copy the `skills/wp2next` folder, never the whole repo: Claude Code (in the app or a
terminal) would load the repo root as a second plugin. Use one install method only; `wp2next doctor`
warns about duplicates.

### Updating

Run `wp2next update`. It finds how you installed wp2next, shows what changed and updates it the same
way. Sites built with an older version are brought up to date separately, on a branch, with
`wp2next upgrade`. Claude Code plugins from third-party marketplaces don't update automatically
unless you turn that on (checked 2026-12, [source](https://code.claude.com/docs/en/discover-plugins)).
Details: [docs/guides/updating.md](docs/guides/updating.md).

## Quick start

1. Get the WordPress site running in [Local](https://localwp.com/)
   ([guide](docs/guides/wordpress-into-local.md)).
2. In your agent, run `wp2next init` to save your defaults and pick companion skills. It runs
   `wp2next doctor` at the end; fix anything it marks FAIL.
3. In the folder where the new repo should live, run `wp2next migrate mysite.local`. It interviews
   you, shows every name it derived, and waits for your yes before it changes anything.
4. Before launch, run `wp2next seo parity` and `wp2next compliance`. When the client takes over, run
   `wp2next handoff`.
5. Check progress at any time with `wp2next status`.

## Guides

The docs have two tracks with the same facts at different depths. Index: [docs/README.md](docs/README.md).

**Move my site** (site owners, plain language, no coding): start at
[docs/start/README.md](docs/start/README.md).

| Step | |
|---|---|
| 1. [Pick your AI tool](docs/start/1-pick-your-ai-tool.md) | The Claude desktop app (recommended), Claude Code in a terminal, Codex or Cursor, and the plan you need |
| 2. [Install wp2next](docs/start/2-install-wp2next.md) | The basic tools on a Mac or Windows PC, then wp2next itself |
| 3. [Create accounts](docs/start/3-create-accounts.md) | GitHub, Vercel, Sanity and form email, and who should own them |
| 4. [Copy your WordPress site](docs/start/4-copy-your-wordpress-site.md) | A copy in Local (or the REST fallback) |
| 5. [Save your settings (init)](docs/start/5-run-init.md) | Save your defaults once |
| 6. [Rebuild your site (migrate)](docs/start/6-run-migrate.md) | The rebuild, and what to approve at each pause |
| 7. [Go live](docs/start/7-go-live.md) | Search checks, then switching the domain without breaking email, and how to undo it |
| [Optional extras](docs/start/optional/README.md) | Analytics, consent banner, forms to a CRM, a new design, compliance scan and more |
| [If it stops](docs/start/if-it-stops.md) | What to do when something goes wrong |

**Run migrations** (freelancers, agencies, developers): [quick start](docs/guides/quick-start.md),
[concepts](docs/guides/concepts.md), and the [guides index](docs/guides/README.md).

| Guide | For |
|---|---|
| [AI environments](docs/guides/ai-environments.md) | The Claude desktop app, Claude Code, Codex, Cursor and others: install, plans, how to call sub-commands |
| [Windows](docs/guides/windows.md) | Native Windows setup (recommended) and the WSL2 path for agencies; what works where |
| [Accounts and plans](docs/guides/accounts-and-plans.md) | GitHub, Vercel, Sanity, Resend, HubSpot and monday.com: which plan, and who should own what |
| [MCP servers and CLIs](docs/guides/mcp-and-cli.md) | Vercel, Sanity, GitHub and Resend tools, form keys, Lighthouse: install, log in, verify |
| [Companion skills](docs/guides/companion-skills.md) | Impeccable, Sanity, Vercel, Next.js and Playwright skills: which to install, and when wp2next uses them |
| [Secrets](docs/guides/secrets.md) | Choosing and setting up a password manager or secret store |
| [Forms, email and CRM](docs/guides/forms-and-crm.md) | Resend (domain, DNS, key), HubSpot service keys, monday.com tokens and IDs, testing, handoff |
| [Content](docs/guides/content.md) | Content audit, voice guide, rewrites as Sanity drafts, the Humanizer companion |
| [Tracking and search](docs/guides/tracking-and-search.md) | Analytics, tag manager, Search Console, extra tags, consent |
| [Google tracking setup](docs/guides/google-tracking-setup.md) | GA4, Tag Manager (importing wp2next's container), Search Console, Consent Mode, Bing, step by step |
| [SEO and AI search](docs/guides/seo.md) | Keeping rankings through the move: seo parity, audit, aeo, AI-crawler policy |
| [WordPress into Local](docs/guides/wordpress-into-local.md) | Getting a copy of the site onto your computer |
| [Facelift](docs/guides/facelift.md) | When to choose a new design over parity, and how it runs |
| [Compliance](docs/guides/compliance.md) | What the gap scan checks, how to read the report, its limits |
| [DNS cutover](docs/guides/dns-cutover.md) | Pointing the domain at Vercel: records, email continuity, SSL, timing, checks and rollback |
| [Handoff](docs/guides/handoff.md) | Transferring accounts and access to the client |
| [Updating](docs/guides/updating.md) | Updating wp2next, and upgrading sites built with an older version |
| [Troubleshooting](docs/guides/troubleshooting.md) | Common problems in plain language |

**Reference:** [all 22 commands](docs/reference/commands/README.md), one page each;
[config files](docs/reference/config.md); [environment variables](docs/reference/environment-variables.md);
[scripts](docs/reference/scripts.md).

**Also:** [Glossary](docs/glossary.md) (every term, in plain words) · [FAQ](docs/faq.md) (costs, time,
rankings, ownership, what isn't supported yet) · [Contributing](CONTRIBUTING.md) (reporting problems,
sharing playbooks, sending changes).

## Requirements

- **Node.js 24**, installed by number: Node.js 26 became the active LTS on 2026-10-28, so an
  installer's "LTS" choice now gives 26 (checked 2026-12,
  [nodejs.org](https://nodejs.org/en/about/previous-releases)). On macOS and Linux use a version
  manager such as [fnm](https://github.com/Schniz/fnm) or [nvm](https://github.com/nvm-sh/nvm) that
  reads the project's `.nvmrc`; avoid Homebrew's `node@24`, which is keg-only and not on your PATH
  ([toolchain](docs/guides/quick-start.md#toolchain)). On Windows use
  `winget install --id OpenJS.NodeJS.24 -e`, or fnm ([Windows](docs/guides/windows.md#4-nodejs-24)).
  Node 24 is the toolchain baseline: every project wp2next builds pins it (`.nvmrc`, and `engines`
  in the root and `apps/web` `package.json`), and every tool it runs (Next.js 16, the Sanity CLI,
  `npx skills`) runs on it.
- **pnpm 11.10.0**, installed with `npm install -g pnpm@11.10.0` (not Corepack). Projects pin that
  exact version in `packageManager`. Python 3.9+ (on Windows, from python.org's Python install
  manager; the agent runs the first of `python3`, `python` or `py -3` that works), and Git (Git for
  Windows on Windows).
- **Google Chrome or Chromium** for Lighthouse and the screenshot tools (Playwright's Chromium works).
- **CLIs:** GitHub (`gh`), Vercel (`vercel`); the Sanity CLI needs no install (`npx sanity@latest`
  outside a project, the Studio's own copy inside one).
  `wp2next doctor` checks all of these.
- **Accounts:** GitHub, Vercel and Sanity. A business site needs a paid Vercel plan, because the free
  Hobby plan is for personal, non-commercial use (checked 2026-12,
  [Vercel terms](https://vercel.com/docs/plans/hobby)). See
  [accounts and plans](docs/guides/accounts-and-plans.md).
- **The WordPress site in [Local](https://localwp.com/).** Sites with no local copy can use a
  REST-only path (`skills/wp2next/references/playbooks/block-themes-rest.md`).
- **A secret store of your choice:** 1Password, Bitwarden, Keeper, Doppler, Infisical, macOS
  Keychain, Vercel environment variables, or a plain gitignored `.env` ([guide](docs/guides/secrets.md)).
- **Somewhere for form submissions to go:** a [Resend](https://resend.com) account (recommended; the
  free plan is enough for most contact forms, checked 2026-12, [pricing](https://resend.com/pricing)),
  optionally HubSpot or monday.com as a CRM copy, or any webhook endpoint
  ([guide](docs/guides/forms-and-crm.md)).
- **For `compliance`:** Playwright with Chromium and `@axe-core/playwright`, added to the project
  when needed.
- **Platform:** macOS and Windows, natively. Most people run wp2next in the Claude desktop app on
  either. The helper scripts are Python and Node.js, so the same commands work in PowerShell 7, Git
  Bash, macOS and Linux. Windows 11 is recommended: Playwright, which the screenshot, parity and
  compliance checks use, doesn't support Windows 10 natively (checked 2026-12,
  [Playwright](https://playwright.dev/docs/intro)). Claude Code has no sandbox on native Windows, so
  approvals are the safeguard there. WSL2 is a documented advanced path for agencies
  ([Windows guide](docs/guides/windows.md)). Linux works with the same commands as macOS. wp2next is
  developed on macOS; the Windows path is newer and hasn't been through a full real migration yet.

### Optional: Impeccable

[Impeccable](https://impeccable.style) is a companion skill, and wp2next's design and quality work
leans on it more than on any other. It is a design skill for coding agents created by
[Paul Bakaus](https://www.paulbakaus.com), licensed Apache-2.0
([repo](https://github.com/pbakaus/impeccable), [docs](https://impeccable.style/docs/)). It started
from Anthropic's [frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design)
skill. It is an independent project, not made by or affiliated with MTRC or wp2next. Install it with
`npx impeccable install` (inside a repo, `pnpm dlx impeccable install`).

Where wp2next uses it:

- `critique` runs Impeccable's critique on the side and writes a report; no code changes.
- `audit` runs its audit (accessibility, performance, theming, responsive, anti-patterns) plus its
  deterministic detector as a cheap gate; no code changes.
- `polish` runs its polish on a separate branch and returns a diff for you to review.
- `facelift` is built on it end to end: `init` (`PRODUCT.md`), `document` (`DESIGN.md`), critique
  and audit, an optional `shape`, the redesign, then polish, harden, adapt and optimize.
- `migrate` phase 10 (mobile and quality) runs critique and audit on the side, unless
  `quality.useImpeccable` is false.
- `doctor` detects it, checks its version, prints the install command for your AI tool, and mentions
  its telemetry and design hook. The `init` interview asks whether to use it.
- It writes `PRODUCT.md`, `DESIGN.md` (`apps/web/DESIGN.md` in a wp2next project) and `.impeccable/`
  files; wp2next adds `.impeccable/reports/`.

It is optional: each of these commands has a built-in fallback checklist, and wp2next's own process
rules (tokens only, no inline styles, shared components, approval for any pixel-parity departure)
win over its suggestions. Its telemetry is on by default and anonymous (which design directions were
shown and picked); turn it off with `npx impeccable telemetry off` or `DO_NOT_TRACK=1`. Its installer
also offers a design hook that runs the detector after UI edits (checked 2026-12,
[docs](https://impeccable.style/docs/)). More:
[companion skills](docs/guides/companion-skills.md#impeccable-design-reviews-and-redesigns) and the
[facelift guide](docs/guides/facelift.md).

## Layout

```
skills/wp2next/
  SKILL.md                 router: sub-commands, config, safety and process rules, phase map
  CHANGELOG.md             release notes and migration notes (authoritative for versions)
  references/
    commands/<cmd>.md      full instructions for each sub-command
    interview.md           every interview question and its recommended answer
    config.md              config schema (+ config.example.json)
    companions.md          companion skills: source, install per agent, when they're used, parity gate
    playbooks/             per-builder playbooks (index.md maps detection signals to a playbook)
    process-rules.md       styling and component rules copied into each project
    CLAUDE.template.md     template for the new project's CLAUDE.md
    infra.md, secrets.md   Sanity, GitHub, Vercel, webhook and secret-store recipes
    analytics*.md, tracking.md, gtm-container.py   analytics wiring and GTM import file
    gotchas.md             general lessons from real migrations
    brand.md, brand/       brand package, /brand/ and /components/ route templates, sign-off
    content.md             content audit checks, voice template, Sanity draft recipe
    forms/, forms.md       /api/contact and the forms adapters (Resend, HubSpot, monday.com, webhook)
    *.ts / *.py / *.mjs    scripts copied into the new project (export, capture, parity, seed)
  scripts/
    config.py              reads and writes your defaults and the project's wp2next.json
    secrets.py             one interface to whichever secret store you use (secrets.sh: old wrapper)
    fsutil.py              cross-platform file helpers: copy-tree, replace, image-size, random-hex, open, which
    selftest.py            checks the scripts work on this computer (used by doctor)
    version.py             installed and latest version, install method
    lighthouse.mjs         Lighthouse runs, WordPress vs new site
    status-dashboard.py    the one-page status dashboard
    scrub-check.py         keeps private details out of feedback, reports and contributions
    report.py              completion check and anonymous payload behind `report`
    compliance-scan.mjs    the browser scan behind `compliance`
    seo-scan.mjs           head tags, structured data, H1 and alt text per URL, WordPress vs new site
    redirect-audit.mjs     follows redirects hop by hop: chains, loops, 404s
    content-audit.mjs      content audit and fact check behind `content`
commands/                  Claude Code plugin shortcuts (/wp2next:<command>)
docs/                      the docs above: start/ (site owners), guides/, reference/, glossary, FAQ
apps/web/                  the project website (wp2next.mtrc.io): renders docs/ as pages and hosts the
                           completed-migration counter (/api/report, /api/count); see apps/web/README.md
```

Settings live in two files, and neither ever holds a secret: your defaults in
`~/.config/wp2next/config.json`, and each site's settings in `wp2next.json` in its repo.

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Everyone taking part
follows the [code of conduct](CODE_OF_CONDUCT.md). Found a security problem? Report it privately as
[SECURITY.md](SECURITY.md) describes, not in a public issue. The easiest ways in:

- `wp2next feedback` drafts an issue for you, with private details removed, and posts it only if you
  say yes.
- `wp2next contribute` turns what a migration taught you about a page builder or theme into a
  playbook under `skills/wp2next/references/playbooks/`, checks it for client names, domains and IDs,
  and opens a pull request if you agree.
- `wp2next report` counts a finished migration on the project's public counter, if you want it to.
  It is never automatic; the anonymous version holds no client details.

Maintainers: [docs/guides/maintainers.md](docs/guides/maintainers.md) covers the migration counter, verifying
reports and the showcase.

Keep `SKILL.md` under 450 lines; put detail in `references/`. Facts that change, such as prices, plan
limits and version requirements, get a "(checked YYYY-MM)" note and a source link in the guides.

## Acknowledgments

- **[Impeccable](#optional-impeccable)** by Paul Bakaus: wp2next's design and quality commands run
  on it, and the wp2next website was designed and reviewed with it.
- **The stack wp2next builds on:** [Next.js](https://nextjs.org), [React](https://react.dev),
  [Tailwind CSS](https://tailwindcss.com), [Sanity](https://www.sanity.io),
  [Vercel](https://vercel.com), [Playwright](https://playwright.dev),
  [Lighthouse](https://github.com/GoogleChrome/lighthouse), axe-core
  ([`@axe-core/playwright`](https://github.com/dequelabs/axe-core-npm)), [Resend](https://resend.com)
  and [Local](https://localwp.com/).
- **Companion skills** from Sanity, Vercel, Microsoft (Playwright), the Next.js team and Resend, plus
  [Humanizer](https://github.com/blader/humanizer) (MIT), and the cross-agent installer
  [`skills`](https://github.com/vercel-labs/skills). Details:
  [companion skills](docs/guides/companion-skills.md).

Each project keeps its own license and trademarks; naming them here implies no endorsement.

## License

[MIT](LICENSE), copyright MTRC LLC. Impeccable, if you install it, is licensed separately under Apache-2.0.

WordPress is a trademark of the WordPress Foundation. wp2next is an independent open-source project and
isn't affiliated with or endorsed by the WordPress Foundation, Automattic or Vercel.

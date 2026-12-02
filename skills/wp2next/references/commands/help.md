# wp2next help

Print the text below (filled in), then stop. No edits, no checks beyond the config and version lines.
`help <cmd>` prints only that command's row plus its first section from `references/commands/<cmd>.md`.

Every line works in bash and PowerShell:

```bash
$PY "$SKILL/scripts/config.py" path                  # user config location
$PY "$SKILL/scripts/config.py" path --project        # fails with no wp2next.json here: say "(no wp2next.json here)"
$PY "$SKILL/scripts/version.py" check --offline --text   # installed wp2next version (no network)
```

---

**wp2next <version>** moves a WordPress site to Next.js 16 + Sanity on Vercel. Commands:

**Set up**

| Command | What it does | Changes code? |
|---|---|---|
| `init` | Asks about your accounts, plans and preferences once, offers helpful companion skills, and saves your answers as defaults | No (writes your settings) |
| `doctor` | Checks your tools, logins, connections, companion skills and wp2next version, and tells you how to fix anything missing | No |

**Build the site**

| Command | What it does | Changes code? |
|---|---|---|
| `migrate [site]` | Runs the whole move, in 12 checkpointed phases (asks before creating any account resource) | Yes |
| `status [--dashboard]` | Shows which phase a migration is in and what's next; `--dashboard` makes a one-page HTML overview | No (the dashboard file only) |
| `tracking` | Rebuilds the analytics setup checklist (and the Google Tag Manager import file, if you use GTM) | `docs/analytics/` and `wp2next.json` → `tracking` |
| `seo [parity\|audit\|aeo\|fix] [url\|all]` | Search checks. `parity` compares titles, descriptions, canonicals, structured data and the sitemap between WordPress and the new site (a launch gate); `audit` and `aeo` review search and AI-search readiness; `fix` applies the fixes you approve | Only `fix` (after your OK) |
| `content [audit\|voice\|refresh\|alt\|meta\|faq] [page\|all]` | Finds stale or thin copy, writes a voice guide, drafts rewrites, alt text, meta and FAQ blocks. Everything goes into Sanity as drafts for you to review; nothing is published | Sanity drafts and `docs/content/` only |
| `compliance [url\|all]` | Scans for gaps in privacy and cookie pages, consent banner, accessibility, form consent and security headers → report in `.compliance/reports/`. Not legal advice | No |
| `handoff` | Walks you through transferring every account to the client and writes `HANDOFF.md` (asks before each step) | `HANDOFF.md` and `wp2next.json` |

**Design and quality**

| Command | What it does | Changes code? |
|---|---|---|
| `critique [page]` | Design and UX review (needs impeccable) → report | No |
| `audit [page]` | Accessibility, performance and responsive checks → report | No |
| `polish [page]` | Final design fixes on a separate branch for you to review | Yes, on a branch |
| `facelift [page]` | New look, same content, pages, links, forms and tracking | Yes |
| `optimize [all\|ia\|redirects\|structure\|area]` | Runs companion review skills (performance, accessibility, SEO) with Lighthouse before and after. `ia` reviews the site structure and navigation, `redirects` checks old URLs and redirect chains, `structure` proposes turning repeated content (team, locations, services, FAQs) into proper Sanity documents. Before you sign off parity it only reports, or applies fixes that don't change the look | Yes, safe fixes; design and URL changes only with your OK |

**Keep wp2next up to date**

| Command | What it does | Changes code? |
|---|---|---|
| `update` | Updates wp2next itself, the way you installed it, and shows what changed | No (updates the skill, after your yes) |
| `upgrade` | Brings a site built with an older wp2next up to date, on a separate branch, and re-checks that it still looks the same | Yes, on a branch |
| `changelog [installed\|latest\|<version>\|since <version>]` | Shows what changed between versions | No |
| `uninstall` | Removes wp2next; asks separately about your saved settings; never touches your sites | No (removes the skill, after your yes) |

**Give back**

| Command | What it does | Changes code? |
|---|---|---|
| `report` | Counts your finished migration on the wp2next website, if you want: checks the site is really done, shows you the exact anonymous text, and sends it only if you say yes. Listing the site by name needs the client's permission | No (saves your answer in `wp2next.json`) |
| `feedback [bug\|idea\|lesson]` | Drafts a GitHub issue with no private details; posts it only if you say yes | No |
| `contribute` | Turns what you learned on this site into a shareable playbook and, if you agree, a pull request | No (works in a copy of wp2next) |
| `help` | This list | No |

How to call it:

| Tool | How you installed wp2next | Example |
|---|---|---|
| Claude desktop app (Code tab) | Plugin (added under **Customize → Plugins**, or with `claude plugin install wp2next@mtrc` in a terminal) | Type `/` in the prompt box and pick `/wp2next:doctor` (each command has its own entry), or `/wp2next:wp2next doctor` |
| Claude desktop app (Code tab) | Skills CLI, git clone or copied folder | `/wp2next doctor` |
| Claude Code in a terminal | Plugin (`/plugin install wp2next@mtrc`) | `/wp2next:doctor`, or `/wp2next:wp2next doctor` |
| Claude Code in a terminal | Skills CLI, git clone or copied folder | `/wp2next doctor` |
| Codex | Any | `$wp2next doctor` (or pick it from `/skills`) |
| Cursor | Any | `/wp2next doctor` |
| Any agent | Any | "wp2next doctor", or just describe it: "move mysite.local to Next.js" |

Plugin installs put every command under the plugin's name: type `/wp2next:` and pick from the list.
Don't rely on plain `/wp2next` with a plugin install.

New here? Run `init`, then `doctor`, then `migrate <your Local site>`. Before launch, run
`seo parity` and `compliance`; when the site is live and the client takes over, run `handoff`. Now
and then, run `update`.

Internal pages on every built site (never linked, never indexed): `/brand/` (brand guide) and
`/components/` (component library). Both are on in development and previews and off in production
unless `WP2NEXT_BRAND_ROUTE` / `WP2NEXT_COMPONENTS_ROUTE` is set to `on`.

Settings (no passwords or keys are ever stored in these):
- Your defaults: `<user config path>`. Change with `wp2next init`, or
  `<python> "<skill>/scripts/config.py" set <key> <value>` (`python3` on macOS/Linux, `py -3` on Windows).
- This site: `<wp2next.json path, or "none here">`. Site values override your defaults.
- Passwords and keys live in your password manager or secret store (`<secrets.backend>`).

Guides: https://github.com/MTRCio/wp2next/tree/main/docs
- Move my site, step by step: docs/start/README.md · Quick start: docs/guides/quick-start.md
- Every command: docs/reference/commands/README.md · Config keys: docs/reference/config.md
- Terms: docs/glossary.md · Questions: docs/faq.md
- Your AI tool: docs/guides/ai-environments.md · Windows: docs/guides/windows.md · Companion skills: docs/guides/companion-skills.md
- MCP servers and CLIs: docs/guides/mcp-and-cli.md
- Which accounts and plans: docs/guides/accounts-and-plans.md
- Secrets: docs/guides/secrets.md · Tracking: docs/guides/tracking-and-search.md
- Forms, email and CRM (Resend, HubSpot, monday.com): docs/guides/forms-and-crm.md
- Content: docs/guides/content.md
- SEO and AI search: docs/guides/seo.md
- Getting WordPress into Local: docs/guides/wordpress-into-local.md
- Facelift: docs/guides/facelift.md · Compliance: docs/guides/compliance.md · Handoff: docs/guides/handoff.md
- Updating wp2next and older sites: docs/guides/updating.md
- Problems: docs/guides/troubleshooting.md · Contributing: CONTRIBUTING.md

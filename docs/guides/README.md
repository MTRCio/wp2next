# Guides: running migrations

For freelancers, agencies and developers who move WordPress sites with wp2next, often more than one.
These pages assume you are comfortable with a terminal, Git and an AI coding agent. Moving your own
site for the first time? The plain-language track is [Move my site](../start/README.md).

## Start here

- [Quick start](quick-start.md): toolchain, install, `init` defaults, `migrate`, launch gates, `handoff`.
- [Concepts](concepts.md): phases and checkpoints, modes, the parity gate, the two config files,
  secrets, companion skills, playbooks, where reports go.

## Setup

| Guide | What it covers |
|---|---|
| [AI environments](ai-environments.md) | The Claude desktop app (recommended), Claude Code in a terminal, Codex, Cursor and others: plans, skill folders, installing wp2next, typing commands, MCP |
| [Windows](windows.md) | Native Windows setup (recommended), the WSL2 path for agencies, what works where, Windows troubleshooting |
| [Accounts and plans](accounts-and-plans.md) | GitHub, Vercel, Sanity and form services: who should own them and which plan |
| [MCP servers and CLIs](mcp-and-cli.md) | `gh`, `vercel`, `sanity` logins and optional MCP connections |
| [Secrets](secrets.md) | Picking and setting up a secret store; how wp2next uses it |
| [Getting WordPress into Local](wordpress-into-local.md) | Every way to get a local copy, plus the REST fallback |
| [Companion skills](companion-skills.md) | Optional skills from Sanity, Vercel, Next.js and others, and when wp2next uses them |

## During and after a build

| Guide | What it covers |
|---|---|
| [Forms, email and CRM](forms-and-crm.md) | Resend, HubSpot, monday.com and webhook destinations |
| [Tracking and search](tracking-and-search.md) | Analytics, Tag Manager, consent banners, Search Console |
| [Google tracking setup](google-tracking-setup.md) | GA4, Tag Manager and the wp2next container import, Search Console, Consent Mode, Bing, step by step with click paths |
| [SEO and AI search](seo.md) | Parity check before launch, audit and AI search after |
| [Content](content.md) | Content audit, voice guide, rewrites as Sanity drafts |
| [Compliance](compliance.md) | Privacy, consent, accessibility and form-consent scans (not legal advice) |
| [Facelift](facelift.md) | New design, same content, pages and URLs |
| [DNS cutover](dns-cutover.md) | Pointing the domain at Vercel without breaking email: records, SSL, Cloudflare, timing, checks, rollback |
| [Handing the site over](handoff.md) | Transferring every account to the client; counting the finished migration |

## Upkeep

| Guide | What it covers |
|---|---|
| [Updating](updating.md) | Updating the skill, upgrading sites built with an older version, uninstalling |
| [Troubleshooting](troubleshooting.md) | The problems people hit most, and their fixes |
| [Maintainers](maintainers.md) | For maintainers of the wp2next repo: the migration counter |

## Reference

- [Commands](../reference/commands/README.md): all 22 sub-commands, one page each.
- [Config](../reference/config.md): every key in the user config and `wp2next.json`.
- [Environment variables](../reference/environment-variables.md): every variable a wp2next site uses.
- [Scripts](../reference/scripts.md): the skill's helper scripts.
- [Glossary](../glossary.md) and [FAQ](../faq.md).

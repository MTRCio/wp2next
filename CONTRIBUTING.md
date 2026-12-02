# Contributing to wp2next

wp2next gets better every time someone migrates a site and writes down what surprised them. You
don't need to write code to help. Thank you for taking the time.

wp2next is an MTRC open-source project under the MIT license. By contributing you agree that your
contribution is released under the same license (see [LICENSE](LICENSE)). Everyone taking part
follows the [code of conduct](CODE_OF_CONDUCT.md). Security problems go through
[SECURITY.md](SECURITY.md), never a public issue.

## The one rule: no client information

Everything in this repository and its issues is public. Never include anything that identifies a
client or a site:

- domains, URLs, site or business names, people's names, addresses
- project codes, Local site names, GitHub/Vercel/Sanity project names or IDs, Studio hosts
- analytics and ad IDs (GTM, GA4, Google Ads, Meta and so on), consent-platform IDs
- emails, phone numbers, IP addresses, full file paths (`/Users/<name>/…`)
- copy or screenshots from the client's site
- keys, tokens and passwords, even expired ones

Use placeholders instead: `{DOMAIN}`, `{LOCAL_SLUG}`, `{code}`, `{DISPLAY_NAME}`, `GTM-XXXXXXX`,
`you@example.com`. The full list is in `skills/wp2next/SKILL.md` §7.

`skills/wp2next/scripts/scrub-check.py` checks text for these things. It needs only Python 3.9+:

```bash
# Inside a migrated project: also checks that project's own values from wp2next.json
python3 <path-to-wp2next>/skills/wp2next/scripts/scrub-check.py my-notes.md --project wp2next.json \
  --extra "Client Name" --extra "Owner Name"

# On a change to this repo
python3 skills/wp2next/scripts/scrub-check.py docs/some-page.md --no-project
```

Exit code 0 means nothing was found; 1 means findings (values are masked in the output). It is a
safety net, not proof: read your text once more yourself.

If you post something identifying by mistake, edit it out straight away and tell us in the issue or
pull request so we can remove the edit history. If it was a key or token, rotate it first.

## Ways to help

### Report a bug or suggest an idea

The easiest route is from your AI tool, inside the project you were working on:

```
wp2next feedback bug        # or: idea, lesson
```

It drafts the issue with generic details (wp2next version, AI tool, OS, phase, mode, builder type),
runs the scrub check, shows you the text, and only posts it with `gh` if you say yes. Without the
GitHub CLI it gives you the text to paste at
[github.com/MTRCio/wp2next/issues/new/choose](https://github.com/MTRCio/wp2next/issues/new/choose).

You can also open an issue there directly. The forms ask only for generic details.

### Count a finished migration

When a migration is live, `wp2next report` (offered once at the end of phase 12) adds it to the
public counter, anonymously unless the client agrees to be listed in the showcase. It shows you the
text and sends only after your yes. How maintainers verify and count these reports:
[docs/guides/maintainers.md](docs/guides/maintainers.md).

### Share what a builder or theme taught you (playbooks)

Playbooks live in `skills/wp2next/references/playbooks/`. Each one covers a way of building a
WordPress site (Gutenberg, a page builder, a theme type): how to detect it, where its content lives,
how to export and convert it, and the layout traps it causes. Several are **stubs** with detection
signals only: Elementor, Divi, WPBakery, Beaver Builder, Bricks, Oxygen and Avada. If you've
migrated one of those, your notes are exactly what's missing.

From your AI tool, inside the migrated project:

```
wp2next contribute
```

It turns your notes (`.wp2next/notes/`) into a playbook from `_template.md`, runs the scrub check
against your project's values, shows you the diff, and with your yes at each step forks the repo,
commits to a `playbook/<slug>` branch and opens a pull request. Without the GitHub CLI it leaves the
file in `.wp2next/contrib/` and tells you how to submit it in the browser.

By hand: copy `_template.md` to `<slug>.md`, fill every section, add a row to `index.md`, run the
scrub check and open a pull request.

What makes a good playbook:

- One lesson per bullet: what you saw, why it happened, what fixed it.
- Versions in **Evidence**: builder, theme, WordPress and wp2next.
- Anything you didn't check yourself is marked **UNVERIFIED**.
- Short. The next person reads it in the middle of a migration.

### Change the skill, scripts or docs

1. Check [what is open to contributions](#whats-open-to-contributions). Open an issue first for
   anything bigger than a fix, so we can agree on the approach.
2. Fork, then branch from `main`: `fix/<topic>`, `docs/<topic>` or `playbook/<slug>`.
3. Make the change. Keep to the conventions below.
4. Test it (see below) and fill in the pull request template.

Set up your copy once. The repo uses **Node 24** (from `.nvmrc`) and **pnpm 11.10.0** (pinned in
`package.json` `packageManager`):

```bash
fnm use                         # or: nvm use. Both read .nvmrc (24)
npm install -g pnpm@11.10.0     # not Corepack
pnpm install                    # the project website in apps/web
```

Conventions:

- **Toolchain.** Commit only `pnpm-lock.yaml` (CI installs with `pnpm install --frozen-lockfile`).
  Run scripts with `pnpm --filter <package> <script>` from the root, not `cd`, and one-off tools with
  `pnpm dlx <tool>`, not `npx`, inside the repo. If pnpm reports ignored build scripts
  (`ERR_PNPM_IGNORED_BUILDS`), add the package under `allowBuilds` in `pnpm-workspace.yaml` with a
  comment saying why. Shared third-party versions go in the workspace `catalog:`. No hoisting
  settings; declare every import in the package that uses it.
- **Agent-agnostic.** Instructions must work in the Claude desktop app (the tool most users run),
  Claude Code in a terminal, Codex, Cursor and other tools. Write commands with absolute paths or
  `$SKILL`, and don't rely on one tool's features without a fallback.
- **Shell-neutral.** Instructions must work on macOS, Linux and native Windows (PowerShell 7). Prefer
  one form that runs everywhere (`$PY "$SKILL/scripts/…"`, `pnpm`, `git`, `gh`, `vercel`); use
  `fsutil.py` instead of `rsync`, `sed -i`, `sips` or `openssl rand`. Where a shell construct can't be
  avoided, give a bash and a PowerShell variant, and never `&&` in a PowerShell one. In `docs/`, use
  `<!-- os -->` blocks ([CONVENTIONS.md](docs/CONVENTIONS.md#1a-operating-system-specific-steps)).
- **`SKILL.md` is a router.** Keep it under about 450 lines. Each sub-command's instructions live in
  `skills/wp2next/references/commands/<cmd>.md`.
- **Scripts:** Python uses the standard library only (3.9+). Node scripts add no new dependencies
  unless the project being built already has them. Scripts never print secret values.
- **Safety rules** in `SKILL.md` §5 apply to every change: confirm before creating anything outside
  the repo, never print secrets, never touch personal-data tables, WordPress stays read-only.
- **Human docs** in `docs/` are plain language for non-experts, in two tracks: `docs/start/` for site
  owners and `docs/guides/` for people who run migrations, plus `docs/reference/`,
  `docs/glossary.md` and `docs/faq.md`. Follow [docs/CONVENTIONS.md](docs/CONVENTIONS.md) (tool
  blocks, step markers, glossary format, callouts). Facts that change (prices, plan limits, URLs,
  versions) carry "(checked YYYY-MM)" and a link to the source.
- **Language: en-US.** The project's own text (docs, the skill, the website, code comments, UI labels,
  identifiers and token names) uses US spelling: color, behavior, license, center, organize, gray,
  canceled, labeled. `node scripts/check-us-english.mjs` enforces it and runs in `pnpm lint` (root
  and `apps/web`). Exceptions are exact phrases in `scripts/us-english-allow.txt`, each with a reason
  (an official proper name, quoted vendor text, a third-party identifier). This rule is for wp2next
  itself, not for the sites it builds: a client's site keeps the client's own spelling.
- **Versions:** user-visible changes get an entry under "Unreleased" in
  `skills/wp2next/CHANGELOG.md` (Keep a Changelog format). If you change config keys or a reference
  script that gets copied into projects, add it to that release's "Migration notes". Maintainers bump
  versions when releasing (see `RELEASING.md`).

## How changes get in

Every change reaches `main` through a pull request, maintainers' own changes included. `main` is
what users install and what the website deploys from, so it only moves when a pull request has:

- passed CI (see [Testing](#testing)), and
- an approving review from an MTRC maintainer. Changes to the paths in
  [`.github/CODEOWNERS`](.github/CODEOWNERS) also ask the project lead for a review.

Maintainers review when they can; there is no fixed response time. A pull request that skips the
template, mixes unrelated changes or hasn't been tested may be closed with a note on what to fix.

### What's open to contributions

| Area | How to contribute |
|---|---|
| Playbooks (`skills/wp2next/references/playbooks/`) | Pull request, ideally from `wp2next contribute` |
| Fixes to docs, the skill's instructions and scripts | Pull request |
| New sub-commands, config keys, providers, website features | Open an issue first and agree the approach, then a pull request |
| Legal text (`apps/web/content/legal/`) | Maintainers only. Open an issue if something is wrong |
| Brand and site design (`packages/brand/`, `apps/web` components, styles, `DESIGN.md`) | Maintainers only. Copy fixes in `docs/` stay open. Open an issue for anything else |
| Prices, plan recommendations and claims about the project | Maintainers only. Open an issue with a link to the source |
| Releases and CI (versions, release headings in the changelog, `RELEASING.md`, `.github/`, `.claude-plugin/`) | Maintainers only |

Pull requests from outside MTRC that change a maintainers-only area are closed with a pointer to
open an issue instead. That isn't a judgment on the idea: these areas carry legal, brand or
pricing commitments that MTRC has to stand behind.

### AI-assisted contributions

You're welcome to use an AI tool, and `wp2next contribute` drafts playbook pull requests with one.
The person who opens the pull request is responsible for it, though. In the pull request template:

- say which AI tool helped, if any;
- confirm you have read every line of the diff and that it says what you meant;
- confirm you ran the checks that apply.

We review the change, not the tool. A pull request that reads as unreviewed AI output (invented
facts, made-up commands or links, changes nobody asked for) is closed.

## Testing

Every pull request, and every push to `main`, runs CI (`.github/workflows/ci.yml`) on Ubuntu with
Node from `.nvmrc`, pnpm 11.10.0 and Python 3.12:

```bash
pnpm install --frozen-lockfile
pnpm lint                                         # en-US spelling, ESLint, style and DESIGN.md checks
pnpm --filter ./apps/web typecheck
pnpm --filter ./apps/web build
python3 skills/wp2next/scripts/selftest.py        # the skill's scripts work
python3 skills/wp2next/scripts/scrub-check.py .   # no private details anywhere in the repo
```

Run the same commands locally before you open a pull request. There is no single test runner for the
skill itself yet, so also run what applies to your change:

```bash
python3 skills/wp2next/scripts/scrub-check.py --self-test          # scrub check detectors
python3 skills/wp2next/scripts/config.py validate                  # config schema still loads
python3 skills/wp2next/scripts/version.py release-check            # versions agree (release changes)
node scripts/check-us-english.mjs                                  # en-US spelling (also in pnpm lint)
pnpm install --frozen-lockfile && pnpm build                       # website changes (apps/web)
```

For scripts, run them in a temporary folder against a throwaway project, never against a client's
site or live accounts. For instruction changes, try the sub-command in at least one AI tool and say
which in the pull request.

## Security problems

Don't open a public issue with details of a security problem. Follow [SECURITY.md](SECURITY.md):
use **Report a vulnerability** on the repository's Security tab, or email
[legal@mtrc.io](mailto:legal@mtrc.io) if that button isn't there.

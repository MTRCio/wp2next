# Releasing wp2next

This is for maintainers. Users update with `wp2next update` (see
`skills/wp2next/references/commands/update.md`).

## How users receive a release

Each install method sees a different thing, so a release has to satisfy all of them:

| Install method | What it compares | When users get your change |
|---|---|---|
| Claude Code plugin (`wp2next@mtrc`) | `version` in `.claude-plugin/plugin.json` | **Only when that version changes.** Commits without a version bump never reach plugin users; the CLI says "already at the latest version". Auto-update is off by default for third-party marketplaces. |
| Skills CLI (`npx skills update`) | The git tree hash of `skills/wp2next` on the default branch | **On every commit to `main`** that touches the skill folder, released or not. |
| Git clone (`git pull --ff-only`) | Commits | Whenever the user pulls `main`. |
| Hand copy | Nothing | Only when the user re-copies (`wp2next update` does it for them). |

Sources (checked 2026-12):
- https://code.claude.com/docs/en/plugins-reference (version resolution)
- https://code.claude.com/docs/en/discover-plugins (auto-update defaults)
- https://github.com/vercel-labs/skills (tree-hash updates)

Consequences:
- **Keep `main` releasable.** Skills CLI and git users run whatever is on `main`. Do work on
  branches and merge when it is ready to ship.
- **Every user-visible change on `main` needs a version bump and a changelog entry**, or plugin
  users never get it, and `wp2next update` cannot tell the other users what changed.
- `wp2next update` reads the latest version from
  `https://raw.githubusercontent.com/MTRCio/wp2next/main/.claude-plugin/plugin.json`. It falls
  back to the newest `wp2next--vX.Y.Z` (or `vX.Y.Z`) git tag. Both need the repository to be
  public.

## Choosing the version (Semantic Versioning)

- **Major** (3.0.0): existing projects need `wp2next upgrade` before they can carry on. Examples:
  a renamed or removed config key, a changed `wp2next.json` shape, a new Next.js major, or a
  reference script that projects copy changing in a way that is not backward compatible.
- **Minor** (2.1.0): new sub-commands, playbooks, providers or options that older configs and
  projects still work with. New optional config keys.
- **Patch** (2.0.1): fixes and doc corrections with no new options.

## Steps

1. **Changelog.** In `skills/wp2next/CHANGELOG.md`, move the `[Unreleased]` items under a new
   heading `## [X.Y.Z] - YYYY-MM-DD`. Use the sections `Added`, `Changed`, `Removed`, `Fixed` as
   needed. Always include `### Migration notes`, and write "None." when nothing changes for
   existing installs and projects. Migration notes must list:
   - user-config and `wp2next.json` keys that were added, renamed or removed, with the
     `config.py set` / `unset` commands to apply them
   - reference scripts that projects copy (`references/*.ts`, `*.mjs`, `*.py`) and that changed,
     so `upgrade` can diff them
   - anything `upgrade` must run (codemods, dependency bumps)

   Update the link references at the bottom of the file.
2. **Bump both version fields to the same value:**
   - `skills/wp2next/SKILL.md` frontmatter → `metadata.version: "X.Y.Z"`
   - `.claude-plugin/plugin.json` → `"version": "X.Y.Z"`
   - If the `wp2next` entry in `.claude-plugin/marketplace.json` has a `version`, bump it too.
     `claude plugin tag` refuses to tag when they disagree.
3. **Check:**

   ```bash
   python3 skills/wp2next/scripts/version.py release-check   # versions agree, changelog entry dated, migration notes present
   python3 skills/wp2next/scripts/config.py validate --user-only
   claude plugin validate .                                  # manifest, skills and commands
   pnpm install --frozen-lockfile && pnpm build              # the website still builds (Node 24, pnpm 11.10.0)
   ```

   `release-check` exits 1 and lists the problems if anything disagrees. A missing-icon warning
   from `claude plugin validate` does not fail the check.
4. **Scrub.** Make sure no client names, domains, IDs, keys or home paths have slipped in:

   ```bash
   git diff --name-only origin/main...HEAD
   python3 skills/wp2next/scripts/scrub-check.py --no-project skills/wp2next/references skills/wp2next/SKILL.md skills/wp2next/CHANGELOG.md docs README.md
   ```

   `--no-project` skips the per-site values (there is no `wp2next.json` in this repo); add
   `--extra <term>` for names you know must not appear. Fix every hit, or `--allow` it if it
   is a deliberate placeholder.

5. **Commit and tag.** Commit on a release branch, merge to `main`, then on `main`:

   ```bash
   claude plugin tag --dry-run .     # shows wp2next--vX.Y.Z and checks the manifests agree
   claude plugin tag --push .        # creates and pushes the tag to origin
   ```

   Without Claude Code: `git tag -a wp2next--vX.Y.Z -m "wp2next X.Y.Z" && git push origin wp2next--vX.Y.Z`.
   The tag name format `{name}--v{version}` is the one `claude plugin tag` uses, and
   `version.py latest` reads it as a fallback.
6. **GitHub release (optional, recommended).** Use the changelog entry as the notes:

   ```bash
   python3 skills/wp2next/scripts/version.py changelog --version X.Y.Z > /tmp/notes.md
   gh release create wp2next--vX.Y.Z --title "wp2next X.Y.Z" --notes-file /tmp/notes.md
   ```

7. **Confirm it reached users:**

   ```bash
   python3 skills/wp2next/scripts/version.py latest            # should print X.Y.Z (raw file is CDN-cached for a few minutes)
   claude plugin marketplace update mtrc && claude plugin update wp2next@mtrc   # on a test machine
   ```

## If something went wrong

- **Wrong version on `main`:** publish a new patch release. Do not move or delete a pushed tag,
  because users may already have it.
- **Forgot to bump `plugin.json`:** plugin users stay on the old version until you release a bump.
  Skills CLI and git users already have the change.
- **Broken release:** revert on `main` and release a patch with a "Fixed" entry. Plugin users get
  it on their next update. The previous plugin version stays in their cache for 14 days.

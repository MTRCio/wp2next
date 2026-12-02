# wp2next uninstall

Remove the wp2next skill from this machine. It never touches site projects: their repos,
`wp2next.json`, `.wp2next/`, `.compliance/`, secrets in the secret store, or cloud accounts
(GitHub, Vercel, Sanity, Google). It never removes companion skills or impeccable unless the user
asks for them by name.

Usage: `wp2next uninstall [--all-copies] [--keep-config]`
- no args: remove the copy that is running now; offer the others.
- `--all-copies`: offer every copy `locations` finds, one at a time.
- `--keep-config`: skip the user-config question.

`$SKILL` = this skill's folder (SKILL.md §1).

Rules:
- List exactly what will be removed: full paths, and for folders the file count and size. Wait
  for an explicit yes. One yes covers one item.
- Removing a symlink never deletes what it points to.
- Prefer the least destructive option. Move copied folders to the Trash or to a dated backup
  name unless the user asks for permanent deletion; say which you did.
- If a permission prompt blocks a command, give the user the exact command to run themselves.
- This file is part of the skill being removed. Read it fully, and get every answer you need
  (steps 1–3), before removing anything (step 4). After step 4 starts, `$SKILL` may no longer
  exist: nothing from step 4 on runs a script from it.

## 1. Find every copy

```bash
$PY "$SKILL/scripts/version.py" method       # how the running copy was installed
$PY "$SKILL/scripts/version.py" locations --project-dir "$PWD"
```

`locations` lists each copy with `path`, `symlink`, `linkTarget`, `realPath`, `version`,
`method`, `scope`, `legacy` (a 1.x copy) and `orphaned` (an old plugin version Claude Code
deletes on its own after 14 days; leave those alone).

Group the copies by `realPath`. Symlinks that point to the same real folder are one install.

## 2. Show the plan

Print a table, then ask "Remove these?" Ask per row when there is more than one:

| # | What | Path | How it is removed |
|---|---|---|---|
| 1 | Claude Code plugin wp2next@mtrc (scope) | `~/.claude/plugins/cache/mtrc/wp2next/<ver>` | `claude plugin uninstall wp2next@mtrc` |
| 2 | Skills CLI install (global) | `~/.agents/skills/wp2next` + agent symlinks | `npx skills remove wp2next -g -y` |
| 3 | Symlink | `~/.claude/skills/wp2next → …` | `rm` the link only |
| 4 | Hand copy (1.x or 2.x) | `~/.claude/skills/wp2next` | Move to Trash (or `<path>.removed-<date>`) |
| 5 | Git clone | `~/.local/share/wp2next` | Ask separately (step 4d) |

Also say what stays: projects, secrets, cloud accounts, companion skills and impeccable. The
user config is asked about next (step 3), still before anything is removed.

## 3. User config (ask now, remove in step 4e)

Skip with `--keep-config`. Otherwise ask now, while the skill's scripts still exist. These commands
need no skill files, so they also work when the copy is already broken:

```bash
F="${WP2NEXT_CONFIG:-${XDG_CONFIG_HOME:-$HOME/.config}/wp2next/config.json}"; D="$(dirname "$F")"
echo "$F"; ls -la "$D" 2>/dev/null || echo "no user config folder"
$PY "$SKILL/scripts/config.py" show --scope user 2>/dev/null || cat "$F" 2>/dev/null   # secret-looking values are masked by show
```

- Show the folder's contents and a short summary of the config: role, account owners, defaults. It
  holds no passwords or keys, since `config.py` refuses secret-looking values.
- If `WP2NEXT_CONFIG` points somewhere custom, only that file is offered, never its whole folder.
- Ask: "Also remove your wp2next defaults (`<D>`)? Keep them if you might reinstall." Remember the
  answer and the path `$D` (or `$F`) for step 4e.

Never remove secrets from the secret store here. They belong to projects. Point to
docs/guides/secrets.md and `wp2next handoff` (rotation) instead.

## 4. Remove (after a yes for each)

### 4a. plugin

```bash
claude plugin uninstall wp2next@mtrc                # add --scope project|local when install.scope says so
claude plugin marketplace remove mtrc               # optional: only if the user wants the marketplace gone too
```

- `uninstall` also removes the plugin's data folder (`~/.claude/plugins/data/…`) unless
  `--keep-data` is given. wp2next keeps nothing there, so the default is fine.
- Ask before removing the marketplace. Other plugins from the same marketplace would go with it;
  check with `claude plugin list` first.
- In a terminal session the user can do the same from `/plugin` → Installed → wp2next → Uninstall.
  Then `/reload-plugins`. In the Claude desktop app (often no `claude` CLI): **+ → Plugins → Manage
  plugins** (or **Customize** in the sidebar) → wp2next → uninstall, then start a new session. A
  plugin added under **Customize → Plugins** is saved to the Claude account (`wp2next@synced`), so it
  is removed there, not with `claude plugin uninstall`.
- (checked 2026-12, `claude plugin uninstall --help`; https://code.claude.com/docs/en/discover-plugins)

### 4b. skills-cli

```bash
npx skills remove wp2next -g -y                      # global
pnpm -C <projectDir> dlx skills remove wp2next -y   # project install (skills-lock.json there; inside a repo: pnpm dlx)
```

- `-y` skips the CLI's own confirmation prompt, which an agent's shell cannot answer. Use it only
  after the user said yes in chat.
- Without `-a`, it removes the real copy, every agent link and the lock entry (checked 2026-12,
  skills CLI 1.9.1 `--help`; https://github.com/vercel-labs/skills). Run `version.py locations` again afterwards and report
anything left over.

### 4c. Symlinks and hand copies

```bash
ls -la "<path>"                                      # show it first
rm "<path>"                                          # symlink: removes the link only (no trailing slash)
```

For a real folder (a hand copy or a Codex `$skill-installer` copy), use the least destructive
option the machine offers:

```bash
# macOS (Finder Trash, recoverable)
mv "<path>" ~/.Trash/"wp2next-$(date +%Y%m%d-%H%M%S)"
# Linux with gio (recoverable)
gio trash "<path>"
# Anywhere: keep a backup next to it
mv "<path>" "<path>.removed-$(date +%Y%m%d)"
```
```powershell
# Windows (Recycle Bin, recoverable)
Add-Type -AssemblyName Microsoft.VisualBasic
[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory("<path>", 'OnlyErrorDialogs', 'SendToRecycleBin')
# or keep a backup next to it
Rename-Item "<path>" "wp2next.removed-$(Get-Date -Format yyyyMMdd)"
```

- Use `rm -rf "<path>"` only if the user explicitly asks for permanent deletion. Say once that it
  cannot be undone, and get a yes for that exact path.
- Never remove a path that is not a wp2next skill folder: check that `<path>/SKILL.md` has
  `name: wp2next` first.

### 4d. Git clone

Remove the symlinks that point into the clone (4c). Then ask separately whether to delete the
clone itself, after showing:

```bash
git -C "<clone>" status --short | head -20           # local edits
git -C "<clone>" log --oneline @{u}..HEAD 2>/dev/null | head   # commits not pushed
```

If either shows anything, warn that it would be lost and recommend keeping the clone. Delete
only on an explicit yes, using the Trash option above.

### 4e. User config (only if the answer in step 3 was yes)

Uses the path remembered in step 3, not `config.py` (which may be gone now):
```bash
mv "<D>" ~/.Trash/"wp2next-config-$(date +%Y%m%d-%H%M%S)"   # macOS; Linux: gio trash "<D>"; else mv "<D>" "<D>.removed-$(date +%Y%m%d)"
```
With `--keep-config`, or on a no, leave it and print its path.

## 5. Verify and report

```bash
$PY - <<'PY'
import os, glob
for p in ["~/.claude/skills/wp2next", "~/.agents/skills/wp2next", "~/.cursor/skills/wp2next",
          "~/.codex/skills/wp2next", "~/.claude/plugins/cache/*/wp2next", "~/.config/wp2next"]:
    for m in glob.glob(os.path.expanduser(p)) or []:
        print("still present:", m)
PY
```

`version.py` may be gone by now, so this check uses plain Python. A kept user config shows up as
"still present"; that is expected. Report:
- what was removed and how (uninstalled, trashed, or backed up at `<path>`)
- what is still there, and why
- that projects were not touched
- the reload step: `/reload-plugins` or `/reload-skills` in Claude Code, or restart the agent

To reinstall later, see docs/start/2-install-wp2next.md (or docs/guides/quick-start.md#install).

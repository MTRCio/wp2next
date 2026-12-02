# wp2next uninstall

Removes wp2next from this computer. It asks separately about your saved settings and never touches your sites.

| | |
|---|---|
| Synopsis | `wp2next uninstall [--all-copies] [--keep-config]` (Claude desktop and Claude Code plugin: `/wp2next:uninstall`; Codex: `$wp2next uninstall`; Cursor: `/wp2next uninstall`) |
| Changes code | No project code. It removes the skill install, after your yes |
| Touches outside services | No. It never touches site repos, `wp2next.json`, reports, the secret store or cloud accounts (GitHub, Vercel, Sanity, Google), and never removes companion skills or impeccable unless you name them |
| Reads | Every wp2next copy on the machine and how each was installed, your user config folder |
| Writes | Removes the chosen copies (moved to the Trash or a dated backup where possible); optionally your user config |

## What it does

1. **Finds every copy** of wp2next and how each was installed. Links that point to the same folder
   count as one install.
2. **Shows the plan**: what will be removed (full paths, file count and size), how, and what stays
   (projects, secrets, cloud accounts, companion skills, impeccable). One yes per item:

   | Installed as | Removed by |
   |---|---|
   | Claude Code plugin | `claude plugin uninstall wp2next@mtrc` (removing the marketplace is a separate question) |
   | Plugin added in the Claude desktop app (**Customize → Plugins**) | Remove it from **Customize → Plugins** in the app (check in the UI). Whether `uninstall` recognizes this kind of install isn't confirmed (UNVERIFIED) |
   | `npx skills` | `npx skills remove wp2next -g -y` |
   | A symlink | Removing the link only, never what it points to |
   | A copied folder | Moving it to the Trash, or renaming it to a dated backup |
   | A git clone | Asked separately, after showing any local edits or unpushed commits that would be lost |

3. **Asks about your user config** (`~/.config/wp2next/`) before removing anything: keep it if you
   might reinstall. It holds defaults only, no passwords or keys.
4. **Removes** what you approved. It prefers the least destructive option; permanent deletion only
   if you ask for it, for that exact path, after a warning that it can't be undone.
5. **Verifies and reports** what was removed and how, what's still there and why, that projects
   weren't touched, and the reload step (`/reload-plugins` or `/reload-skills` in Claude Code, or a
   restart).

Secrets in your secret store belong to the projects, so `uninstall` never removes them; see
[Secrets](../../guides/secrets.md) and [`handoff`](handoff.md) for rotation.

## Arguments and options

| Argument | Effect |
|---|---|
| (none) | Remove the copy that's running now; offer the others |
| `--all-copies` | Offer every copy found, one at a time |
| `--keep-config` | Keep your user config without asking |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:uninstall
```
**Claude Code (terminal)**
```text
/wp2next:uninstall
```
**Codex**
```text
$wp2next uninstall
```
**Cursor**
```text
/wp2next uninstall
```
<!-- /tools -->

- `wp2next uninstall --all-copies`: clean up after `doctor` reported duplicate installs.
- `wp2next uninstall --keep-config`: remove wp2next but keep your defaults for a reinstall.

To reinstall later, see [Step 2: install wp2next](../../start/2-install-wp2next.md).

## Related

- [`update`](update.md) · [`doctor`](doctor.md) (finds duplicate copies)
- [Updating wp2next and older sites](../../guides/updating.md)
- Agent instructions: [`references/commands/uninstall.md`](../../../skills/wp2next/references/commands/uninstall.md)

# wp2next update

Updates wp2next itself, the way you installed it, and shows what changed. It never touches your sites.

| | |
|---|---|
| Synopsis | `wp2next update [--check]` (Claude desktop and Claude Code plugin: `/wp2next:update`; Codex: `$wp2next update`; Cursor: `/wp2next update`) |
| Changes code | No project code. It replaces the skill's own files, after your yes |
| Touches outside services | It reads the newest release from GitHub. It shows the exact update command and runs it only after your yes (one yes per command) |
| Reads | The installed version and install method, every wp2next copy on the machine, the release notes on GitHub, your user config, the `wp2next.version` of projects in your repos folder |
| Writes | The skill's files (by its install method); `install.method` in your user config; config fixes the new version needs, after your yes |

## What it does

1. **Checks** the installed version, how it was installed (Claude Code plugin, `npx skills`, a git
   clone or a copied folder) and the newest release. It works offline and says so when it can't reach
   GitHub. It also notices duplicate copies, which make your AI tool load two skills with the same
   name.
2. **Reports** `<installed> → <latest>`. Up to date, a development copy that's ahead, or "can't
   tell" (no network, or the repository isn't reachable) all stop here.
3. **Shows what's new**: a short summary, plus every release's **Migration notes** in full, because
   those affect existing projects. `--check` stops here.
4. **Updates after your yes**, using the method's own updater:

   | Installed as | Update command |
   |---|---|
   | Claude Code plugin | `claude plugin marketplace update mtrc`, then `claude plugin update wp2next@mtrc` (or in a terminal session: `/plugin` → Marketplaces → mtrc → Update marketplace). The Claude desktop app shares plugins installed this way |
   | Plugin added in the Claude desktop app (**Customize → Plugins**) | Update it from **Customize → Plugins** in the app (check in the UI). Whether `update` recognizes this kind of install isn't confirmed (UNVERIFIED) |
   | `npx skills` | `npx skills update wp2next -g -y` (global) or the project-install equivalent |
   | Git clone | `git -C <clone> pull --ff-only` |
   | Copied folder | Downloads the new version, shows the differences, moves the old folder aside as a backup and copies the new one in |

   It never forces an update, resets a clone or deletes your local edits; if something blocks it, it
   says what and stops.
5. **Verifies** the new version is installed and checks your user config against the new schema.
6. **Lists projects that may need [`upgrade`](upgrade.md)** (built with an older wp2next), without
   opening or changing them.

Afterwards, reload so your tool picks up the new files: `/reload-plugins` for the plugin (Claude
desktop app or Claude Code; or start a new session in the desktop app),
`/reload-skills` for other Claude Code installs, or restart Codex or Cursor.

> [!NOTE]
> Claude Code plugin users only get a release when the plugin's version number changes. Third-party
> marketplaces don't auto-update by default; you can turn that on in `/plugin` → Marketplaces → mtrc
> (checked 2026-12, [Claude Code docs](https://code.claude.com/docs/en/discover-plugins)).

`update` changes wp2next. [`upgrade`](upgrade.md) then brings each existing site up to the new
version. Run `update` first.

## Arguments and options

| Argument | Effect |
|---|---|
| (none) | Check, show what's new, ask, update, verify |
| `--check` | Check and show what's new only; change nothing |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:update
```
**Claude Code (terminal)**
```text
/wp2next:update
```
**Codex**
```text
$wp2next update
```
**Cursor**
```text
/wp2next update
```
<!-- /tools -->

- `wp2next update --check`: is there a new version, and what's in it?

## Related

- [Updating wp2next and older sites](../../guides/updating.md)
- [`changelog`](changelog.md) · [`upgrade`](upgrade.md) · [`uninstall`](uninstall.md) (remove duplicate copies) · [`doctor`](doctor.md)
- [Scripts](../scripts.md): `version.py`
- Agent instructions: [`references/commands/update.md`](../../../skills/wp2next/references/commands/update.md)

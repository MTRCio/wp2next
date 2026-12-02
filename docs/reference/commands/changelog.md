# wp2next changelog

Shows wp2next's release notes, including the migration notes that say what existing sites need.

| | |
|---|---|
| Synopsis | `wp2next changelog [installed \| latest \| <version> \| since <version> \| all]` (Claude desktop and Claude Code plugin: `/wp2next:changelog`; Codex: `$wp2next changelog`; Cursor: `/wp2next changelog`) |
| Changes code | No |
| Touches outside services | It reads the release notes on GitHub for `latest` or a version newer than yours. Nothing is sent |
| Reads | The installed `CHANGELOG.md`, the one on GitHub when needed, the project's `wp2next.version` if you're inside a project |
| Writes | Nothing |

## What it does

It prints the release entries as written (they're written for people). Each release lists what was
added, changed, removed and fixed, and always has a **Migration notes** section: config-key changes,
reference scripts that projects copy and that changed, and what to run on existing projects. When
several releases are shown, it repeats their migration notes at the end under "What this means for
your projects".

Inside a project built with an older version it adds: "This project was built with <x>;
`wp2next upgrade` applies the notes above." If a newer release exists, it ends with "Run
`wp2next update` to install <latest>."

It works offline with the installed file. If GitHub can't be reached (no network, a proxy, or the
agent's sandbox), it says so in one line and shows the installed notes. A copy from before 2.0 has no
changelog; it says so and offers `update`.

## Arguments and options

| Argument | Shows |
|---|---|
| (none) or `installed` | The installed version's entry, plus whether a newer release exists |
| `latest` | The newest release, and every release between yours and it |
| `<version>` | That release, for example `2.0.0` |
| `since <version>` | Every release newer than that one, newest first |
| `all` | The whole file |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:changelog latest
```
**Claude Code (terminal)**
```text
/wp2next:changelog latest
```
**Codex**
```text
$wp2next changelog latest
```
**Cursor**
```text
/wp2next changelog latest
```
<!-- /tools -->

- `wp2next changelog`: what's in the version I have?
- `wp2next changelog since 1.0.0`: everything that changed since a 1.x build.

## Related

- [`update`](update.md) · [`upgrade`](upgrade.md)
- [Updating wp2next and older sites](../../guides/updating.md)
- The file itself: [`skills/wp2next/CHANGELOG.md`](../../../skills/wp2next/CHANGELOG.md)
- Agent instructions: [`references/commands/changelog.md`](../../../skills/wp2next/references/commands/changelog.md)

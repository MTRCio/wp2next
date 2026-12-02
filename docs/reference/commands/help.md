# wp2next help

Lists the commands, how to call them in your AI tool, and where your settings live.

| | |
|---|---|
| Synopsis | `wp2next help [<sub-command>]` (Claude desktop and Claude Code plugin: `/wp2next:help`; Codex: `$wp2next help`; Cursor: `/wp2next help`) |
| Changes code | No |
| Touches outside services | No (no network) |
| Reads | The installed wp2next version, the path of your user config and of the nearest `wp2next.json` |
| Writes | Nothing |

## What it does

It prints the installed version, every command grouped as on the [commands page](README.md) (set up,
build the site, design and quality, keep wp2next up to date, give back) with what each does and
whether it changes code, a table of how to type commands in the Claude desktop app, Claude Code, Codex, Cursor and other
agents, the internal pages every built site has (`/brand/` and `/components/`, never linked or
indexed), where your settings are, and links to the guides.

New here? It suggests `init`, then `doctor`, then `migrate <your Local site>`; before launch
`seo parity` and `compliance`; `handoff` when the client takes over; and `update` now and then.

`wp2next` followed by something that isn't a command or a site also shows help, then asks what you
want.

## Arguments and options

| Argument | Effect |
|---|---|
| (none) | The full list |
| `<sub-command>` | Only that command's row and the first section of its instructions |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:help
```
**Claude Code (terminal)**
```text
/wp2next:help
```
**Codex**
```text
$wp2next help
```
**Cursor**
```text
/wp2next help
```
<!-- /tools -->

- `wp2next help seo`: just the `seo` command.

## Related

- [Commands](README.md) · [Configuration](../config.md)
- [AI environments](../../guides/ai-environments.md) · [Quick start](../../guides/quick-start.md)
- Agent instructions: [`references/commands/help.md`](../../../skills/wp2next/references/commands/help.md)

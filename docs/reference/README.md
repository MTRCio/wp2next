# Reference

Look-up pages for people who already know what wp2next does and want the exact details: every
command, every setting, every environment variable, every helper script. If you're new, start with
[Move my site](../start/README.md) or the [quick start](../guides/quick-start.md) instead.

| Page | What's in it |
|---|---|
| [Commands](commands/README.md) | All 22 sub-commands, one page each: how to type it in Claude Code, Codex and Cursor, what it changes, what it asks before, examples |
| [Configuration](config.md) | Every key in your user config (`~/.config/wp2next/config.json`) and in a site's `wp2next.json`, with defaults and precedence |
| [Environment variables](environment-variables.md) | Every environment variable a wp2next site uses: name, where it's set, whether it's a secret, what reads it |
| [Scripts](scripts.md) | The skill's helper scripts (`config.py`, `secrets.py`, `fsutil.py`, `version.py`, `report.py`, the SEO, content, compliance and redirect scanners, Lighthouse runs) and how to call them |

## Where the source of truth lives

These pages are written for people. The agent works from the skill itself, and where the two
disagree, the skill wins (please [open an issue](https://github.com/MTRCio/wp2next/issues/new/choose)
or run `wp2next feedback bug`):

- The command router and global safety rules: [`skills/wp2next/SKILL.md`](../../skills/wp2next/SKILL.md)
- One instruction file per command: [`skills/wp2next/references/commands/`](../../skills/wp2next/references/commands/)
- The config schema and an example: [`skills/wp2next/references/config.md`](../../skills/wp2next/references/config.md),
  [`config.example.json`](../../skills/wp2next/references/config.example.json)
- Release notes and migration notes: [`skills/wp2next/CHANGELOG.md`](../../skills/wp2next/CHANGELOG.md)

## Related

- [Concepts](../guides/concepts.md): phases and checkpoints, modes, the parity gate, config files, secrets
- [Glossary](../glossary.md) · [FAQ](../faq.md)
- [Troubleshooting](../guides/troubleshooting.md)

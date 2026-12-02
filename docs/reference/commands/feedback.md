# wp2next feedback

Drafts a GitHub issue for the wp2next project (a bug, an idea or a lesson) with no private details, and posts it only after your yes.

| | |
|---|---|
| Synopsis | `wp2next feedback [bug \| idea \| lesson] [<short description>]` (Claude desktop and Claude Code plugin: `/wp2next:feedback`; Codex: `$wp2next feedback`; Cursor: `/wp2next feedback`) |
| Changes code | No |
| Touches outside services | Only on "post": a public issue on `MTRCio/wp2next` through the GitHub CLI. Otherwise it gives you the text and the link to post it yourself |
| Reads | Generic facts only: wp2next version and install method, your AI tool, OS name and version, Node and pnpm versions, the phase, mode and builder type |
| Writes | `.wp2next/feedback/<date>-<type>.md` in the project (or a temp file outside one) |

## What it does

1. **Asks the type** if you didn't give one: **bug** (something broke or a step was wrong), **idea**
   (a feature or change), or **lesson** (something specific to a builder or theme; for a full
   playbook, use [`contribute`](contribute.md)).
2. **Drafts the issue** in the shape of the project's issue form, filling what it can from the
   conversation and asking only for the rest. Placeholders like `{DOMAIN}` and `GTM-XXXXXXX` stand in
   for real values.
3. **Scrub check:** blocks the site's domain or URLs, project code, repo and account names, IDs, form
   recipients, people's names, emails, phones, IP addresses, file paths, the site's content and
   secrets. It also asks you "Anything else that would identify the client?" and reads the draft once
   more itself, since a pattern check can't catch everything.
4. **Shows you the full title and body** and asks: post, edit, or save only.

Posting is public. Without the GitHub CLI, or if you choose "save only", it prints the final text and
the link `https://github.com/MTRCio/wp2next/issues/new/choose`. It never puts draft text in a URL.
For a lesson, it offers `contribute` afterwards.

## Arguments and options

| Argument | Effect |
|---|---|
| `bug` / `idea` / `lesson` | The issue type (asked if missing) |
| `<short description>` | A starting point for the title and body |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:feedback bug
```
**Claude Code (terminal)**
```text
/wp2next:feedback bug
```
**Codex**
```text
$wp2next feedback bug
```
**Cursor**
```text
/wp2next feedback bug
```
<!-- /tools -->

- `wp2next feedback idea support for multilingual sites`: suggest a feature.
- `wp2next feedback lesson`: share a builder quirk you hit.

## Related

- [`contribute`](contribute.md) · [`report`](report.md)
- [Troubleshooting](../../guides/troubleshooting.md) · [Contributing](../../../CONTRIBUTING.md)
- [Scripts](../scripts.md): `scrub-check.py`
- Agent instructions: [`references/commands/feedback.md`](../../../skills/wp2next/references/commands/feedback.md)

# wp2next report

Counts a finished migration on the wp2next website's public counter. Opt-in, anonymous by default, and sent only after your yes.

| | |
|---|---|
| Synopsis | `wp2next report [check \| draft \| send] [--showcase] [--resend]` (Claude desktop and Claude Code plugin: `/wp2next:report`; Codex: `$wp2next report`; Cursor: `/wp2next report`) |
| Changes code | No. It records your answer in `wp2next.json` → `report` |
| Touches outside services | Only on "send", after you've seen the exact text: a GitHub issue on `MTRCio/wp2next` (with the GitHub CLI), or a copy-and-paste text and link if you'd rather post it yourself. Never in CI, a hook or a script |
| Reads | `wp2next.json`, the live domain (one request to check it answers), the latest `seo parity` report, the migration's URL list (for a page-count range), your AI tool from the user config |
| Writes | `.wp2next/report/draft.json` and `draft.md` (keep them out of git), `report.*` in `wp2next.json` |

## What it does

1. **Checks the migration is really finished:** phases 1–12 done, the production domain answers (and
   isn't a `*.vercel.app` address), parity signed off (or facelift mode), and no blockers in the
   latest `seo parity` report. If anything fails, it says what to fix and sends nothing.
2. **Asks once per site**, with three choices:
   - **Count anonymously** (recommended): wp2next version, mode, source type (Gutenberg, a page
     builder, …), page-count range, AI tool, month, and a random report ID. Nothing about the client.
   - **Count and list in the showcase**: the same, plus the site's name and domain. Only after you
     confirm **the client agreed** to be listed publicly.
   - **No**: recorded, and never asked again for this site.
3. **Drafts and checks** the report: a scrub check blocks any private value (domain, names, IDs,
   emails, phones, paths, secrets) from an anonymous draft.
4. **Shows you the exact text** and where it goes, then asks: send, save only, or don't send.
   "Anonymous" means no client data, not no identity: a GitHub issue shows the GitHub account that
   posts it, and it tells you which account before you decide.

`migrate` offers this once, after phase 12 passes. You can run it yourself any time. A showcase
listing can be taken down later by commenting on the issue.

## Arguments and options

| Argument | Effect |
|---|---|
| (none) | The whole flow: check, ask, draft, show, send on a yes |
| `check` | Run the completion check only |
| `draft` | Prepare the draft without sending |
| `send` | Send a draft you've already seen (still asks) |
| `--showcase` | The showcase version (needs the client's permission) |
| `--resend` | Send again with the **same** report ID, so the counter doesn't count it twice |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:report
```
**Claude Code (terminal)**
```text
/wp2next:report
```
**Codex**
```text
$wp2next report
```
**Cursor**
```text
/wp2next report
```
<!-- /tools -->

- `wp2next report check`: is this site finished enough to count?

## Related

- [Count your migration (optional extra)](../../start/optional/count-your-migration.md)
- [FAQ](../../faq.md): is my data sent anywhere?
- [`status`](status.md) shows the report status (never its ID) · [`feedback`](feedback.md)
- [Scripts](../scripts.md): `report.py`, `scrub-check.py`
- Agent instructions: [`references/commands/report.md`](../../../skills/wp2next/references/commands/report.md)

# wp2next critique

A design and UX review of the new site, run on the side, that ends in a written report. It never edits code.

| | |
|---|---|
| Synopsis | `wp2next critique [site \| /<url-path>/ \| <source path>]` (Claude desktop and Claude Code plugin: `/wp2next:critique`; Codex: `$wp2next critique`; Cursor: `/wp2next critique`) |
| Changes code | No |
| Touches outside services | No. If impeccable isn't installed, it asks whether to install it or use the built-in checklist. If no dev server is running, it starts one locally and stops it afterwards |
| Reads | The running site, `wp2next.json` (`mode`, `breakpoint`) |
| Writes | `.impeccable/reports/<date>-critique-<target>.md`. After your decisions: departure entries in `CLAUDE.md` and `wp2next.json`, and rejected findings in `.impeccable/critique/ignore.md` |

## What it does

It runs [impeccable](../../guides/companion-skills.md)'s critique against the new site as a side
process (a background subagent in Claude Code, a second session or terminal tab in Codex or Cursor,
inline if neither is possible), so the main work carries on.

When the report lands, it shows you a short table (priority, tag, finding, proposed action), asks
the report's questions, and triages each high-priority finding with you:

- mobile findings: fixed in the next build step, or queued for [`polish`](polish.md);
- desktop changes in pixel mode, and any copy change: only with your approval, recorded as an
  intentional departure from WordPress;
- WordPress quirks in pixel mode: kept unless you approve a change;
- rejected findings are written down so the next critique doesn't raise them again.

It fixes nothing itself. Fixes go through `polish` or the normal build.

**Without impeccable** it uses a built-in checklist (hierarchy, navigation, readability, consistency,
forms, feedback states, content, mobile, trust signals, the generic "AI look"), scored 0–4 with
evidence at 390, 768 and 1440 px. The report header says which method was used.

## Arguments and options

| Argument | Effect |
|---|---|
| (none) or `site` | Home page, one inner page, the contact page and one post |
| `/<url-path>/` | One page, for example `/about-us/` |
| `<source path>` | One component, for example `apps/web/src/components/blocks/Hero` |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:critique
```
**Claude Code (terminal)**
```text
/wp2next:critique
```
**Codex**
```text
$wp2next critique
```
**Cursor**
```text
/wp2next critique
```
<!-- /tools -->

- `wp2next critique /contact-us/`: review the contact page.
- `wp2next critique apps/web/src/components/blocks/Hero`: review one component.

## Related

- [`audit`](audit.md) (technical checks) · [`polish`](polish.md) (applies fixes) · [`facelift`](facelift.md) (new design)
- [Companion skills](../../guides/companion-skills.md): impeccable
- Agent instructions: [`references/commands/critique.md`](../../../skills/wp2next/references/commands/critique.md)

# wp2next status

Shows which phase a migration is in, the next checkpoint and anything blocking launch; optionally as a one-page dashboard.

| | |
|---|---|
| Synopsis | `wp2next status [<repo path>] [--dashboard]` (Claude desktop and Claude Code plugin: `/wp2next:status`; Codex: `$wp2next status`; Cursor: `/wp2next status`) |
| Changes code | No. `--dashboard` writes one generated file, `.wp2next/status.html` |
| Touches outside services | No. With `--dashboard` in a tool that can publish private pages (for example Claude Code's artifacts), it publishes the dashboard as a **private** page; sharing it is your choice. It asks before saving the page's link in `wp2next.json` |
| Reads | `wp2next.json`, git, the parity, Lighthouse, SEO, compliance, content and optimize reports, the brand files |
| Writes | Nothing, or `.wp2next/status.html` with `--dashboard`. With your yes: `status.dashboardUrl` in `wp2next.json`, missing `.gitignore` lines |

## What it does

It reads the evidence in the project and prints a short report:

```text
Acme Dental (acme) · mode pixel · branch main, last commit 2 hours ago
Phase  State        Evidence
1      done         export.json, 43 pages
...
7      in-progress  schema present, Studio not deployed
Next checkpoint: phase 7 - Studio loads and an edit saves.
Compliance: last scan never (not legal advice)
Handoff: not started
Completion report: not asked
Blockers: none
Uncommitted changes: none
```

It also covers, when they apply: Lighthouse WordPress vs Next (an Accessibility or SEO score lower
than WordPress is a blocker), the newest `seo parity` result (its blockers are launch blockers), the
brand sign-off, the form destinations (and a note when Resend, the email safety net, isn't one of
them), the tracking stack and whether its IDs are set, open departures, compliance findings, handoff
progress and the completion report status. It ends with one suggested next command.

**The dashboard** (`--dashboard`) is one self-contained HTML page: the phase timeline, parity per
page and width, Lighthouse before and after, SEO, compliance, brand, forms, tracking, content,
optimize, handoff and departures. Anything not run yet shows as "Not run yet", so it works at any
phase. It has no scripts, blocks every outside request, follows light/dark mode and fits a phone.
It leaves out secrets, emails, phone numbers, form recipients, CRM IDs and the tracking IDs themselves
(it shows "set" or "missing"). Page names, departure notes and handoff notes come from the project,
so glance at it before you share it.

Without a publishing tool (Codex, Cursor, others, or if you say "local only") it opens the file in
your browser and tells you the path.

**Older projects.** A project built by wp2next 1.x has no `wp2next.json`. `status` notices, offers to
create one (with your yes) from what's in the repo, and then suggests [`upgrade`](upgrade.md).

## Arguments and options

| Argument | Effect |
|---|---|
| (none) | Report for the project in the current folder |
| `<repo path>` | Report for the project at that path |
| `--dashboard` | Also build `.wp2next/status.html` and show or publish it |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:status --dashboard
```
**Claude Code (terminal)**
```text
/wp2next:status --dashboard
```
**Codex**
```text
$wp2next status --dashboard
```
**Cursor**
```text
/wp2next status --dashboard
```
<!-- /tools -->

- `wp2next status`: where am I, and what's next?
- `wp2next status ~/Sites/acme`: check a project from another folder.

Rebuild the dashboard after a parity run, a Lighthouse run, a compliance scan or a handoff step.

## Related

- [`migrate`](migrate.md) (resume where status says) · [`report`](report.md) · [`handoff`](handoff.md)
- [Concepts](../../guides/concepts.md): phases and checkpoints
- [Scripts](../scripts.md): `status-dashboard.py`
- Agent instructions: [`references/commands/status.md`](../../../skills/wp2next/references/commands/status.md)

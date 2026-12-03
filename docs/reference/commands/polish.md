# wp2next polish

A final refinement pass on a separate branch; you review the diff and choose what to merge.

| | |
|---|---|
| Synopsis | `wp2next polish [site \| /<url-path>/ \| <source path>]` (Claude desktop and Claude Code plugin: `/wp2next:polish`; Codex: `$wp2next polish`; Cursor: `/wp2next polish`) |
| Changes code | Yes, isolated: on branch `wp2next/polish-<target>` (in a separate git worktree where possible). Nothing reaches your main branch until you choose |
| Touches outside services | No. It asks before pushing anything, and before removing the worktree and branch |
| Reads | The latest critique and audit reports for the target, the site, `wp2next.json` (`mode`, `breakpoint`) |
| Writes | Commits on the polish branch, `.impeccable/reports/<date>-polish-<target>.md`; after merging, departure entries in `CLAUDE.md` and `wp2next.json` |

**Powered by Impeccable.** This command runs the polish pass from
[Impeccable](https://github.com/pbakaus/impeccable), a free, open-source (Apache-2.0) design skill
by [Paul Bakaus](https://www.paulbakaus.com). It's an independent project, not made by or affiliated
with MTRC or wp2next; wp2next uses it as a companion skill. Where else wp2next uses it, and how
to install it: [Impeccable in the companion skills
guide](../../guides/companion-skills.md#impeccable-design-reviews-and-redesigns).

## What it does

Polish refines; it never redesigns (that's [`facelift`](facelift.md)). It works from the backlog of
the latest [`critique`](critique.md) and [`audit`](audit.md) reports; if there are none, it offers to
run a critique first.

1. **Checks first:** a clean git tree (it asks you to commit or stash; it never stashes for you), and
   lint and typecheck passing, so later failures belong to polish.
2. **Runs Impeccable's `polish` on the branch** as a side process (a worktree subagent in Claude
   Code, a second session in a worktree for Codex or Cursor, or inline on the branch). Impeccable
   refines spacing, type, states and details inside the current look, working through the backlog.
3. **Pixel-mode guard:** in `pixel` mode it may change only layouts below the desktop breakpoint, plus
   items you already approved. Any other desktop change is listed as "proposed, not applied".
4. **Reviews the result itself:** reads the diff, rejects any change that touches copy, URLs,
   metadata, schema, forms or tracking, or breaks the build rules (no inline styles, no utility
   classes, no raw values), and runs lint, typecheck and build. In pixel mode it re-runs the parity
   check; any new desktop difference must match an approved item.
5. **Shows you** the changes grouped by area, the check results and the "proposed, not applied" list,
   and asks: merge all, some (by commit) or none.
6. Merges what you approved, records desktop changes as departures, and cleans up after you agree.

**Without Impeccable** (not installed, or `quality.useImpeccable` is `false`) it uses a built-in
checklist inside the current look: spacing rhythm, type steps, hover/focus/active/disabled states,
form loading and success states, alignment, image crops, reduced motion, edge cases (long words,
empty fields, 1 vs 20 items), touch targets.

## Arguments and options

| Argument | Effect |
|---|---|
| (none) or `site` | The whole site |
| `/<url-path>/` | One page |
| `<source path>` | One component |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:polish
```
**Claude Code (terminal)**
```text
/wp2next:polish
```
**Codex**
```text
$wp2next polish
```
**Cursor**
```text
/wp2next polish
```
<!-- /tools -->

- `wp2next polish /contact-us/`: polish one page after its critique.

## Related

- [`critique`](critique.md) and [`audit`](audit.md) feed it · [`facelift`](facelift.md) for a new look
- [Concepts](../../guides/concepts.md): departures and the parity gate
- [Companion skills: Impeccable](../../guides/companion-skills.md#impeccable-design-reviews-and-redesigns)
- Agent instructions: [`references/commands/polish.md`](../../../skills/wp2next/references/commands/polish.md)

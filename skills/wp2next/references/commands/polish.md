# wp2next polish [target]

Final refinement pass, run isolated: in a git worktree or on branch `wp2next/polish-<slug>`.
The main thread reviews the diff and decides what to merge. Polish refines; it never redesigns
(that is `wp2next facelift`). Background on the tool: `references/impeccable.md`.

## 1. Resolve the target

- Same target and slug rules as `references/commands/critique.md` §1. No target = `site`.
- Branch: `wp2next/polish-<slug>`. Report: `.impeccable/reports/<YYYY-MM-DD>-polish-<slug>.md`.
- Backlog, newest first: `.impeccable/critique/` snapshot for the target, then
  `.impeccable/reports/*-critique-<slug>.md` and `*-audit-<slug>.md`. If none exist, offer to run
  `wp2next critique <target>` first (recommended) or polish without a backlog.
- Read `wp2next.json` `mode` and `breakpoint` (default 992).

## 2. Preconditions

- Git repo with a clean working tree (`git status --porcelain` empty). If dirty, ask the user to
  commit or stash first; never stash for them.
- `pnpm lint`, `pnpm typecheck` pass on the current branch (so failures later belong to polish).
- impeccable installed (`references/impeccable.md`). If not: print the install row for the user's
  agent and the telemetry note, then ask "install and rerun, or continue with the built-in
  checklist?" Built-in = section 6.
- **Pixel mode guard.** In `mode: pixel`, polish may change only widths below the breakpoint, plus
  items the user has already approved by finding id. Any other desktop change is listed in the
  report as "proposed, not applied". This guard is in the brief; repeat it to the user.

## 3. Run as a side process

### Claude Code

Agent tool call:
- `description`: `polish <slug>`
- `subagent_type`: `general-purpose`
- `run_in_background`: `true`
- `isolation`: `"worktree"`
- `prompt`:

```
You are running an impeccable polish pass for a wp2next site in an isolated git worktree.
Work only inside this worktree. Do not push, merge, rebase or touch other branches.
Do not run installers. Do not print secrets or read .env files; if the dev server needs env,
use: scripts/secrets.py run -- pnpm dev (from the repo root), or skip runtime checks and say so.

Repo (original): <abs repo path>
Target: <target> (slug <slug>); mode <pixel|faithful|facelift>; breakpoint <N>px
Approved desktop changes (finding ids): <list or "none">
Backlog: <paths to critique/audit reports or "none">
Report: .impeccable/reports/<YYYY-MM-DD>-polish-<slug>.md (inside the worktree)

1. git switch -c wp2next/polish-<slug>
2. Load the impeccable skill and run its polish command on the target, using the backlog
   (or, if told "fallback": apply the checklist pasted below instead).
3. Hard rules, which override impeccable:
   - No inline styles, no utility/helper classes, tokens only in tokens.css, shared components only.
   - Do not change copy, headings, URLs, metadata, Sanity schema, form fields, /api/contact or
     tracking calls.
   - Mode pixel: change nothing at or above <N>px except the approved ids. Put any other desktop
     change under "Proposed, not applied" with the reason.
   - No redesign. If the concept itself is wrong, say so in the report and stop.
4. Run pnpm lint, pnpm typecheck, pnpm build. Fix what polish broke; if you cannot, revert that change.
   If mode is pixel and a dev server can run: pnpm parity, and record the desktop diff % per page.
5. Commit in small commits ("polish(<area>): <what>"). Commit the report too.
6. Final message: worktree path, branch, commit list, git diff --stat against the start commit,
   check results, and the "Proposed, not applied" list.
```

If the Agent tool has no `isolation` option, isolate by hand first and give the subagent the path:
```bash
git worktree add ../<repo>-polish-<slug> -b wp2next/polish-<slug>
```
and add to the brief: "Work only in <that path>. The branch already exists; skip step 1."

### Codex, Cursor, others

- Create the worktree with the command above, open a second agent session in that folder and paste
  the brief (`$impeccable polish` in Codex, `/impeccable polish` in Cursor). Codex CLI:
  `codex exec -C ../<repo>-polish-<slug> "<brief>"` (`-C` sets Codex's working folder).
- No parallel sessions: `git switch -c wp2next/polish-<slug>`, run the brief inline, then switch back.
  Same review steps below.

## 4. Main thread: review and merge

1. Read the final message and the report. Verify yourself; don't trust the summary:
   `git -C <worktree> log --oneline <start>..HEAD` and `git diff --stat <start>..wp2next/polish-<slug>`.
2. Read the diff. Reject any hunk that breaks the hard rules (copy, URLs, metadata, schema, forms,
   tracking, inline styles, utility classes, raw values) or, in pixel mode, any unapproved desktop change.
3. Run `pnpm lint`, `pnpm typecheck` and `pnpm build` on the polish branch. Pixel mode: `pnpm parity`
   and compare desktop numbers with the last run; any new desktop diff must map to an approved id.
4. Show the user: the change list grouped by area, check results, and "Proposed, not applied".
   Ask which to merge: all, some (by commit), or none.
5. Merge what was approved (`git merge --no-ff wp2next/polish-<slug>` or cherry-pick the chosen
   commits). Ask before pushing.
6. Clean up after the user agrees: `git worktree remove <path>` and `git branch -d wp2next/polish-<slug>`.
7. If impeccable read a critique snapshot and cleared all its priority issues, it closes that
   snapshot itself. Don't edit `.impeccable/critique/` by hand.

## 5. Map into CLAUDE.md "Intentional departures"

- Each merged commit that changes desktop rendering (pixel mode) or visible behavior:
  `- <what> — <why, finding id or report> — approved by <name> — <YYYY-MM-DD>`
  under **Intentional departures from WP**, plus the same entry in `wp2next.json` `departures[]`
  (shape in `references/config.md`).
- Mobile-only polish (below the breakpoint) is not a departure in pixel mode: the mobile layout is
  already a redesign. Mention notable items under CLAUDE.md "Current state".
- "Proposed, not applied" items the user rejected: record under WP quirks reproduced on purpose
  when they concern WP behavior, so later passes don't propose them again.

## 6. Fallback checklist (no impeccable)

Only inside the current visual world, mobile first:
- Spacing: every gap uses a spacing token; vertical rhythm consistent between sections.
- Type: heading sizes step consistently; no widows in headings (`text-wrap: balance`); body measure ≤ 80ch.
- States: hover, focus-visible, active, disabled for buttons, links, fields; loading and success
  states for the contact form; error text next to the field.
- Alignment: edges line up to the container; icons centered with text; no 1px jitters.
- Images: correct aspect ratio, no stretching, focal point kept on mobile crops.
- Motion: small and consistent; respect `prefers-reduced-motion`.
- Edge cases: long words and headings, empty optional fields from Sanity, 1-item and 20-item lists.
- Touch: targets ≥24×24 CSS px, ≥8px apart; no hover-only controls.
Then run `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `pnpm dlx impeccable detect apps/web/src` if available.

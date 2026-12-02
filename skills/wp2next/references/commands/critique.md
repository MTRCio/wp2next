# wp2next critique [target]

Read-only UX/design review of the Next build, run as a side process. Never edits code.
Background on the tool: `references/impeccable.md`.

## 1. Resolve the target

- No target: `site`. Review the home page, one inner page, the contact page and one post.
- A URL path (`/about-us/`): that page. Slug = `slugOf()` from `references/pages.ts` (`/` → `home`, `/a/b/` → `a__b`).
- A source path (`apps/web/src/components/blocks/Hero`): that component. Slug = path after `src/` with `/` → `__`.
- Base URL: a running dev server (`http://localhost:3000`). If none is running, start it in the
  background (`pnpm dev`, or `preview_start "web"` in Claude Code) and record how to stop it.
- Report path: `.impeccable/reports/<YYYY-MM-DD>-critique-<slug>.md`. Create `.impeccable/reports/`.
- Read `wp2next.json` `mode` and `breakpoint` (default 992). Pass both to the side process.

## 2. Preconditions

- Inside a wp2next repo (`wp2next.json` at the root). If not, ask for the repo path.
- impeccable installed (detection in `references/impeccable.md`). If not:
  1. Print the install table row for the user's agent (`config.json` `agent.primary`) and the
     telemetry note.
  2. Ask: "Install impeccable and rerun, or continue now with the built-in checklist?"
  3. Built-in: run the same side process with the **Fallback checklist** (section 6) instead of
     `/impeccable critique`. Mark the report header `Method: wp2next fallback checklist`.
- `config.json` `quality.useImpeccable: false`: skip the question and use the fallback.

## 3. Run as a side process

### Claude Code

Spawn one background subagent with the Agent tool:
- `description`: `critique <slug>`
- `subagent_type`: `general-purpose`
- `run_in_background`: `true`
- `prompt`: the brief below, placeholders filled in.

```
You are running a read-only design critique for a wp2next site. Do not edit, create or delete any
file except the report path below and impeccable's own snapshot in .impeccable/critique/.
Do not commit. Do not run installers. Do not print secrets or read .env files.

Repo: <abs repo path>
Target: <target> (slug <slug>), base URL <base url>
Mode: <pixel|faithful|facelift>; desktop parity breakpoint: <N>px
Report: <abs repo path>/.impeccable/reports/<YYYY-MM-DD>-critique-<slug>.md

1. Load the impeccable skill and run its critique command on the target
   (or, if told "fallback": apply the checklist pasted below instead).
   Check widths 390, 768, 1440.
2. You cannot ask the user questions. Put impeccable's closing questions, with their answer options,
   in a "Questions for the user" section of the report instead of asking them.
3. Write the full report to the report path. First lines:
   # Critique: <target> (<date>)
   Method: impeccable <version> | DEGRADED: <reason> | wp2next fallback checklist
   Then: scores, Priority issues (P0–P3, each with page, width, element, evidence, suggested fix),
   Questions for the user.
4. Tag every finding with one of:
   [mobile] only affects widths below the breakpoint;
   [desktop-parity] fixing it changes desktop rendering (pixel mode: needs approval);
   [content] needs a copy/content change (needs approval in every mode);
   [wp-quirk] the WP original does the same thing (check content/rendered/<slug>.html).
5. Final message: the report path, counts by priority and tag, and the top 5 findings in one line each.
```

Notes:
- Subagents cannot start their own subagents, so impeccable's two-agent critique degrades to
  single-context in the background and says so in its banner. If the user wants the full
  two-agent critique, run `/impeccable critique <target>` in the main thread instead.
- Keep working on the main task. Read the report when the completion notification arrives.

### Codex, Cursor, others

- Open a second agent session (new terminal tab or chat) in the same repo and paste the same brief,
  with `$impeccable critique` (Codex) or `/impeccable critique` (Cursor) in step 1.
- Codex CLI can run it non-interactively: `codex exec "<brief>"` in another terminal.
- No parallel sessions available: run the brief inline, then return to the main task.

## 4. Main thread: use the result

1. Read the report. Confirm the file exists and the header has a `Method:` line. A `DEGRADED`
   banner is fine; say so to the user.
2. Show the user a short table: priority, tag, finding, proposed action.
3. Ask the report's "Questions for the user" (AskUserQuestion when available, else a numbered list).
4. Triage each P0/P1 finding:
   - `[mobile]`: fix in the next build step, or queue for `wp2next polish`.
   - `[desktop-parity]` in pixel mode, or `[content]` in any mode: ask for approval first.
   - `[wp-quirk]` in pixel mode: keep unless the user approves a departure.
   - Rejected: add one line to `.impeccable/critique/ignore.md` so impeccable drops it next time.
5. Do not fix anything inside this command. Fixes go through `wp2next polish` or the normal build.
6. Stop any dev server this command started.

## 5. Map into CLAUDE.md "Intentional departures"

For every approved change that makes the site differ from WP (desktop parity, copy, structure):
- CLAUDE.md, under **Intentional departures from WP**:
  `- <what changed> — <why, cite finding id from report> — approved by <name> — <YYYY-MM-DD>`
- The same entry in `wp2next.json` `departures[]` (entry shape in `references/config.md`).
- If a WP quirk was reviewed and kept, add it under **WP quirks reproduced on purpose** instead.
- In facelift mode the visual change is already one departure; record only content, IA, URL or
  behavior changes.

## 6. Fallback checklist (no impeccable)

Score each 0–4 with evidence (page, width, element). Check at 390, 768, 1440.
- Hierarchy: one clear H1; the primary action is visible without scrolling at 390 and 1440.
- Navigation: current page shown; drawer opens, traps focus, closes on Escape; footer links work.
- Readability: body ≥16px on mobile; line length 45–80 characters; contrast 4.5:1 text, 3:1 large/UI.
- Consistency: buttons, links, headings, spacing come from shared components and tokens.
- Forms: visible labels, clear required marks, inline errors, success state, no lost input on error.
- Feedback: hover, focus and active states on everything interactive.
- Content: no lorem, no broken images, no orphan headings, no "click here" links.
- Mobile: no horizontal scroll; tap targets ≥24×24 CSS px (WCAG 2.2 AA); tables and embeds fit.
- Trust: phone, address and contact routes are easy to find; legal pages linked.
- Generic "AI look": stock gradients, identical card grids, emoji icons, vague hero copy.
Also run `pnpm dlx impeccable detect --json <base url>/<path>` if `pnpm dlx` works; skip silently if not.

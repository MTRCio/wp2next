# impeccable (optional design dependency)

wp2next uses impeccable for the `critique`, `audit`, `polish` and `facelift` sub-commands, and in
phase 10 of `migrate`. It is optional. Every sub-command that uses it has a built-in fallback
checklist for when it is missing (`references/commands/<cmd>.md`).

## What it is

- A design skill for coding agents by Paul Bakaus: one `impeccable` skill with sub-commands, plus a
  deterministic "slop" detector (62 rules, no LLM, no API key).
- Repo: https://github.com/pbakaus/impeccable. Docs: https://impeccable.style/docs/.
  Changelog: https://impeccable.style/changelog.
- License: **Apache-2.0**. It started from Anthropic's frontend-design skill.
- Current release: skill and CLI v4.12.1, engine 0.1.33 (checked 2026-12, changelog above).
- Runtime: a self-contained engine binary, shipped next to the skill or downloaded once into
  `~/.impeccable/bin/`. Node is only needed for the installers (`pnpm dlx` / `npx`).

## Detect it (doctor)

Installed if any of these exist (project first, then global):
`.claude/skills/impeccable/SKILL.md`, `.agents/skills/impeccable/SKILL.md`,
`.cursor/skills/impeccable/SKILL.md`, `~/.claude/skills/impeccable/SKILL.md`,
`~/.agents/skills/impeccable/SKILL.md`, `~/.cursor/skills/impeccable/SKILL.md`,
or the Claude Code plugin list shows `impeccable`.
Read `version:` from that SKILL.md frontmatter. Below 4.4 is stale (no `generate`, older critique
flow): suggest `pnpm dlx impeccable update`.
`config.json` `quality.useImpeccable: false` means: don't suggest installing it; use the fallbacks.

## Install (print these; never run an installer without the user's yes)

The commands below run inside the project repo, so they use `pnpm dlx` (the toolchain rule: no `npx`
inside a repo). Outside any repo, `npx impeccable …` / `npx skills …` is the same command.

| Agent | Command |
|---|---|
| Any (recommended) | `pnpm dlx impeccable install` from the project root. It asks project vs global. Non-interactive: `pnpm dlx impeccable install --providers=claude,codex,cursor --scope=project` (or `--scope=global`). Reload the agent afterwards. |
| Claude Code (plugin) | `/plugin marketplace add pbakaus/impeccable`, then `/plugin` → Discover → Impeccable. Updates through `/plugin`. |
| Codex | `pnpm dlx impeccable install`, then open `/hooks` and approve the project hook (again after any update that changes it). Invoke as `$impeccable`. Manual copy goes to `.agents/skills/` (project) or `~/.agents/skills/` (global). |
| Cursor | `pnpm dlx impeccable install`, or copy `.cursor/skills/impeccable` into the project. Agent Skills may need enabling in settings. Project-only (no documented global folder). |
| GitHub Copilot (VS Code) | `code --install-extension renaissance-geek.impeccable` (VS Code 1.109.3+, Copilot Chat, trusted workspace). No hook. |
| Grok Build | `grok plugin install pbakaus/impeccable#plugin --trust` |
| Shared skill only | `pnpm dlx skills add pbakaus/impeccable` (update: `pnpm dlx skills update impeccable`). The docs point to the installer above for tool-specific extras; assume no hook and no subagents. |
| Team-pinned | `git submodule add https://github.com/pbakaus/impeccable vendor/impeccable`, then `pnpm dlx impeccable link --source=vendor/impeccable --providers=claude,cursor`. Links skills, not hooks. |
| No Node | Copy the tool's `skills/impeccable` folder into the project (e.g. `.claude/skills/impeccable`). Skips the hook and subagents. |

Update any install: `pnpm dlx impeccable update`.
After install: reload the agent, then run `/impeccable init` (Codex: `$impeccable init`) once per repo.

## Telemetry (tell the user before first use)

On by default: it anonymously records which design directions were shown and which was picked.
Turn it off with any of:
- `pnpm dlx impeccable telemetry off`
- `DO_NOT_TRACK=1` in the environment
- `"telemetry": false` in `.impeccable/config.json`

Off also skips the direction-catalog fetch and the daily update check.
If `config.json` `profile.role` is `agency` or `freelancer`, recommend turning it off for client repos.

## Hooks caveat

- The installer adds a design hook that runs the detector after UI file edits.
- In Claude Code, command hooks run even when you deny the model's own commands. The first edit can
  download the engine.
- Turn hooks off for one run: `claude --settings '{"disableAllHooks": true}'`.
  Inside impeccable: `/impeccable hooks off|on|status`.
- Manual copies, `skills add` and submodule links install no hook.
- Say this once when doctor finds the hook. Never disable or re-enable hooks for the user without a yes.

## Files it writes

- `PRODUCT.md` (`init`): audience, goals, constraints, brand commitments. Wins on product and voice.
- `DESIGN.md` (`document`, and replaced by a redesign): tokens in YAML frontmatter plus sections.
  Wins on visual decisions.
- `.impeccable/critique/`: critique snapshots; `polish` reads the latest as its backlog.
- `.impeccable/config.json`, `.impeccable/live/config.json`.
- wp2next adds `.impeccable/reports/<YYYY-MM-DD>-<cmd>-<target>.md` (side-process reports) and
  `.impeccable/DESIGN.before.md` (facelift "before" snapshot).

Commit `PRODUCT.md`, `DESIGN.md` and `.impeccable/reports/`. Never put secrets or form entries in them.

## Commands wp2next uses

| impeccable command | Used by | Edits code? |
|---|---|---|
| `init` | facelift step 1; first use in any repo | Writes `PRODUCT.md` only |
| `document` | facelift step 2 | Writes `DESIGN.md` only |
| `critique <target>` | `critique`, facelift, migrate phase 10 | No. Report in chat + snapshot in `.impeccable/critique/`. Spawns two sub-agents (design review + detector/browser evidence); without them it reports `DEGRADED: single-context`. Ends by asking the user questions. |
| `audit <target>` | `audit`, facelift, migrate phase 10 | No. Scores a11y, performance, theming, responsive, anti-patterns 0–4 each. |
| `shape` | facelift direction (optional) | No. Returns a design brief. |
| plain "redesign <site>, keep content and IA" | facelift step 4 | Routes to impeccable's new-work; replaces `DESIGN.md`. |
| `polish <target>` | `polish`, facelift | Yes. Refinement inside the current visual world; never a hidden redesign. |
| `harden`, `adapt`, `optimize` | facelift step 6 | Yes. |
| `typeset`, `colorize`, `bolder`, `quieter`, `distill`, `layout`, `clarify` | on request only | Yes. Not redesign tools. |
| `live`, `generate` | not used by wp2next (web only, need a dev server, interactive) | Yes (accepted variants) |
| `doctor` | `wp2next doctor` may suggest it | No. Finds stale context files, unused settings, broken hooks. |

Rules:
- Pixel-parity mode: anything that changes desktop (≥ the parity breakpoint) needs the user's
  approval and a CLAUDE.md "Intentional departures" entry. Mobile below the breakpoint is free.
- wp2next process rules beat impeccable output: no inline styles, no utility classes, tokens only in
  `tokens.css`, shared components only. Rewrite any impeccable suggestion that breaks them.
- Codex syntax is `$impeccable <cmd>`; Claude Code and Cursor use `/impeccable <cmd>`.

## Detector CLI (deterministic, no agent needed)

```bash
pnpm dlx impeccable detect apps/web/src            # files: local only, no network
pnpm dlx impeccable detect --json apps/web/src     # machine-readable
pnpm dlx impeccable detect http://localhost:3000/  # URL: uses installed Chrome or Edge
pnpm dlx impeccable detect --sarif .               # also: --github, --list-rules, --report-unused-ignores
```
Exit codes: `0` clean, `2` findings reported, `1` a target could not be scanned.
Use it as a cheap gate in `audit` and after `polish`. Treat findings as evidence, not proof of quality.

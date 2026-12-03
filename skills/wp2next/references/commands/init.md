# wp2next init

Save the user's global defaults to the user config, offer companion skills, record how wp2next was
installed, then run `doctor`. Edits no code. Writes one file:
`${XDG_CONFIG_HOME:-~/.config}/wp2next/config.json`. Never writes secrets. Installs nothing without a
yes per install.

`$SKILL`, `$PY` and `$S`: SKILL.md §1. Resolve `$PY` first; on Windows it is usually `py -3`.

Most users run this in the **Claude desktop app** (Code tab, a folder opened with **Local → Open
folder…**); that counts as Claude Code everywhere below (`agent.primary` = `claude-code`). The
terminal CLI, Codex and Cursor are alternatives.

## 1. Load what exists

```bash
$PY "$SKILL/scripts/config.py" path                    # where it will write
$PY "$SKILL/scripts/config.py" show --scope user       # current user values ({} if none)
$PY "$SKILL/scripts/config.py" validate --user-only    # report problems in an existing file
```

- No file yet: say "First run: I'll ask about 15 short questions and save your answers as defaults
  for every future site. Nothing is created in any account." Then continue.
- File exists: say it will be updated, show the current values in the echo-back table at the end,
  and pre-fill every question with them. `init` re-asks everything (unlike `migrate`).
- Arguments: `init <key>` (e.g. `init secrets`, `init tracking`) re-asks only that batch. Keywords:
  `role`/`github` → I1; `plans` → I2; `secrets`/`ownership`/`forms` → I3 (ownership, secret store,
  form destinations, default mode); `tracking` → I4 (tracking, visitors, quality, agent);
  `naming`/`folders` → I5. Any other keyword: say which ones exist and ask. `init
  --reset` starts from built-in defaults; confirm before discarding the old file (`mv` it to
  `config.json.bak`, don't delete it).

## 2. Detect before asking (read-only, no prompts)

Use these to pre-fill answers. Skip any that fail; never install anything here.

Each line works in bash and PowerShell; ignore errors (a missing tool or login just means "no
pre-fill"):

```bash
gh api user --jq .login                                     # GitHub login
gh api user/orgs --jq ".[].login"                           # GitHub orgs
vercel whoami                                               # Vercel user
vercel teams ls                                             # Vercel teams
$PY -c "import os;d=os.path.expanduser('~/Local Sites');print(sorted(os.listdir(d))[:10] if os.path.isdir(d) else 'no Local Sites folder')"
$PY "$SKILL/scripts/fsutil.py" which op ksm bws doppler infisical security vercel
$PY -c "import platform;print(platform.system())"           # Darwin / Windows / Linux
```

Map found CLIs to `secrets.backend` suggestions: `op`→1password, `ksm`→keeper, `bws`→bitwarden,
`doppler`, `infisical`, `security` (macOS only)→keychain. Never offer `keychain` on Windows or Linux
(`secrets.py` refuses it there). Never run a command that prints a secret value.

**Install method** (saved as `install.method` in §5), read-only:

```bash
$PY "$SKILL/scripts/version.py" method        # plugin | skills-cli | git | copy | unknown, with evidence
$PY "$SKILL/scripts/version.py" locations     # every wp2next copy for this user
```

If `locations` finds more than one copy, mention it; `doctor` reports duplicates. Don't remove
anything here.

## 3. Interview

Ask the questions in `references/interview.md` → "`init` interview (global defaults)", batches I1–I5,
in order. That file is the single source of truth for wording, options, recommendations and the
config key each answer sets. Rules (also in that file):

- AskUserQuestion when available: max 4 questions per call, 2–4 options, the recommended option
  first and marked "(Recommended)", multiSelect where the bank says so; the user can type "Other".
- No AskUserQuestion (Codex, Cursor, others): ask the same batch in chat as a numbered list with
  lettered options, recommendation first; accept answers like `1a 2b 3: my-org`. See
  `references/interview.md` → "Chat fallback".
- Plain language. If the user asks "what's the difference?", answer in two sentences and point to
  `docs/guides/accounts-and-plans.md` or `docs/guides/secrets.md`.
- Never ask for a password, token or API key. If the user pastes one, don't repeat it, don't save
  it, tell them to rotate it, and continue.

## 4. Echo back and confirm

Print the init echo-back table from `references/interview.md` → "After init", plus the warnings that
apply. Wait for an explicit "yes". Edits → re-show only the changed rows and confirm again.

## 5. Write

One `set` per answered key, user config (no `--project`). Values are JSON or plain strings:

`$C` below is `"$SKILL/scripts/config.py"` written out. Values with JSON in single quotes work in
bash and PowerShell 7.3+; in Windows PowerShell 5.1 the inner double quotes are lost, so use
PowerShell 7 (or Git Bash) for those lines.

```bash
$PY "$C" set profile.role agency
$PY "$C" set github '{"ownerType":"org","owner":"acme-studio","visibility":"private"}' --merge
$PY "$C" set forms.destinations '["resend"]'          # ordered; e.g. ["resend","hubspot"]
$PY "$C" set tracking.defaultExtraTags '["google-ads","clarity"]'
$PY "$C" set quality.useImpeccable true
$PY "$C" validate --user-only
```

- `set` refuses invalid enums and secret-looking values. Fix the answer with the user; don't `--force`.
- Forms: the default is `forms.destinations` `["resend"]` (email through Resend is the safety net;
  HubSpot and monday.com are added after it as CRM copies). Never write `forms.provider`; it is the
  old single-value key, kept only so older projects still load. Account and key setup per service:
  `docs/guides/forms-and-crm.md`. `init` never asks for or stores the keys themselves.
- `validate` must print `OK`. Show the final file with `show --scope user`.

## 5b. Companion skills (optional)

Skip when `companions.autoOffer` is already `false`. Otherwise follow `references/companions.md`:
detect what is installed (its "Detecting what is installed" list) and show those as `(installed)`,
then ask the one multiSelect question in its section 3 "Bundles that `init` offers" (chat fallback as
in §3). In short:

- **Build helpers (Recommended):** `sanity-toolkit`, `react-best-practices`, `composition-patterns`.
  Safe before parity sign-off; wp2next's overrides apply (no `next/image`, no `next/font`, no Tailwind
  utilities or `prose`).
- **Deploy helper:** `vercel-cli-skill` (Recommended, light) or `vercel-plugin` (adds MCP, hooks and
  telemetry: say so before installing).
- **After-parity review (`optimize`):** `web-design-guidelines`, `vercel-optimize`, `next-skills`,
  `next-devtools-mcp`.
- **Browser checks:** `playwright`.
- **Writing:** `humanizer` (used by `content refresh` to strip AI-writing patterns from drafts; it
  edits for human readers, not to fool AI detectors).
- **Email:** `resend` (Resend's plugin or skills; only useful when forms send email, which is the
  default).
- **None.** Then ask "Offer these again later?" → `companions.autoOffer` true/false.

Take the install commands for `agent.primary` from `references/companions.md` → "Install commands".
In the Claude desktop app, plugins go in through the app's own screens (companions.md §1, "Claude
desktop app"): give the user the clicks and wait; run a `claude plugin …` command only if
`claude --version` works.
List the exact commands and wait for a yes; one yes covers one command (the user may say yes to each
in turn). Never run `/vercel-plugin:bootstrap`. If an install fails or is blocked, print the command
for the user and continue.

Record the result with the ids from the companions table (include ones found already installed):

```bash
$PY "$C" set companions '{"installed":["sanity-toolkit","composition-patterns","playwright"],"autoOffer":true}'
$PY "$C" set install.method plugin       # the value version.py method printed
$PY "$C" validate --user-only
```

## 5c. Impeccable (when `quality.useImpeccable` is true)

`critique`, `audit`, `polish` and `facelift`, and the design checks in `migrate` phase 10, run on
Impeccable, a separate skill by Paul Bakaus that wp2next does not install with itself. Do this step
even when `companions.autoOffer` is `false`; skip it only when `quality.useImpeccable` is `false`.

1. Detect it as in `references/impeccable.md` → "Detect it (doctor)". Installed and 4.4 or newer:
   say so in one line and move on. Older: offer the update command from the same file.
2. Missing: say plainly that those commands need it to work fully (without it they fall back to a
   shorter built-in checklist), and that it is free and open source (Apache-2.0). Give the install
   for `agent.primary` from `references/impeccable.md` → "Install" (Claude desktop app: the user adds
   it through the app's own plugin screens; or `npx impeccable install` in a terminal, outside any
   repo), plus the telemetry note from "Telemetry". Ask before running anything; one yes covers one
   command. After an install, the AI tool has to be reloaded before it sees the skill.
3. If the user says no, keep `quality.useImpeccable` true only if they want to be asked again when a
   command needs it; otherwise set it to `false` so every command uses the fallback without asking:

```bash
$PY "$C" set quality.useImpeccable false
```

## 6. Run doctor

Run `references/commands/doctor.md` with the new config. If doctor finds missing tools, list them
and ask whether to install now or later; init itself is done either way. Every site wp2next builds
runs on Node 24 LTS and pnpm 11 (pinned `pnpm@11.10.0`), so the usual machine fixes are
`fnm install 24` (or `nvm install 24`; Windows: `winget install --id OpenJS.NodeJS.24 -e`) and
`npm install -g pnpm@11.10.0` (not Corepack, not `@latest`). On Windows, doctor's "Windows (native)
only" rows come first (PowerShell 7, execution policy, Python launcher, Git for Windows): the user
runs those fixes in a terminal (in the desktop app: the terminal pane, **Ctrl+`**), and the desktop
app has to be quit and reopened before it sees a new PATH.

## 7. Finish

Tell the user, in three lines or fewer:
- where the config lives (`config.py path`) and that `wp2next init` can be re-run any time;
- the doctor summary (ok / to fix), the wp2next version and install method;
- which companion skills were installed, and whether Impeccable is installed (`doctor` re-checks both);
- the next step: `wp2next migrate <site>` (or `wp2next help`).

`init` saves defaults only. Per-site answers are asked by `migrate` and saved to that site's
`wp2next.json`: confirming the tracking stack and consent banner (pre-filled from these defaults),
form destinations and their HubSpot form GUIDs or monday.com board IDs, tracking IDs, the AI-crawler
policy (`seo`), compliance regions and industry (`compliance`), and handoff dates (`handoff`).

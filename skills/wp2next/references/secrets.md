# Secrets (agent reference)

Every secret goes through `scripts/secrets.py` (Python 3 standard library), written `$S` = `$PY
"$SKILL/scripts/secrets.py"` (SKILL.md §1). It reads the backend and namespace from config, so the
same commands work with any password manager and in any shell (bash, PowerShell, cmd).
`scripts/secrets.sh` is a thin wrapper that forwards to it, kept only for old instructions. Below,
`secrets.py <verb>` is short for `$S <verb>`. Human setup guide: `docs/guides/secrets.md` in the wp2next repo.

## Rules

- **Never print a value.** No `cat .env*`, no `echo $TOKEN`, no `op read`/`environment read`/`vercel env pull`
  output in the transcript. Print names and lengths only.
- **Never pass a value as an argument** (`KEY=VAL cmd`, `--value`, `--field x=VAL`): `ps` and shell
  history can see it. Values go in on stdin: `secrets.py put KEY` (generate the value in the same pipeline
  or script). There is no `get` verb on purpose.
- **Generate inside the store pipeline.** A token printed or lost is a token to revoke:
  `$PY "$SKILL/scripts/fsutil.py" random-hex 32 | $S put SANITY_REVALIDATE_SECRET` (works in bash and PowerShell).
- **Deploy-time values also go to Vercel** (`secrets.py push-vercel KEY...`). The secret store stays the
  source of truth; Vercel Secret-type values can't be read back.
- **A value only the user has** (an API key from a dashboard) goes in through the hidden prompt, and the
  *user* runs `put`. Your Bash/PowerShell tool has no terminal, so `put KEY` without a pipe reads empty
  stdin and exits "empty value": never run it yourself. Give the user the exact command with the Python
  command and absolute script path written out (no `$PY`, `$SKILL`, `${CLAUDE_SKILL_DIR}`, `~` or `&&`):
  macOS/Linux `python3 "/Users/<you>/.claude/…/scripts/secrets.py" put RESEND_API_KEY`; Windows (PowerShell)
  `py -3 "C:\Users\<you>\.claude\…\scripts\secrets.py" put RESEND_API_KEY`, with a separate
  `Set-Location "<project folder>"` line first. Claude desktop: they run it in the Code tab's terminal pane
  (Ctrl+`); other tools: a second terminal window. On Windows use Windows Terminal or that pane, not the
  mintty "Git Bash" window, where native Python sees no terminal and echoes the value (or prefix `winpty`).
- `NEXT_PUBLIC_*` is shipped to the browser. Never put a token under that prefix.
- `.gitignore` covers `.env`, `.env.*`, `!.env.example` before the first commit. `.env.example` holds names, never values.
- Least-privilege tokens (Sanity Editor not Admin, fine-grained GitHub PATs). Rotate bootstrap tokens after launch.

## Verbs

Run from the project repo (config is found by walking up to `wp2next.json`).

| Command | Does |
|---|---|
| `secrets.py put KEY` | Store KEY. Value from stdin (trailing newlines dropped) or a hidden prompt on a terminal. |
| `secrets.py has KEY` | Exit 0 if stored, 1 if not. Silent. |
| `secrets.py list` | Key names, one per line. |
| `secrets.py run -- CMD ARGS` | Run CMD with every project secret in its environment (backend's native runner where one exists). |
| `secrets.py env-file PATH` | Write all secrets to PATH as dotenv (mode 600 on macOS/Linux). Refuses if git would commit PATH (`WP2NEXT_ALLOW_UNIGNORED=1` overrides). Replaces only the store's keys in an existing file; every other line is kept as it was. Exit 1 if a value could not be written (see "Dotenv quoting"). |
| `secrets.py push-vercel [KEY...]` | Copy keys (default all) to the linked Vercel project: Secret type in production + preview, Config in development and for `NEXT_PUBLIC_*`. Run where `.vercel/` is. |
| `secrets.py info` | Backend, namespace, where values live. No values. |

Prefer `run` over `env-file`. Use `env-file` only for tools that insist on a file (Next.js dev server reading
`apps/web/.env.local`, Sanity CLI reading `apps/studio/.env`), and only for backends without native mounts.

## Configuration

| Setting | Env override | Config key | Default |
|---|---|---|---|
| Backend | `WP2NEXT_SECRETS_BACKEND` | `secrets.backend` | `dotenv` |
| Namespace | `WP2NEXT_SECRETS_NAMESPACE` | `secrets.namespace` | `wp2next/{code}` (`{code}` from `wp2next.json` `code` or `WP2NEXT_CODE`) |
| Account | `WP2NEXT_SECRETS_ACCOUNT` | `secrets.account` | 1Password account (sign-in address or ID) |
| Vault | `WP2NEXT_SECRETS_VAULT` | `secrets.vault` | 1Password default vault |
| Environment ID | `WP2NEXT_SECRETS_ENVIRONMENT_ID` | `secrets.environmentId` | unset; set = 1Password Environments mode |
| Project | `WP2NEXT_SECRETS_PROJECT` | `secrets.project` | Bitwarden project ID / Doppler project / Infisical project ID |
| Config | `WP2NEXT_SECRETS_CONFIG` | `secrets.config` | Doppler config |
| Env | `WP2NEXT_SECRETS_ENV` | `secrets.env` | Infisical environment, `dev` |
| Record | `WP2NEXT_SECRETS_RECORD` | `secrets.record` | Keeper record UID |
| Dotenv store | `WP2NEXT_DOTENV_STORE` | — | `${XDG_CONFIG_HOME:-~/.config}/wp2next/secrets/<namespace>.env` |
| Vercel envs | `WP2NEXT_VERCEL_ENVIRONMENTS` | — | `production preview development` |
| Vercel scope | `WP2NEXT_VERCEL_SCOPE` | `vercel.team` | linked project's team |

Env overrides win over config. Set config with `$PY scripts/config.py set secrets.backend keychain`
(user default) or `... --project` (this site).

**Per-site keys.** `secrets.record` (keeper), `secrets.project` (bitwarden, doppler, infisical),
`secrets.config` (doppler), `secrets.env` (infisical) and `secrets.environmentId` / `secrets.vault`
(1password) identify one site's store. Always write them with `--project`, never to the user config:
keeper and bitwarden ignore `secrets.namespace`, so a record or project ID in the user config would make
every site share one store and overwrite each other's `SANITY_AUTH_TOKEN`. Only `secrets.backend`,
`secrets.account` (1password) and the `secrets.namespace` pattern belong in the user config. `put`
on keeper/bitwarden dies until its per-site key is set, so ask for it in migrate group C (accounts),
before phase 7. Record the backend and namespace (never values) in the
client CLAUDE.md → Deployment → Secrets.

## Where each secret lives

| Value | Store | Also in Vercel |
|---|---|---|
| `NEXT_PUBLIC_SANITY_PROJECT_ID`, `NEXT_PUBLIC_SANITY_DATASET`, `NEXT_PUBLIC_SANITY_API_VERSION`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_DISABLE_ANALYTICS=1` | yes | yes |
| `SANITY_STUDIO_PROJECT_ID`, `SANITY_STUDIO_DATASET` | yes | no (Studio only) |
| `SANITY_REVALIDATE_SECRET` | yes | yes |
| `FORMS_SOURCE`; resend: `RESEND_API_KEY` (secret), `FORMS_FROM`, `FORMS_TO`; hubspot: `HUBSPOT_SK` (secret); monday: `MONDAY_API_TOKEN` (secret); webhook: `FORMS_WEBHOOK_URL`, `FORMS_WEBHOOK_TOKEN` (both secret). Only the names for `forms.destinations` (`references/forms.md`) | yes | yes |
| `FORMS_DESTINATIONS` (optional override of `forms.destinations`; set `resend` on Preview when a CRM is configured) | no | Preview only, usually |
| HubSpot form GUIDs, monday.com board/group/column ids | **no**: public IDs in `wp2next.json` (`forms.hubspot.forms`, `forms.monday.boards`), compiled into `apps/web/src/lib/forms/config.ts` by `config.py forms-config` | no |
| `WP2NEXT_BRAND_ROUTE`, `WP2NEXT_COMPONENTS_ROUTE` (`on`/`off`, from `wp2next.json` `routes`; unset = `auto`) | no: plain settings, set with `vercel env add` per environment | yes, only where they differ from `auto` |
| Pre-2.0 projects only: `FORMS_PROVIDER`, `HUBSPOT_PORTAL_ID`, `HUBSPOT_FORM_GUID[_<TYPE>]` | yes | until `upgrade` replaces them |
| `SANITY_AUTH_TOKEN` (deploy-studio role), `SANITY_DEV_API_TOKEN` (editor role, seeds) | yes | no |
| WordPress application password, personal GitHub/Vercel tokens | yes | no |

## Backends

Each section: what the store is, what to set, caveats. Commands verified against vendor docs 2026-12;
backends marked *untested* were not run end to end by wp2next's authors.

### dotenv (default, no tools needed)

Store: one file **outside the repo**, mode 600 on macOS/Linux (on Windows it sits in your user
profile, which only your account can read) (`secrets.py info` shows the path). `env-file` copies it into
the repo where a tool needs it. Editing the store file by hand is fine for the human; agents never open it.
Any value can be stored (values no dotenv quoting can hold are kept base64-encoded in the store, which
only `secrets.py` reads).

### Dotenv quoting (`env-file`)

Next.js (`@next/env`), the Sanity CLI and Vite read `.env` files with npm `dotenv` + `dotenv-expand`.
dotenv unescapes only `\n`/`\r` inside double quotes, and dotenv-expand expands `$NAME` and `${NAME}`
even inside single quotes, turning `\$` into a literal `$`. So `env-file` writes:

| Value contains | Written as |
|---|---|
| only `A-Z a-z 0-9 _ . / : @ + = , % ~ - \` | `KEY=value` |
| no `'` | `KEY='value'` (newlines kept as real newlines; `$` → `\$`) |
| `'` but no backtick | ``KEY=`value` `` (same rules) |
| `'` and a backtick, no `"` | `KEY="value"` (newline → `\n`; `$` → `\$`) |
| `'`, a backtick and `"`; or ends with `\` | not written: the key is named, exit 1. Use `secrets.py run -- CMD` for it |

Tested (checked 2026-12) by writing `pa$word`, `x${HOME}y`, `a\$b`, `C:\path`, `it's "quoted" $HOME`,
multi-line PEM-style values, `a#b c`, padded spaces and non-ASCII text, then loading the file with
`loadEnvConfig` from `@next/env` 16.4.6: every value read back exactly, and a hand-written
`OTHER=${KEY}-x` line in the same file was kept and still expanded. To re-check after a Next.js
upgrade: make an empty folder `<tmp>` (gitignored, or outside the repo; on Windows use a real Windows
path such as `%TEMP%\wp2next-t`, not `/tmp`, which Git Bash and Node resolve differently), then
`secrets.py env-file <tmp>/.env.local` and
`node -e "const {loadEnvConfig}=require('@next/env');const e=loadEnvConfig(process.argv[1],true).combinedEnv;console.log(Object.keys(e).length)" "<tmp>"`
from `apps/web` and compare with `secrets.py run -- node -e '…'` without printing values
(compare hashes, e.g. `require('crypto').createHash('sha256').update(v).digest('hex')`). Delete the file after.

### keychain (macOS, built in)

macOS only: `secrets.py` stops with an error on Windows and Linux; pick another backend there.

Store: login keychain, one generic password per key, service `<namespace>/KEY`, account `$USER`. `put`
feeds `security -i` on stdin, so the value never hits argv. No newlines in values. `run` reads each item
and execs the command. List items: Keychain Access → search the namespace.

### vercel (Vercel env as the source of truth)

Store: the linked project's env vars (run in the directory with `.vercel/`). `put` = `vercel env add
--force --yes` per environment from stdin. `run` = `vercel env run -e development` (Development values are
Config type, so readable). Secret-type values can't be pulled back: keep a copy elsewhere if losing one hurts.
`env-file` returns only Development values. `--environment` on `env add` needs Vercel CLI ≥ 64.6.0.

### 1password

Two modes. Prefer **Environments** when the account has them; otherwise the **vault item** mode.

**Vault item mode** (no `secrets.environmentId`): one Secure Note titled `<namespace>`, one concealed
field per key. `put` writes a JSON template to a mode-600 temp file and runs `op item edit|create
--template` (1Password's documented safe route; field assignments in argv are not), then deletes it.
`run` builds an `op://<vault>/<item>/<KEY>` reference file and calls `op run --env-file` (output masked).
Needs `op` signed in (desktop app → Settings → Developer → Integrate with 1Password CLI). *Untested.*

**Environments mode** (`secrets.environmentId` set) — the recipe:

- **Write via the MCP, read via the CLI.** Creating an Environment, adding variables and mounting `.env`
  files go through the 1Password MCP server; the CLI can only read (`op environment read`,
  `op run --environment`, CLI 2.40 beta at the time of writing: macOS `brew install --cask 1password-cli@beta`;
on Windows get the beta from 1Password's CLI download page, UNVERIFIED whether winget carries it).
  So `secrets.py put` refuses in this mode; `list`, `has`, `run`, `env-file`, `push-vercel` work.
- **MCP install.** Desktop app: Settings → Developer → Integrate with MCP clients (and Labs → MCP Server
  on builds that still gate it). Claude desktop app: **Customize → Plugins → Add → Add marketplace**
  `1Password/1password-claude-plugin`, install `1password`, start a new session (UNVERIFIED in the
  Code tab; fallback: the terminal commands next). Claude Code in a terminal: `/plugin marketplace add
  1Password/1password-claude-plugin`, `/plugin install 1password@1password`, restart, check `/mcp`. Codex (macOS/Linux): MCP servers → Add
  server → command `1password-mcp`. Cursor: "1Password Developer Tools" plugin. Stdio only. If the server
  isn't loaded in the session, drive `1password-mcp` over stdio JSON-RPC from a small Node script
  (initialize → tools/call).
- **Tools:** `authenticate`, `list_environments`, `create_environment {accountId, environmentName}`,
  `append_secrets {accountId, environmentId, secrets: [{name, value, concealed}]}`, `list_secrets` (names
  only; the server never returns values), `create_local_env_file {accountId, environmentId,
  environmentName, mountPath}`, `list_local_env_files`, `rename_environment`.
  - `accountId` is the account UUID: `op account list --format json` → `account_uuid`.
  - Authorization is per server process: call `authenticate` in the same process as the write, or it fails
    with `Missing required scope: environments:create`.
  - `authenticate` binds to whichever account the desktop app authorized for MCP. Check `account_id` in the
    script and stop before creating any token if it's wrong; the user revokes that authorization in the app
    and authenticates again.
- **Create:** Environment named `<namespace>` (e.g. `wp2next/acme`). Store its ID with
  `$PY scripts/config.py set secrets.environmentId <id> --project`. Never create vault items for env
  vars in this mode.
- **Write tokens:** generate Sanity tokens (`pnpm --filter @{code}/studio exec sanity tokens create "<label>" --role <role> -p <projectId>
  --json`; there is no `tokens add`; the value is in `token` (older builds: `key`), so read
  `j.token ?? j.key` and fail loudly if missing) and random secrets inside the same Node
  script that calls `append_secrets`; mark them `concealed: true`; print names and lengths only.
- **Mount:** `create_local_env_file` at `apps/web/.env.local` and `apps/studio/.env`. Mounts are named
  pipes (`prw-------`) served by the app on read: gitignored, never edited, readable only while the app runs
  unlocked. If a mount path was ever committed, `git rm --cached` it first. Mac and Linux only. After one
  approval any local process can read the mount until 1Password locks. Vite-style watchers can loop on the
  FIFO: ignore `**/.env`. Mount limit: 25 per device (checked 2026-12,
  https://www.1password.dev/environments/local-env-file/; older app builds capped at 10 and fail with
  "Per-device local .env file limit reached"). Over the limit: skip mounts, default the public Sanity IDs in
  `env.ts` / `sanity.cli.ts`, and use `secrets.py run --`.
- **Read:** `secrets.py run -- CMD` = `op run --environment <id> [--account A] -- CMD`. Reads reuse the
  desktop-app session (~2 s, no repeated Touch ID) while the app is unlocked.
- **Legacy vault item** holding env vars: migrate its values into the Environment in one script (read with
  `op read`, write with `append_secrets`), then delete the item after the user confirms.
- An admin must enable the Environments policy on business accounts. Pricing: no free plan, 14-day trial
  (checked 2026-12, https://1password.com/pricing/password-manager).

### doppler

Store: Doppler project/config (`secrets.project` + `secrets.config`, or the directory's `doppler setup`).
`put` = stdin into `doppler secrets set KEY --silent`. `run` = `doppler run --`. *Untested.*

### infisical

Store: project (`secrets.project` or `.infisical.yaml` from `infisical init`), env `secrets.env` (default
`dev`), path `/`. `put` writes the value to a mode-600 temp file and uses `KEY=@file` with
`infisical secrets-manager secrets create|update`. `run` = `infisical sm run --env=… --`. *Untested.*

### bitwarden (Secrets Manager, `bws`)

Store: project `secrets.project`; auth via `BWS_ACCESS_TOKEN` (machine account, project-scoped).
**`bws` only accepts values in argv**: `put` warns; use it on a trusted single-user machine. `run` =
`bws run --project-id … -- "<cmd>"`. The Password Manager CLI (`bw`) is not supported: use `dotenv` or
`keychain` instead. *Untested.*

### keeper (Keeper Secrets Manager, `ksm`)

Store: one record (`secrets.record` UID), one custom field per key. **`ksm` only accepts values in
argv**: `put` warns. `run` exports `keeper://<UID>/custom_field/<KEY>` references and calls `ksm exec`.
Needs a Business account with Secrets Manager enabled. *Untested.*

### Not supported as backends

LastPass, Dashlane, Proton Pass and the Bitwarden password-manager CLI: no safe non-interactive write
path, or none documented. Keep values there for the human, and use `dotenv` or `keychain` for wp2next.

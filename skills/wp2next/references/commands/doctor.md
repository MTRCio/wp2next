# wp2next doctor

Check that this machine can run a migration: tools, versions, logins, MCP servers, companion skills,
Lighthouse, forms and CRM keys (names only), internal routes, SEO and content scripts, the wp2next
version and duplicate installs, config. Read-only:
never install, log in, or change anything without the user's yes. Never print a secret, token or
`.env` content; checks below print names, versions and pass/fail only.

`$SKILL` = this skill's folder (SKILL.md §1). Docs base: `https://github.com/MTRCio/wp2next/blob/main/docs/`
(written `docs/<file>` below; always print the full URL to the user).

Arguments: `doctor` (machine checks), `doctor <site>` (also checks that Local site), `doctor --fix`
(after the report, offer to run each fix one at a time, each with its own yes).

## 1. Load config

```bash
$PY "$SKILL/scripts/config.py" validate
$PY "$SKILL/scripts/config.py" show
```

Use `secrets.backend`, `paths.localSitesDir`, `agent.primary`, `quality.useImpeccable`,
`companions`, `install.method` from it.
Invalid config is a FAIL with the errors listed; fix: `wp2next init` (docs/reference/config.md).

## 2. Run the checks

Run them in one or two batched shell calls. Avoid bare `*` globs: in zsh a glob that matches nothing
aborts the whole command, so use `find` or Python as below. Commands are bash unless the row says
otherwise; in PowerShell use the Windows form given, or translate (SKILL.md §1b). Find the OS first
(`$PY -c "import platform;print(platform.system(), platform.release(), platform.version())"`) and run
the "Windows" section below on Windows.

**Quiet check** (`quiet <cmd> <args>` in the tables): runs a command, hides its output and prints only
`ok` or `fail`, in any shell: `$PY -c "import shutil,subprocess,sys;a=sys.argv[1:];r=subprocess.run([shutil.which(a[0]) or a[0]]+a[1:],capture_output=True);print('ok' if r.returncode==0 else 'fail')" <cmd> <args>`. Each check: OK, WARN (works, but fix soon) or FAIL
(blocks `migrate`). Do not stop at the first failure.

### Required tools

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| Node.js | `node -v` | major **24** (OK: Node 24 is the toolchain baseline; the scaffold pins `.nvmrc` 24 and `engines.node` `>=24 <25` in the root and `apps/web` `package.json`). Another even major WARN: wp2next projects and every tool it runs (Next.js 16, the Sanity CLI, `npx skills`, the bundled scripts) expect Node 24, the toolchain baseline. Odd major (23, 25) WARN: not an LTS line. Below 24 FAIL: the scaffold's `engines.node` is `>=24 <25`, so older Node can't install or build a wp2next project; install Node 24 | `fnm install 24`, then `fnm default 24` (recommended, with `fnm env --use-on-cd` so `.nvmrc` switches it) or `nvm install 24`, then `nvm use 24`. Windows: `winget install --id OpenJS.NodeJS.24 -e`, or fnm (`winget install Schniz.fnm`). Never `OpenJS.NodeJS.LTS` or "install LTS": that is Node 26 now (checked 2026-12). One Node manager only | docs/start/2-install-wp2next.md |
| pnpm | `pnpm -v` run from the home folder (bash `(cd ~; pnpm -v)`, PowerShell `Push-Location ~; pnpm -v; Pop-Location`): the global one, since inside a project pnpm 11 runs the project's pinned version | 11.x (OK; recommended exactly 11.10.0, the version the scaffold pins); 11.x other than 11.10.0: note it, still OK (a project runs its pin). < 11 WARN: outside a project it can't handle pnpm 11 settings (`allowBuilds`); inside one a recent pnpm 9/10 switches itself to the pinned 11.10.0, which is why this check runs in `~` | `npm install -g pnpm@11.10.0` (not Corepack: Node stops bundling it from v25; never `pnpm@latest`, that is pnpm 12). Windows: if `pnpm` "cannot be loaded because running scripts is disabled", the execution policy blocks npm's `.ps1` shims (Windows section) | docs/guides/quick-start.md#toolchain |
| Python | `$PY -c "import sys;print(sys.version.split()[0])"` with `$PY` resolved as in SKILL.md §1 (`python3`, `python`, `py -3`: the first that runs) | ≥ 3.9 | macOS: `xcode-select --install` or `brew install python`; Linux: package manager; Windows: the Python install manager from python.org (`winget install 9NQ7512CXL7T -e`, then `py install --configure -y`) or `winget install Python.Python.3.13`. A `python3` that opens the Microsoft Store or prints "Python was not found" is the Store alias: wp2next then uses `py` (Windows section) | docs/start/2-install-wp2next.md, docs/guides/windows.md |
| git | `git --version` | present | macOS: `xcode-select --install`; Windows: `winget install Git.Git` (Git for Windows; also gives Claude Code Git Bash) | docs/start/2-install-wp2next.md |
| GitHub CLI | `gh --version` | present | `brew install gh` (macOS); Windows: `winget install GitHub.cli`; others: https://cli.github.com | docs/guides/mcp-and-cli.md |
| Vercel CLI | `vercel --version` | present | `npm i -g vercel` (or pnpm/yarn/bun) | docs/guides/mcp-and-cli.md |
| Sanity CLI | Inside a project: `pnpm --filter @{code}/studio exec sanity --version` (the Studio's own copy). Outside any repo: `npx -y sanity@latest --version` | prints a version (no global install needed) | Runs on Node 24 (the toolchain baseline); fix Node first. Inside a project with no `node_modules`: `pnpm install` | docs/guides/mcp-and-cli.md |
| curl | `curl --version` (PowerShell: `curl.exe --version`) | present | package manager; Windows 10 and 11 ship `curl.exe` | docs/start/2-install-wp2next.md |
| File helpers | `$PY "$SKILL/scripts/fsutil.py" which git` | prints a path | Missing `fsutil.py` = incomplete install: `wp2next update`. wp2next copies files with `fsutil.py copy-tree`, so `rsync` is not needed (not even on Windows) | docs/guides/updating.md |

### Project toolchain (inside a project only)

Run from the repo root. Any WARN here is fixed by `wp2next upgrade` (§4b "Toolchain") or by hand.

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| `.nvmrc` | `node -p "require('fs').readFileSync('.nvmrc','utf8').trim()"` | `24` | write `24` to `.nvmrc` (LF, your file tool); delete `.node-version` and any `volta` block (WARN if either exists) | docs/guides/quick-start.md#toolchain |
| Node engines | `node -p "[require('./package.json').engines?.node, require('./apps/web/package.json').engines?.node].join(' / ')"`, then `grep -l '"engines"' apps/*/package.json packages/*/package.json` | `>=24 <25 / >=24 <25`, and the grep lists only `apps/web/package.json` | Set `"engines": {"node": ">=24 <25"}` in the root `package.json` and in `apps/web/package.json` (the deployed app: Vercel's Root Directory is `apps/web`, and it reads Node from there); remove `engines` from every other package (WARN if one has it) | docs/guides/quick-start.md#toolchain |
| Pinned pnpm | `node -p "require('./package.json').packageManager"` | `pnpm@11.10.0` (OK); another `pnpm@11.x` WARN (pin 11.10.0); `pnpm@9`/`pnpm@10` or missing WARN (project not on pnpm 11 yet) | `wp2next upgrade` (§4b), or set `"packageManager": "pnpm@11.10.0"` and reinstall | docs/guides/updating.md |
| Running node matches | `node -v` here vs `.nvmrc` | same major | `fnm use` / `nvm use` in the repo | docs/guides/quick-start.md#toolchain |
| `allowBuilds` | `grep -c '^allowBuilds:' pnpm-workspace.yaml; grep -c 'set this to true or false' pnpm-workspace.yaml` | `1`, then `0` | Missing: WARN, add the block from `migrate.md` phase 3. A placeholder left by `pnpm install`: decide `true`/`false` with a reason | docs/guides/updating.md |
| Old pnpm settings | `node -p "Object.keys(require('./package.json').pnpm\|\|{}).join(',')"` | empty | WARN: pnpm 11 ignores the `"pnpm"` field; move the keys to `pnpm-workspace.yaml` (`upgrade` §4b) | docs/guides/updating.md |
| One lockfile | `node -e "for (const f of ['package-lock.json','yarn.lock','bun.lock','bun.lockb']) if (require('fs').existsSync(f)) console.log(f)"` | nothing | WARN: delete them; `pnpm-lock.yaml` is the only lockfile | docs/guides/updating.md |
| Line endings | `git check-attr text eol -- package.json` | `.gitattributes` exists with `* text=auto eol=lf` (the check prints `eol: lf`) | WARN (on Windows a CRLF checkout breaks shell scripts and the CLAUDE.md rules check): add `.gitattributes` from `references/scaffold.md`, then `git add --renormalize .` and commit | docs/guides/windows.md |

### Logins (names only; never print tokens)

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| GitHub | bash: `gh auth status 2>&1 \| grep -E 'Logged in\|account'`; PowerShell: `gh auth status 2>&1 \| Select-String 'Logged in\|account'` | logged in; note the account | `gh auth login` (user runs it; browser flow) | docs/guides/mcp-and-cli.md |
| GitHub owner | `gh api user/orgs --jq '.[].login'` | contains `github.owner` when `github.ownerType` is `org` | Ask an org owner to add the user, or fix `github.owner` | docs/guides/accounts-and-plans.md |
| Vercel | `vercel whoami` | prints a username | `vercel login` | docs/guides/mcp-and-cli.md |
| Vercel team | `vercel teams ls` | lists `vercel.team` (if set) | `vercel switch <team>` or fix `vercel.team` | docs/guides/accounts-and-plans.md |
| Sanity | Inside a project: `quiet pnpm --filter @{code}/studio exec sanity projects list`. Outside any repo: `quiet npx -y sanity@latest projects list` | `ok` | `pnpm --filter @{code}/studio exec sanity login` (outside a repo: `npx sanity@latest login`) | docs/guides/mcp-and-cli.md |

`gh auth status` prints a masked token line on some versions; filter as above, never show it raw.

### Secret store (`secrets.backend`)

| Backend | Tool check | Login check | Install / sign in | Doc |
|---|---|---|---|---|
| 1password | `op --version` | `quiet op account list` | `brew install 1password-cli` (Windows: see the guide); 1Password app → Settings → Developer → "Integrate with 1Password CLI" | docs/guides/secrets.md |
| keeper | `$PY "$SKILL/scripts/fsutil.py" which ksm` | `quiet ksm profile list` | `pip3 install 'keeper-secrets-manager-cli[keyring]'` (Python 3.10+), then `ksm profile init` with a one-time token the user pastes | docs/guides/secrets.md |
| bitwarden | `bws --version` | `$PY -c "import os;print('set' if os.environ.get('BWS_ACCESS_TOKEN') else 'unset')"` | macOS/Linux: `curl https://bws.bitwarden.com/install \| sh` (Windows: see the guide); machine-account token in `BWS_ACCESS_TOKEN` | docs/guides/secrets.md |
| doppler | `doppler --version` | `quiet doppler me` | `brew install gnupg`, then `brew install dopplerhq/cli/doppler` (Windows: see the guide); `doppler login` | docs/guides/secrets.md |
| infisical | `infisical --version` | shim check below (no token-free status command found) | `brew install infisical/get-cli/infisical`; `infisical login` | docs/guides/secrets.md |
| keychain | `command -v security` (macOS only) | built in | FAIL on Linux and Windows (`secrets.py` refuses it there): pick another backend | docs/guides/secrets.md |
| vercel | same as Vercel CLI above | same as Vercel login | — | docs/guides/secrets.md |
| dotenv | none | none | WARN once: least safe option; keep files gitignored. On Windows the store file is protected by your user profile's permissions, not by mode 600 | docs/guides/secrets.md |

Then, inside a project (a `wp2next.json` exists), run the shim end to end (names only):

```bash
$S info
$S list     # names only; exit 0 = reachable. Report the count, not the names, unless asked
```

Outside a project skip the shim check (its namespace needs the site code).

### Local (WordPress source)

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| Local app | macOS: `ls -d /Applications/Local.app`; Windows: `Test-Path "$env:LOCALAPPDATA\Programs\Local\Local.exe"` (UNVERIFIED default path; if false, check the Start menu or ask the user); Linux: ask the user | present | Download from https://localwp.com (free) | docs/guides/wordpress-into-local.md |
| Sites folder | `$PY -c "import os,sys;d=os.path.expanduser(sys.argv[1]);print([e.name for e in os.scandir(d) if e.is_dir()] if os.path.isdir(d) else 'missing')" "<paths.localSitesDir>"` (any shell; default `~/Local Sites`, on Windows `C:\Users\<you>\Local Sites`) | at least one site folder | Pull or import the site into Local | docs/guides/wordpress-into-local.md |
| Site running (`doctor <site>` only) | `curl -sk -o /dev/null -w "%{http_code}" https://<slug>.local/` (PowerShell: `curl.exe` and `-o NUL`) | `200` (or a 301/302 to itself) | Start the site in Local. Windows: a `.local` name that doesn't resolve means Local couldn't write the hosts file (`C:\Windows\System32\drivers\etc\hosts` must not be read-only) | docs/guides/wordpress-into-local.md |
| Site database (`doctor <site>` only) | `$PY "$SKILL/references/export-wp.py" --site "<paths.localSitesDir>/<slug>" --sql "SELECT 1"` (any shell; `--print-connection` shows how it tried, never the password) | prints a one-row table | Site stopped, or not created by Local (see REST-only fallback). Windows: MySQL is TCP only and the port can change after Local restarts: add `--port <port>` from Local → the site → **Database** | docs/guides/wordpress-into-local.md |

No Local and no local copy is a WARN, not a FAIL: the REST-only path in
`references/playbooks/block-themes-rest.md` still works.

### Browser tooling

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| Playwright Chromium | `$PY -c "import glob,os;print([p for d in ('~/Library/Caches/ms-playwright','~/.cache/ms-playwright','~/AppData/Local/ms-playwright') for p in glob.glob(os.path.join(os.path.expanduser(d),'chromium-*'))][:1])"` (any shell) | a folder is listed. Native Windows 10: WARN, Playwright supports Windows 11+ (and WSL) only | Inside the project after phase 3: `pnpm --filter @{code}/web exec playwright install chromium` (WARN before phase 3, not FAIL) | docs/start/2-install-wp2next.md |

### Lighthouse (for phase 4/9 baselines, `optimize`, `upgrade`, `status`)

`scripts/lighthouse.mjs` needs `lighthouse` and `chrome-launcher` in the project and a Chrome or
Chromium it can launch (`--chrome`, else `CHROME_PATH`, an installed Chrome, or Playwright's
Chromium). Missing is WARN, never FAIL.

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| Chrome / Chromium | macOS: `test -d "/Applications/Google Chrome.app"`; Linux: `command -v google-chrome chromium chromium-browser`; Windows: `Test-Path "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"` (or under `$env:LOCALAPPDATA\Google\Chrome\Application`); or the Playwright Chromium row above | one found | Install Google Chrome (https://www.google.com/chrome/), or rely on Playwright's Chromium | docs/guides/mcp-and-cli.md |
| Lighthouse packages (inside a project) | `node -e "require.resolve('lighthouse');require.resolve('chrome-launcher');console.log('ok')"` (repo root) | `ok` | `pnpm add -D -w lighthouse chrome-launcher` (with the user's yes). Outside a project: skip, it is added per project | docs/guides/mcp-and-cli.md |
| Field data key (optional, inside a project) | `$S has PSI_API_KEY` (exit 0 = present) | present, or skipped | Optional: without it `--psi` field data is skipped. Store with `secrets.py put PSI_API_KEY` | docs/guides/secrets.md |

### Compliance tooling (for `compliance`)

`compliance` drives a real browser to see which trackers fire and runs axe-core for WCAG 2.2 AA.
Both are WARN when missing, never FAIL: `migrate` does not need them, and the manual checklist still
works without them.

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| Playwright Chromium | same check as above | a folder exists | Same fix as above; outside a project: `npx -y playwright@latest install chromium` | docs/guides/compliance.md |
| axe-core for Playwright (inside a project) | `pnpm --filter @{code}/web exec node -e "require.resolve('@axe-core/playwright');console.log('ok')"` | `ok` | `pnpm --filter @{code}/web add -D @axe-core/playwright` (with the user's yes) | docs/guides/compliance.md |

Outside a project, skip the axe-core row and say it is added per project the first time
`compliance` runs. No CMP check: the consent banner is a hosted service chosen in the interview
(`tracking.cmp`), so there is nothing to install locally.

### Forms, email and CRM (inside a project)

Which keys a site needs depends on `forms.destinations` (older projects: `forms.provider`, read as a
one-item list). Check presence only, through the secret store: `has` prints nothing and only sets the
exit code. Never `get`, `cat` or echo a value.

```bash
$PY "$SKILL/scripts/config.py" get forms.destinations --project     # exit 1 = unset: then get forms.provider
$S has RESEND_API_KEY      # exit 0 = present, 1 = missing; one call per name:
# FORMS_FROM FORMS_TO HUBSPOT_SK MONDAY_API_TOKEN FORMS_WEBHOOK_URL
```
Each line works in bash and PowerShell (PowerShell: the exit code is in `$LASTEXITCODE`). In bash
you may loop: `for k in …; do $S has "$k" && echo "$k present" || echo "$k missing"; done`.

| Destination | Needs (names) | OK when | Fix | Doc |
|---|---|---|---|---|
| `resend` | `RESEND_API_KEY`, `FORMS_FROM`, `FORMS_TO` | all present | Resend account owned by the client, sending domain verified, sending-only key: `secrets.py put RESEND_API_KEY` (hidden prompt). `FORMS_FROM`/`FORMS_TO` are not secret but are stored the same way so they reach Vercel env | docs/guides/forms-and-crm.md |
| `hubspot` | `HUBSPOT_SK` | present; form GUIDs in `wp2next.json` `forms.hubspot.forms` | HubSpot service key with the `forms` and `crm.objects.contacts.write` scopes: `secrets.py put HUBSPOT_SK` | docs/guides/forms-and-crm.md |
| `monday` | `MONDAY_API_TOKEN` | present; board and group IDs in `wp2next.json` `forms.monday.boards` | Token from a monday.com user the client owns: `secrets.py put MONDAY_API_TOKEN` | docs/guides/forms-and-crm.md |
| `webhook` | `FORMS_WEBHOOK_URL` (`FORMS_WEBHOOK_TOKEN` optional) | present | `secrets.py put FORMS_WEBHOOK_URL` | docs/guides/forms-and-crm.md |

Missing keys are WARN before phase 8 and FAIL from phase 11 (infrastructure) on, because the
deployed form would fail. A key that is stored but not listed in `forms.destinations` is fine (say
"not used"). When the only destination is a CRM (`hubspot` or `monday`), WARN: a failed CRM write
then loses the lead, so recommend adding `resend` first as the email safety net.

Config left over from before 2.0: `forms.provider` set and `forms.destinations` missing → WARN,
fix `$PY "$SKILL/scripts/config.py" validate --project` (it migrates the key), or `wp2next upgrade`.

### Internal routes (inside a project, after phase 3)

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| Component library route | `node -e "const fs=require('fs');for (const [d,n] of [['apps/web/src/app/components','components'],['apps/web/src/app/dev','dev-legacy']]) if (fs.existsSync(d)) console.log(n)"` | `components` | `dev-legacy` = route from before 2.0: WARN, `wp2next upgrade` moves `/dev/` to `/components/` | docs/guides/updating.md |
| Route switches | `git grep -l routeEnabled -- apps/web/src/lib/site.ts` | found | WARN: `/brand/` and `/components/` should 404 in production unless `WP2NEXT_BRAND_ROUTE` / `WP2NEXT_COMPONENTS_ROUTE` is `on`; see `references/brand.md` | docs/guides/troubleshooting.md |

### SEO and content tooling

The `seo`, `content`, `optimize` and `report` sub-commands use scripts that ship with wp2next. Check that the
install is complete and that the scripts parse (no network, nothing runs against a site):

Both lines work in bash and PowerShell:

```bash
$PY -c "import os,sys,ast;s=sys.argv[1];[print('missing references/commands/'+c+'.md') for c in 'init doctor migrate status tracking seo content critique audit polish facelift optimize compliance handoff upgrade update changelog uninstall report feedback contribute help'.split() if not os.path.exists(os.path.join(s,'references','commands',c+'.md'))];[print(f, 'ok' if os.path.exists(os.path.join(s,f)) and not ast.parse(open(os.path.join(s,f),encoding='utf-8').read()) is None else 'missing') for f in ('scripts/report.py','scripts/secrets.py','scripts/fsutil.py')]" "$SKILL"
node -e "const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');for (const f of ['scripts/seo-scan.mjs','scripts/redirect-audit.mjs','scripts/content-audit.mjs']) { const p=path.join(process.argv[1],f); if (!fs.existsSync(p)) { console.log(f+' missing'); continue } try { execFileSync(process.execPath,['--check',p]); console.log(f+' ok') } catch { console.log(f+' syntax error') } }" "$SKILL"
```

| Check | OK when | Fix | Doc |
|---|---|---|---|
| Command files | no `missing` line | FAIL: the install is incomplete; reinstall by its method (`wp2next update`) | docs/guides/updating.md |
| `seo-scan.mjs`, `redirect-audit.mjs`, `content-audit.mjs` | all `ok` | Missing: same fix. A syntax error means an older Node than 24 (the toolchain baseline); fix Node first | docs/guides/updating.md |
| `report.py`, `secrets.py`, `fsutil.py` | `ok` | Missing: same fix (`report` cannot check or draft without `report.py`; nothing touching secrets or files works without the other two). A Python `SyntaxError` here means a Python older than 3.9. Nothing is sent by this check | docs/guides/updating.md |
| Search Console data (optional) | the user has a GSC export or API access for the domain | WARN only: `seo audit` and `optimize redirects` ask for a CSV export instead | docs/guides/tracking-and-search.md |

`seo parity` reads the WordPress pages already saved in `content/rendered/` and the Next production
build, so it needs no extra tools. Playwright (above) is optional for it.

### Design tooling (impeccable, optional)

Skip when `quality.useImpeccable` is `false`. Detection, version check and install commands are in
`references/impeccable.md` → "Detect it (doctor)" and "Install". Report: installed (version) / stale
(< 4.4: `pnpm dlx impeccable update` inside a project, `npx impeccable update` outside any repo) / missing (WARN, print the install line for `agent.primary`).
When installed or recommended, add the telemetry note from `references/impeccable.md` → "Telemetry".
Doc: docs/guides/facelift.md.

### MCP servers (optional, recommended)

List configured servers by name only. Never print a config file: it can hold tokens.

| Agent | Command |
|---|---|
| Claude desktop app, Claude Code | `claude mcp list` (names, URLs, status) when the `claude` CLI is installed. The desktop app often has no CLI on PATH; it reads the same files, so list the names from them: `$PY -c "import json,os,sys;[print(k) for p in sys.argv[1:] if os.path.exists(os.path.expanduser(p)) for k in json.load(open(os.path.expanduser(p),encoding='utf-8')).get('mcpServers',{})]" ~/.claude.json .mcp.json` (names only; never print the files) |
| Codex | `codex mcp list` |
| Cursor | the same Python line with `~/.cursor/mcp.json .cursor/mcp.json` |
| Other | ask the user, or skip |

| Server | Look for | Add (Claude Code; the `claude …` commands need the CLI, which shares its config with the desktop app; others in the doc) | Doc |
|---|---|---|---|
| Vercel | `vercel`, `mcp.vercel.com` | `claude mcp add --transport http vercel https://mcp.vercel.com`, then `/mcp` to sign in | docs/guides/mcp-and-cli.md |
| Sanity | `Sanity`, `mcp.sanity.io` | `npx sanity@latest mcp configure` outside any repo, `pnpm --filter @{code}/studio exec sanity mcp configure` inside one (detects the agent) | docs/guides/mcp-and-cli.md |
| GitHub | `github`, `api.githubcopilot.com` | needs a personal access token: see doc; `gh` CLI covers everything wp2next needs without it | docs/guides/mcp-and-cli.md |
| 1Password (only if backend is 1password) | `1password` | Desktop app: **Customize → Plugins → Add → Add marketplace** `1Password/1password-claude-plugin`, then install `1password` (UNVERIFIED in the Code tab). Terminal: `claude plugin marketplace add 1Password/1password-claude-plugin`, then `claude plugin install 1password@1password` | docs/guides/secrets.md |
| Resend (only if `forms.destinations` includes `resend`) | `resend`, `mcp.resend.com` | `claude plugin install resend@claude-plugins-official`, or the hosted server `https://mcp.resend.com/mcp` (OAuth) | docs/guides/mcp-and-cli.md |

Missing MCP servers are WARN: every step has a CLI path.

### Companion skills (optional)

The ids, install commands per agent and detection rules are in `references/companions.md` (section 2
and "Detecting what is installed (doctor)"). Detection prints names only:

```bash
claude plugin list        # Claude Code plugins, when the CLI is installed; look for sanity, vercel, playwright, nextjs, humanizer, resend
$PY -c "import os,sys;print(sorted({e for d in sys.argv[1:] if os.path.isdir(os.path.expanduser(d)) for e in os.listdir(os.path.expanduser(d))}))" ~/.claude/skills ~/.agents/skills ~/.cursor/skills .agents/skills .claude/skills
```
Both work in any shell. Desktop app without the `claude` CLI: ask the user to look in **Customize →
Plugins** (or **+ → Plugins → Manage plugins**) and tell you the plugin names.

| Check | OK when | Fix | Doc |
|---|---|---|---|
| Build helpers (`sanity-toolkit`, `react-best-practices`, `composition-patterns`), deploy helper (`vercel-cli-skill` or `vercel-plugin`), `playwright` | present, or the user declined (`companions.autoOffer` false) | the install line from `references/companions.md` for `agent.primary`, or `wp2next init companions` | docs/guides/companion-skills.md |
| After-parity review (`web-design-guidelines`, `vercel-optimize`, `next-skills`, `next-devtools-mcp`) | present, or not needed yet | same; only `optimize` uses them | docs/guides/companion-skills.md |
| Writing (`humanizer`) | present, or not needed yet | only `content refresh` uses it; without it wp2next applies the main patterns itself (`references/content.md`) | docs/guides/companion-skills.md |
| Email (`resend` plugin or `resend-skills`) | present when `forms.destinations` includes `resend`, else not needed | optional; the forms adapter needs no skill | docs/guides/mcp-and-cli.md |
| Config matches reality | every id in `companions.installed` is found | `config.py set companions.installed '[...]'` with what was found | docs/guides/companion-skills.md |
| Same skill twice | a companion is not installed both as a Claude Code plugin and through the skills CLI | WARN: keep one (duplicate names) | docs/guides/companion-skills.md |

Missing companions are WARN, never FAIL. Sanity's MCP and skills per agent are also in
docs/guides/mcp-and-cli.md (section "Sanity's agent skills (optional)"). Install nothing without a yes
(`--fix`).

### wp2next version and install

```bash
$PY "$SKILL/scripts/version.py" check --text     # installed, method, latest (raw plugin.json, then git tags)
$PY "$SKILL/scripts/version.py" locations        # every wp2next copy; add --project-dir . inside a project
$PY "$SKILL/scripts/config.py" get wp2next.version --project   # inside a project: version that built it
```

`check` without `--text` prints JSON: `installed.version`, `installed.mismatch` (SKILL.md vs
plugin.json), `install.method`, `latest.version`, `status`. No network, or the repo not reachable, is
WARN "couldn't check for updates", not FAIL (`--offline` skips the network).

| Check | OK when | Fix | Doc |
|---|---|---|---|
| Version | installed = latest | WARN when older: `wp2next update`; `wp2next changelog since <installed>` shows what changed | docs/guides/updating.md |
| Version agreement | `installed.mismatch` is false | FAIL: SKILL.md and plugin.json disagree, the install is half-updated; reinstall by its method | docs/guides/updating.md |
| Install method | `install.method` = `install.method` in config | `config.py set install.method <method>` (`init` records it) | docs/guides/updating.md |
| Duplicate installs | `locations` lists one wp2next (symlinks to the same real folder count once; Claude Code's old plugin versions marked `.orphaned_at` don't count) | WARN: two copies (for example the plugin plus `~/.claude/skills/wp2next`) can load different versions and both answer `/wp2next`. Keep one; `wp2next uninstall` removes the other by its method | docs/guides/updating.md |
| Repo root in a skills folder | for every location, `test -d "<realPath>/.claude-plugin"` fails (such a copy shows `version: null`) | WARN: the repo root was copied or linked instead of `skills/wp2next`; Claude Code then loads it as an extra plugin. Link `skills/wp2next` only | docs/guides/updating.md |

A location with `legacy: true` is an old wp2next copy from before 2.0 (no `metadata.version`): WARN,
same fix as a duplicate. A `brokenLink: true` location is a dangling symlink: WARN, remove the link.

In a project (`wp2next.json` exists): compare `wp2next.version` with the installed version. Older →
WARN "this site was built with wp2next <x>; run `wp2next upgrade` when convenient". Newer → WARN
"update wp2next first (`wp2next update`)".

### Platform

| OS | Status | Notes |
|---|---|---|
| macOS | Tested | — |
| Windows 11 (native) | Supported, less tested than macOS | Run the Windows section below. Claude Code has no sandbox on native Windows (WSL2 only): say so once as a known trade-off; the permission prompts are the guard |
| Windows 10 (native) | WARN | Everything except Playwright (Windows 11+ only): parity captures, `compliance`, Lighthouse via Playwright's Chromium. Use Windows 11 or WSL2 |
| WSL2 | Advanced | Works like Linux, but Local runs on Windows: needs mirrored networking to reach Local's MySQL at `127.0.0.1:<port>`, a hosts entry for `<site>.local`, and the repo inside `~`, not `/mnt/c`. Plugins don't load in the desktop app's WSL sessions |
| Linux | Should work, not tested regularly | — |

Guide for all of these: docs/guides/windows.md.

### Windows (native) only

Run in PowerShell (or translate from Git Bash). All read-only.

| Check | Command | OK when | Fix | Doc |
|---|---|---|---|---|
| PowerShell | `$PSVersionTable.PSVersion` | 7.x (WARN on 5.1: no `&&`, `curl` is an alias, JSON arguments lose their quotes) | `winget install --id Microsoft.PowerShell --source winget`, then use PowerShell 7 in Windows Terminal | docs/guides/windows.md |
| Execution policy | `Get-ExecutionPolicy -List` | `CurrentUser` (or the effective policy) is `RemoteSigned` or less strict | `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` (user runs it once; no admin). Set by Group Policy on a managed PC: the user's IT has to change it | docs/guides/windows.md |
| winget | `winget --version` | prints a version | Install or update "App Installer" from the Microsoft Store | docs/guides/windows.md |
| Python launcher | `py -3 -c "import sys;print(sys.version)"` and `python3 -c 1` | `py` works (wp2next uses `py -3` on Windows). A failing `python3` is fine | Install Python (Required tools row). If `python` opens the Store: Settings → Apps → Advanced app settings → App execution aliases, keep "Python (default)" and "Python install manager" on. An old "Python launcher" in Installed apps can shadow the new `py`: uninstall it | docs/guides/windows.md |
| Git for Windows | `git --version` and `Test-Path "$env:ProgramFiles\Git\bin\bash.exe"` | both | `winget install Git.Git`. Without it Claude Code runs commands in PowerShell, the `bash` blocks need translating, and worktree sessions in the desktop app don't work. Git Bash not found: set `CLAUDE_CODE_GIT_BASH_PATH` in `~/.claude/settings.json` `env` | docs/guides/windows.md |
| Line endings | `git config --global core.autocrlf` | any; the repo's `.gitattributes` decides (Project toolchain row) | — | docs/guides/windows.md |
| Long paths | `(Get-ItemProperty HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem).LongPathsEnabled` and `git config --global core.longpaths` | `1` and `true` | WARN: deep `node_modules` paths can fail. Admin PowerShell: `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force`, reboot; `git config --global core.longpaths true`. Keep repos at short paths such as `C:\dev\<repo>` | docs/guides/windows.md |
| Local install | the Local app row above, and Local → the site → **Database** shows a port | present | Install Local (Windows 10/11, 64-bit). Allow it through Windows Defender Firewall when asked (later: Firewall → Allowed apps) | docs/guides/wordpress-into-local.md |
| Node manager | `Get-Command fnm, nvm -ErrorAction SilentlyContinue` and `winget list OpenJS.NodeJS` | one Node manager (or one winget Node 24 package) | WARN when two are present: keep one. fnm needs `fnm env --use-on-cd --shell powershell \| Out-String \| Invoke-Expression` in `$PROFILE`; the desktop app doesn't read PowerShell profiles, so also put Node on the user PATH and restart the app | docs/guides/windows.md |
| Playwright on Windows 10 | `[Environment]::OSVersion.Version.Build` | 22000 or higher (Windows 11) | Below: WARN (Platform table) | docs/guides/windows.md |

Facts in this table checked 2026-12 (sources in docs/guides/windows.md). The desktop app picks up a
new PATH only after it is fully quit and reopened.

## 3. Report

Print one table, FAILs first, then WARNs, then OKs (OKs may be collapsed into one line):

| Status | Check | Found | Fix | Guide |
|---|---|---|---|---|
| FAIL | Node.js | 18.19.0 | Install Node 24 LTS (`fnm install 24`) | https://github.com/MTRCio/wp2next/blob/main/docs/start/2-install-wp2next.md |

Then one line: "Ready for `wp2next migrate`" or "Fix the FAIL rows first". Logins are things only
the user can do: give the exact command, never run a login flow or paste a token for them. With
`--fix`, offer each install fix one at a time and re-run that check afterwards.

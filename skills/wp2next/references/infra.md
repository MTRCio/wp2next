# Infrastructure recipes (wp2next phases 7, 8 and 11)

These recipes create external, sometimes billable, resources. Confirm with the user before running each
block. Secrets go **straight into the secret store** through `scripts/secrets.py` (see "Secret store" below
and `references/secrets.md`): never echo them, paste them into chat, commit them, pass them as command
arguments, or put them in `.env.example`. CLI flags change between versions, so check `--help` if a flag is rejected. The
Sanity and Vercel MCP servers (`create_project`, `add_cors_origin`, `update_project`, …) are
equivalent fallbacks.

## Sanity (phase 7)

Run the Sanity CLI as the Studio's own copy, `pnpm --filter @{code}/studio exec sanity <command>`
(`apps/studio` exists since phase 3, so this is the `sanity` version the Studio builds with). It runs in
`apps/studio` and reads `sanity.cli.ts` there. `pnpm dlx sanity@latest` only before the Studio package
exists; `npx sanity@latest` only outside any repo. There is no global install.

```bash
san() { pnpm --filter @{code}/studio exec sanity "$@"; }   # a function: works in bash and zsh
san login                                                                  # if needed
san projects create "{SANITY_PROJECT}" --organization {SANITY_ORG}         # prints the project ID
#   personal account with no org: omit --organization
#   fallback: san init --create-project "{SANITY_PROJECT}" --organization {SANITY_ORG} --dataset production --bare
export SANITY_STUDIO_PROJECT_ID=<id>   # not secret; also goes into the secret store. sanity.cli.ts reads it
san dataset create production --visibility public       # if init didn't create it
# Tokens (SANITY_AUTH_TOKEN deploy-studio, SANITY_DEV_API_TOKEN editor) are created inside the
# secret-store pipeline below, never on their own: a token value printed or lost is a token to revoke.
# CORS/token admin runs with your login, so run it while apps/studio/.env does not exist yet (phase 7
# writes that file after this block). The CLI loads apps/studio/.env, and its deploy-only
# SANITY_AUTH_TOKEN gets 401 "missing grant sanity.project.cors". If the file exists, move it aside
# for these commands. Pass the project with -p/--project-id where the command accepts it (tokens
# create does).
san cors add https://{STUDIO_HOST}.sanity.studio --credentials
san cors add http://localhost:3333 --credentials   # usually present already
san cors list
```

Check that CORS is enforced. OPTIONS preflight reflects any origin, so it proves nothing. The allowed
origin should get `access-control-allow-origin`; the bogus one should not:
```bash
for o in https://{STUDIO_HOST}.sanity.studio https://bogus.example; do
  curl -si -H "Origin: $o" "https://$SANITY_STUDIO_PROJECT_ID.api.sanity.io/v2025-02-19/data/query/production?query=count(*)" \
    | grep -iE '^HTTP|access-control-allow-origin'; done
```

Deploy the Studio once the secrets are stored (see "Secret store" below):
```bash
secrets run -- pnpm --filter @{code}/studio run deploy   # "run" is required; studio hostname {STUDIO_HOST} (studioHost in sanity.cli.ts)
```
Commit the `appId` it prints into `apps/studio/sanity.cli.ts` under `deployment.appId`. It isn't a secret.

Studio singleton (`sanity.config.ts`, title "{DISPLAY_NAME}"):
```ts
structure: (S) => S.list().title("Content").items([
  S.listItem().title("Site settings").id("siteSettings")
    .child(S.document().schemaType("siteSettings").documentId("siteSettings")),
  S.divider(),
  ...S.documentTypeListItems().filter((i) => i.getId() !== "siteSettings"),
]),
// and: document.newDocumentOptions: (prev) => prev.filter((t) => t.templateId !== "siteSettings")
```

## Secret store (phase 7, before the first token exists)

All secrets go through `scripts/secrets.py` (backend and namespace from config; full reference and
per-backend notes, including the 1Password Environments recipe, in `references/secrets.md`).
Run from the repo root (that is where `wp2next.json` is found). `secrets` below is `$S` written out
(`$PY "<skill>/scripts/secrets.py"`, SKILL.md §1); in bash you can define
`secrets() { $PY "<skill>/scripts/secrets.py" "$@"; }`, in PowerShell
`function secrets { py -3 "<skill>/scripts/secrets.py" @args }`. Backend `vercel` needs `vercel link`
first (phase 11 steps 1–2); with that backend, do those two lines now.

```bash
# bash
secrets info                                   # confirm backend + namespace with the user
# Public values: not secret, but kept in the store so every tool reads one place.
printf %s "$SANITY_STUDIO_PROJECT_ID" | secrets put NEXT_PUBLIC_SANITY_PROJECT_ID
printf %s "$SANITY_STUDIO_PROJECT_ID" | secrets put SANITY_STUDIO_PROJECT_ID
for k in NEXT_PUBLIC_SANITY_DATASET SANITY_STUDIO_DATASET; do printf production | secrets put $k; done
printf 2025-02-19 | secrets put NEXT_PUBLIC_SANITY_API_VERSION
printf %s "https://{DOMAIN}" | secrets put NEXT_PUBLIC_SITE_URL
printf 1 | secrets put NEXT_PUBLIC_DISABLE_ANALYTICS
printf %s "{DOMAIN}" | secrets put FORMS_SOURCE
# Generated secrets: created inside the pipe, never shown.
$PY "$SKILL/scripts/fsutil.py" random-hex 32 | secrets put SANITY_REVALIDATE_SECRET
```
```powershell
# PowerShell (piping a string adds a newline; put drops trailing newlines)
secrets info
$Pid_ = "<public project ID>"
foreach ($k in "NEXT_PUBLIC_SANITY_PROJECT_ID", "SANITY_STUDIO_PROJECT_ID") { $Pid_ | secrets put $k }
foreach ($k in "NEXT_PUBLIC_SANITY_DATASET", "SANITY_STUDIO_DATASET") { "production" | secrets put $k }
"2025-02-19" | secrets put NEXT_PUBLIC_SANITY_API_VERSION
"https://{DOMAIN}" | secrets put NEXT_PUBLIC_SITE_URL
"1" | secrets put NEXT_PUBLIC_DISABLE_ANALYTICS
"{DOMAIN}" | secrets put FORMS_SOURCE
py -3 "<skill>/scripts/fsutil.py" random-hex 32 | secrets put SANITY_REVALIDATE_SECRET
```

Sanity tokens: create each one and store it in the same pipeline, with the Studio's CLI while
`apps/studio/.env` does not exist (see above; `pnpm --filter … exec` runs inside `apps/studio`).
The command is `tokens create` (there is no `tokens add` on the current CLI; checked 2026-12,
https://www.sanity.io/docs/cli-reference/tokens). Its `--json` output carries the value in `token` (some
older builds used `key`); fail loudly if neither is there, because a token whose value is lost has to be
deleted and re-created:
Bash (PowerShell: the same pipeline per token, with `<pid>` written out and the `node -e` script in
double quotes, or the `$PY -c` extractor from `references/commands/migrate.md` phase 7):
```bash
PID=$($PY "<skill>/scripts/config.py" get sanity.projectId)   # public project ID, not a secret
tok() { pnpm --filter @{code}/studio exec sanity tokens create "$1" --role "$2" -p "$PID" --json \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);const v=j.token??j.key;
      if(!v){console.error("no token in output: delete it in sanity.io/manage");process.exit(1)}process.stdout.write(v)})'; }
tok "deploy-studio" deploy-studio | secrets put SANITY_AUTH_TOKEN
tok "dev-seed" editor             | secrets put SANITY_DEV_API_TOKEN
secrets list                                     # names only
```
Forms destination vars, same way (values from the user, typed at the hidden prompt or piped from a
file). Accounts, keys and DNS: "Forms destinations" below.
- `resend`: `RESEND_API_KEY` (secret), `FORMS_FROM`, `FORMS_TO` (comma-separated; not secret, kept in
  the store so every tool reads one place).
- `hubspot`: `HUBSPOT_SK` (secret). Form GUIDs are public IDs: `wp2next.json` `forms.hubspot.forms`.
- `monday`: `MONDAY_API_TOKEN` (secret). Board, group and column IDs are public:
  `wp2next.json` `forms.monday.boards`.
- `webhook`: `FORMS_WEBHOOK_URL`, plus `FORMS_WEBHOOK_TOKEN` if the endpoint wants a Bearer token.
- Route switches (not secret; only when the user wants a non-default value): `WP2NEXT_BRAND_ROUTE`,
  `WP2NEXT_COMPONENTS_ROUTE` (`on` / `off`).

**1Password Environments backend:** `put` refuses; write the same variables with the MCP `append_secrets`
call from one script that also generates the tokens (recipe in `references/secrets.md`), then mount
`apps/web/.env.local` and `apps/studio/.env` with `create_local_env_file`.

**Every other backend:** materialize the two files the tools read, then never open them:
```bash
secrets env-file apps/web/.env.local    # Next.js dev server
secrets env-file apps/studio/.env       # Sanity CLI / Studio
```
Re-run both after any `put`. Or skip the files and wrap commands: `secrets run -- pnpm dev`.

Record the backend and namespace (and the 1Password Environment ID, if used), never values, in the client
CLAUDE.md → Deployment → Secrets.

## GitHub (phase 11)

Use HTTPS; it works whether or not an SSH key is registered with GitHub.
```bash
gh config set git_protocol https
gh repo create {GITHUB_OWNER}/{REPO_NAME} --private --source=. --remote=origin --push
```

## Vercel (phase 11)

Team `{VERCEL_TEAM}`, project `{VERCEL_PROJECT}`. Don't add a `vercel.json`.
```bash
vercel project add {VERCEL_PROJECT} --scope {VERCEL_TEAM}
vercel link --yes --project {VERCEL_PROJECT} --scope {VERCEL_TEAM}
vercel project update {VERCEL_PROJECT} --scope {VERCEL_TEAM} --framework nextjs   # else every route 404s
# Root Directory = apps/web: Settings → Build and Deployment, or the Vercel MCP update_project (rootDirectory)

# Values go from the secret store to Vercel on stdin; nothing is printed. Unset keys are skipped.
secrets push-vercel NEXT_PUBLIC_SANITY_PROJECT_ID NEXT_PUBLIC_SANITY_DATASET NEXT_PUBLIC_SANITY_API_VERSION \
  NEXT_PUBLIC_SITE_URL SANITY_REVALIDATE_SECRET FORMS_SOURCE \
  RESEND_API_KEY FORMS_FROM FORMS_TO HUBSPOT_SK MONDAY_API_TOKEN FORMS_WEBHOOK_URL FORMS_WEBHOOK_TOKEN \
  NEXT_PUBLIC_DISABLE_ANALYTICS
# (backend "vercel": already there; push-vercel is a no-op)
# NEXT_PUBLIC_SITE_INDEXABLE stays unset → noindex + robots disallow until cutover
# WP2NEXT_BRAND_ROUTE / WP2NEXT_COMPONENTS_ROUTE: leave unset for the defaults (on in development and
#   preview, off in production). To switch one on in production only (e.g. the client shares the brand guide):
#   printf on | vercel env add WP2NEXT_BRAND_ROUTE production --scope {VERCEL_TEAM}   then redeploy
#   (already exists → vercel env update WP2NEXT_BRAND_ROUTE production --scope {VERCEL_TEAM}, then redeploy)

vercel git connect https://github.com/{GITHUB_OWNER}/{REPO_NAME} --scope {VERCEL_TEAM}
# vercel link drops a repo-root .env.local holding VERCEL_OIDC_TOKEN (gitignored). Delete it; secrets live in the secret store.
```
Older projects that still store `FORMS_PROVIDER` (and `HUBSPOT_PORTAL_ID`/`HUBSPOT_FORM_GUID`): keep
them as they are until `wp2next upgrade` moves them (`references/commands/upgrade.md` §6b). An env
`FORMS_PROVIDER` overrides `forms.destinations`, so the upgrade removes it.
`push-vercel` passes `--yes`, so preview variables apply to all preview branches. Production and preview
get the Secret type (write-only), development and `NEXT_PUBLIC_*` get Config.

### Node, pnpm and CI

Vercel takes the pnpm version from the root `packageManager` (`pnpm@11.10.0`) and the Node major from
`engines.node` in `apps/web/package.json`, the Root Directory (`>=24 <25` → 24.x; the root
`package.json` carries the same range, and no other package has one). **Never override the Install Command** (Settings → Build and
Deployment): an override can fall back to an older pnpm, which can't read the pnpm 11 lockfile or
`allowBuilds`. Leave Node.js Version at 24.x or unset. The first build log must show Node 24.x and
pnpm 11.10.0 running `pnpm install` (frozen lockfile in CI); if it shows anything else, check those two
fields and the project settings, not a `vercel.json`. Vercel runs `pnpm build` only, which no longer
lints: lint runs in CI or before each push (`pnpm lint`).

A GitHub Actions check, if the site has CI (Node from `.nvmrc`, pnpm from `packageManager`):
```yaml
# .github/workflows/ci.yml
name: ci
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4             # no version input: it reads packageManager
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm typecheck
```
(`pnpm/action-setup` runs before `setup-node` so the `pnpm` cache option finds pnpm. Don't give it a
`version`: a second pin drifts from `packageManager`. Build is left to Vercel, which has the env vars.)

### Deployment Protection and the automation bypass

With Standard Protection (Settings → Deployment Protection), previews and the generated production
URL (`{VERCEL_PROJECT}.vercel.app`) need a Vercel login; only the production custom domain is public
(checked 2026-12, [Vercel](https://vercel.com/docs/deployment-protection)). Keep it on. For the
scripts that must see the real site before DNS moves (the phase 12 compliance gate, `seo-scan.mjs`
and `capture.ts` against a deployment), create a **Protection Bypass for Automation**
secret (same page; all plans; checked 2026-12,
[Vercel docs](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)).
Confirm with the user first. The user copies the value from the dashboard into the hidden prompt:
```bash
secrets put VERCEL_AUTOMATION_BYPASS_SECRET     # hidden prompt; never in chat, never as an argument
secrets run -- node "<skill>/scripts/compliance-scan.mjs" --base https://{VERCEL_PROJECT}.vercel.app --label prelaunch
```
- Under `secrets run --` the variable is in the scripts' environment; `compliance-scan.mjs` and
  `capture.ts` send it as the `x-vercel-protection-bypass` header, and only to the deployment's own
  host (fonts, CDNs and trackers never get it). `--no-vercel-bypass` turns that off. Don't use the `?x-vercel-protection-bypass=` query
  form: URLs end up in logs and reports.
- Don't `push-vercel` it. Vercel sets `VERCEL_AUTOMATION_BYPASS_SECRET` on its own builds;
  regenerating the secret invalidates older deployments' copy (redeploy).
- A bypass skips Deployment Protection and bot challenges, so treat it like a password. `handoff`
  regenerates it when the client takes over.

## Sanity webhook (phase 11)

`sanity hook create` opens a browser. To create the webhook unattended, POST to
`https://api.sanity.io/v2021-10-04/hooks/projects/<projectId>`:
- Auth: `Bearer` + the CLI user token from `~/.config/sanity/config.json` (`authToken`).
- Body: `{type:"document", name, url, dataset, httpMethod:"POST", apiVersion, includeDrafts:false,
  rule:{on:[…], filter, projection}, secret, headers:{}, isDisabledByUser:false}`.
- Run the script under `secrets run --` so it reads `SANITY_REVALIDATE_SECRET` from its environment.

Verify it without editing content:
- POST the live route a body signed with `@sanity/webhook` `encodeSignatureHeader` under
  `secrets run --`. It should return 200. In `@sanity/webhook` v4 `encodeSignatureHeader` is **async**:
  `await` it, or the header is `[object Promise]` and the route answers 401 (looks like a secret mismatch; it isn't).
- An unsigned POST should return 401.

Settings:
- URL: `POST https://<vercel host>/api/revalidate/`. Keep the trailing slash: with `trailingSlash: true`,
  a 308 redirect drops the POST body.
- Dataset: `production`. Trigger on create, update and delete.
- Filter: `_type in ["page","post","category","tag","siteSettings", …client types]`
- Projection: `{_type, slug}`
- Secret: the value of `SANITY_REVALIDATE_SECRET`, passed in-process (`secrets run -- node create-hook.mjs`
  reading `process.env`). Don't echo it into chat; if the human uses the web form, they copy it from their
  password manager themselves.

Test it: publish an edit in Studio, then check the Vercel function log for `Revalidated <type>: …` and
that the change is on the page.

## Forms destinations (phase 8 setup, phase 11 env)

Order: email first, CRMs after. Every account below belongs to the **client** (or is transferred in
`handoff`); a key tied to a person who leaves breaks the form. Plain-language versions of these steps,
with screenshots of where things are: `docs/guides/forms-and-crm.md`. Confirm with the user before each
account, domain or key is created.

### Resend (email, the default)

Facts checked 2026-12 ([pricing](https://resend.com/pricing), [domains](https://resend.com/docs/dashboard/domains/introduction),
[API keys](https://resend.com/docs/api-reference/api-keys/create-api-key), [send](https://resend.com/docs/api-reference/emails/send-email)):
Free is 100 emails a day and 3,000 a month; Pro is $20/month for 50,000. Rate limit 10 requests a second per team.

1. The **client** signs up at resend.com (not through the Vercel Marketplace: a Marketplace install ties
   the Resend account to the Vercel team that installed it, which breaks the handoff).
2. Domains → Add domain → the sending subdomain, `send.{DOMAIN}` (Recommended) or another subdomain
   the client prefers. Pick the region (default `us-east-1`; changing it later means deleting and
   re-adding the domain).
3. Add the records Resend shows at the DNS host. **Copy the names and values from the dashboard**; the
   values depend on the region, and the names are relative to the domain added in step 2 (Resend
   treats `send.{DOMAIN}` as its own domain). For `send.{DOMAIN}` that is typically an `MX` and an SPF
   `TXT` at `send.send.{DOMAIN}` and a DKIM `TXT` at `resend._domainkey.send.{DOMAIN}` (entered in the
   `{DOMAIN}` zone as `send.send` and `resend._domainkey.send`; for `mail.{DOMAIN}`: `send.mail`,
   `resend._domainkey.mail`). They live under the subdomain, so the root's own MX and SPF (Google
   Workspace, Microsoft 365) are untouched; don't add Resend to the root SPF.
   - Vercel nameservers: `vercel dns add {DOMAIN} <name> <type> <value>` per record, with `<name>`
     relative to `{DOMAIN}` (e.g. `send.send`) (MX takes a priority).
   - Anywhere else: whoever controls DNS (interview M3) adds them.
   - Optional, Recommended: a DMARC record at `_dmarc.{DOMAIN}` with `p=none` if the root has none.
     Never change an existing DMARC policy without the mail admin.
4. Verify in the dashboard (can take minutes to hours).
5. API Keys → Create → permission **Sending access**, restricted to that domain. The client pastes it
   into the hidden prompt: `secrets put RESEND_API_KEY`. Never in chat.
6. `FORMS_FROM` = e.g. `Website forms <forms@send.{DOMAIN}>` and `FORMS_TO` = the WP recipients
   (`forms.recipients`, comma-joined): `printf %s '…' | secrets put FORMS_FROM` (and `FORMS_TO`).
7. Test before DNS cutover with Resend's test address, overriding the stored recipient for one local
   run: `secrets run -- env FORMS_TO=delivered@resend.dev pnpm dev` (the `env` inside `run` wins over <!-- scrub-check: allow (Resend public test inbox) -->
   the store). Then one real submission per form subject to the real recipients.

The sending domain can be verified long before the website's DNS moves: only the records above are
needed, not the site.

### HubSpot (`hubspot` destination)

Facts checked 2026-12 ([service keys](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys),
[changelog](https://developers.hubspot.com/changelog/service-keys), [account details](https://developers.hubspot.com/docs/api-reference/latest/account/account-information/get-account-details.md)):
since 2026-10-26 HubSpot no longer lets you create legacy private apps; new setups use **service
keys** (public beta). Existing private-app tokens keep working.

1. A HubSpot super admin (or a user with "Developer tools access") opens **Development → Keys →
   Service keys → Create service key** (older UI: Settings → Integrations → Service keys).
2. Name it `website forms ({DOMAIN})`. Scopes: `forms` for the Forms API mode, plus
   `crm.objects.contacts.write` (and `.read`) for the CRM mode. Nothing else.
3. Show → Copy, straight into the hidden prompt: `secrets put HUBSPOT_SK`. Set a rotation period
   (3, 6 or 12 months) and note it in CLAUDE.md → Forms.
4. The portal ID is read from the key at runtime (`GET https://api.hubapi.com/account-info/2026-09/details`
   → `portalId`), so there is no portal-ID setting to get wrong. Check once, without printing the key:
   `secrets run -- node -e 'fetch("https://api.hubapi.com/account-info/2026-09/details",{headers:{authorization:"Bearer "+process.env.HUBSPOT_SK}}).then(r=>r.json().then(j=>console.log(r.status,"portalId",j.portalId??"none: check the key")))'`.
   The portal ID is not secret; compare it with the one the client sees in HubSpot.
5. Per form type, choose the mode with the user (one question per form type, recommendation first):
   **Forms API, marketing contact** (Recommended for a newsletter) · **CRM, non-marketing contact**
   (Recommended for a sales or contact form when marketing-contact billing matters). Forms API mode
   needs a HubSpot form with matching field names; copy its GUID (Marketing → Forms → the form → the
   URL or the embed code). Record: `config.py set forms.hubspot.forms '{"contact":{"guid":"…","mode":"crm"},"newsletter":{"guid":"…","mode":"form"}}' --project`.
6. Marketing forms send the exact consent wording shown on the site: record it in
   `forms.hubspot.forms.<type>.consent` (`processText` = the checkbox wording; for a subscription,
   `subscriptionTypeId` and `marketingText`). The client approves the wording; `compliance` checks the
   rendered form against it.
7. Unverified (checked 2026-12): whether a service key is accepted on the authenticated Forms endpoint
   (`api.hsforms.com/.../secure/submit`); the adapter falls back to the unauthenticated endpoint.

### monday.com (`monday` destination)

Facts checked 2026-12 ([authentication](https://developer.monday.com/api-reference/docs/authentication),
[versioning](https://developer.monday.com/api-reference/docs/api-versioning), [rate limits](https://developer.monday.com/api-reference/docs/rate-limits)):
the adapter pins `API-Version: 2026-10`. Free accounts get 200 API calls a day.

1. The client creates (or picks) a **member account they own** for the website, with access to the
   leads board only. Never use a personal login: when that person leaves, the token stops working.
2. Signed in as that account: Avatar → Developers → API token → Show → copy, straight into the hidden
   prompt: `secrets put MONDAY_API_TOKEN`.
3. Find the IDs (public, not secret): the board ID is in the board's browser URL; column IDs show in
   the column menus after Avatar → monday.labs → Developer mode; group IDs need one API query:
   `secrets run -- node -e 'fetch("https://api.monday.com/v2",{method:"POST",headers:{authorization:process.env.MONDAY_API_TOKEN,"content-type":"application/json","API-Version":"2026-10"},body:JSON.stringify({query:"{boards(ids:[BOARD_ID]){groups{id title} columns{id title type}}}"})}).then(r=>r.json()).then(j=>console.log(JSON.stringify(j.data,null,1)))'`
4. Map each form type to its board, a group (per topic, or `"*"` for all) and the columns, and
   record it: `config.py set forms.monday.boards '{"contact":{"boardId":"…","groups":{"*":"…"},"columns":{"email":{"id":"…","type":"email"}}}}' --project`.
   A form type without both a board and a group is skipped, never sent to the board's top group.
5. Every submitted field also goes into an update on the item, so nothing is lost while the column map
   is incomplete.

### Webhook (`webhook` destination)

`FORMS_WEBHOOK_URL` (and `FORMS_WEBHOOK_TOKEN` if the endpoint wants a Bearer token) into the store;
the endpoint is the user's (Zapier, Make, n8n, their own API).

### Generate the public IDs into code, then test

- `apps/web/src/lib/forms/config.ts` is generated from `wp2next.json` `forms` (public IDs only):
  `$PY "<skill>/scripts/config.py" forms-config --project --out apps/web/src/lib/forms/config.ts`.
  Rerun after any `config.py set forms.*`; `--check` in place of `--out` fails when it is stale.
- Local test without real leads: `secrets run -- env FORMS_TO=delivered@resend.dev pnpm dev`, submit <!-- scrub-check: allow (Resend public test inbox) -->
  each form type once with a test contact; the JSON response lists each destination's
  outcome (`created`, `skipped`, `failed`). Delete the test contact and item afterwards.
- On the deployment (phase 11): one real submission per form subject; check the inbox, the HubSpot
  contact and the monday item.
- Which destinations run comes from `forms.destinations` in the generated `config.ts`. Env
  `FORMS_DESTINATIONS` (comma list) overrides it, and so does an old `FORMS_PROVIDER`: don't set
  either in the store. One useful override: `FORMS_DESTINATIONS=resend` in Vercel's **Preview**
  environment only (`printf resend | vercel env add FORMS_DESTINATIONS preview --scope {VERCEL_TEAM}`),
  so test submissions on previews never reach the CRM.


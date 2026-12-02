# wp2next handoff

Hand a finished site to the client. This command builds a step-by-step runbook from `wp2next.json` and
walks through it one external action at a time. It records progress in `wp2next.json` → `handoff` and
writes `HANDOFF.md`, the client's guide, at the repo root.

Usage: `wp2next handoff [plan | docs | cleanup | <step-id>]`
- No argument: show progress, then resume at the first step that isn't finished.
- `plan`: print the tailored runbook and stop. Read-only.
- `docs`: write or refresh `HANDOFF.md` only.
- `cleanup`: run only the last step, which removes the maker's access. It warns if `handoff.supportUntil`
  is still in the future.
- `<step-id>`: run or redo one step, for example `handoff github`.

`$SKILL` = this skill's folder (SKILL.md §1). Human guide: `docs/guides/handoff.md`. Research basis (with
sources): Vercel, Sanity, GitHub, Google and DNS official docs, checked 2026-12.

What this command edits:
- `HANDOFF.md` at the repo root.
- `wp2next.json` keys: `handoff.*`, plus the owner names that change during a transfer (`github.owner`,
  `repo`, `vercel.team`, `sanity.org`, `tracking.gtm`, `tracking.cmp.id`).
- Secret-store entries, and only during the `secrets` step.

It never edits site code. A step that would require a code change (a new GTM ID, for example) is
reported with the file and the one-line fix. Apply that fix only after a yes.

---

## Rules for every step

1. **Read the step aloud before acting.** State what will change, in which account, who does it (the
   maker, the client, or the agent with a CLI) and whether it can be undone. Ownership transfers
   generally can't be undone without the other party's help.
2. **Wait for an explicit yes.** One yes covers one action. Transfers, deletions, access removal, DNS
   changes and token revocation always need their own yes.
3. **People do the UI steps.** Give the exact UI path. The agent runs only the CLI commands listed for a
   step, after the yes, with the user's own logged-in CLI. Never click through a provider's UI for the
   user, and never accept invitations, terms or transfers on anyone's behalf.
4. **Verify, then record.** Each step ends with a check. Mark it done only after the check passes:
   ```bash
   $PY "$SKILL/scripts/config.py" set handoff.checklist.<step-id> \
     "{\"state\":\"done\",\"date\":\"$(date +%F)\"}" --project
   ```
   Each checklist entry is an object `{"state", "date", "note"}` (`note` optional, never a secret).
   `state` is one of `todo`, `done`, `skipped` (the user chose not to), `n/a` (doesn't apply to this
   ownership model or stack) or `blocked` (waiting on someone; say who in `note`). The dates feed
   HANDOFF.md → Handover record.
5. **"Verify in the UI".** A step marked like this rests on unconfirmed research. Menu names, or whether
   something survives a transfer, may differ. Say so, tell the user what to look for, and ask them to
   describe what they see before you continue.
6. **Never print, paste or send a secret.** Values move only through `scripts/secrets.py` (stdin or a
   hidden prompt, `run`, `push-vercel`) or through the password manager's own sharing feature. No secret
   goes into email, chat, Slack, HANDOFF.md, `wp2next.json` or a commit. If one shows up in output, say so
   and add that key to the rotation list.
7. **No PII.** HANDOFF.md names the people and roles the user gives you. Never pull contacts from
   WordPress user tables.

---

## 1. Load the project and decide the plan

```bash
$PY "$SKILL/scripts/config.py" path --project
$PY "$SKILL/scripts/config.py" validate --project
$PY "$SKILL/scripts/config.py" show --scope merged
$S info          # backend and namespace, never values
$S list          # key names only
git remote get-url origin; test -f .vercel/project.json && echo vercel-linked
ls -t .compliance/reports/*.md 2>/dev/null | head -1
```

If there is no `wp2next.json`, stop and suggest `wp2next status`.

Read these keys. Each one shapes the runbook:

| Key | Used for |
|---|---|
| `ownership` | Which runbook to use (table below) |
| `github.owner`, `repo`, `vercel.team`, `vercelProject`, `sanity.org`, `sanity.projectId`, `studioHost`, `domain` | Where things are now |
| `tracking.analytics` (string or list), `tracking.tagManager`, `tracking.searchConsole`, `tracking.tags`, `tracking.gtm`, `tracking.ga4`, `tracking.gscProperty` | Which tracking accounts need a step |
| `tracking.cmp` (`provider`, `id`, `googleCertified`, `detectedFromWp`) | Consent banner account step |
| `forms.destinations` (list, e.g. `["resend","hubspot"]`; older projects: `forms.provider`), `forms.hubspot.forms`, `forms.monday.boards` | Forms step: one sub-step per destination |
| `routes.brand`, `routes.components` (`auto`, `on`, `off`) | HANDOFF.md → internal pages: what is switched on where |
| `brand.guide`, `packages/brand/brands/*.json` (edition, status), `docs/brand-signoff.md` | `brand` step and HANDOFF.md → brand |
| `secrets.backend`, `secrets.namespace`, and per-site `secrets.record` / `secrets.project` / `secrets.config` / `secrets.env` / `secrets.environmentId`, `secrets.account` / `secrets.vault` (1Password) | Secrets step |
| `compliance.regions`, `compliance.industry` | Which compliance notes HANDOFF.md carries |
| `parity.signedOff` (`{date, by}` or `null`) | HANDOFF.md → "What was built": parity sign-off date. `null` → say parity wasn't formally signed off |
| `wp2next.version` | HANDOFF.md → technical notes: "Built with wp2next <version>" (so a later `upgrade` knows where it starts) |
| `lighthouse.lastRun`, `optimize.lastRun` | Link the latest `.wp2next/lighthouse/` report in HANDOFF.md, if any |
| `status.dashboardUrl` | Mention only if the user wants the client to have it; it is the maker's private page. Never publish it in a public repo's HANDOFF.md |
| `departures` | HANDOFF.md → intentional differences from the old site |
| `phases` | Readiness. Phase 11 must be `done`. If phase 12 (cutover) isn't done, the domain step merges with phase 12's DNS step. |
| `compliance.lastScan` | When it's empty or older than the last deploy, offer `wp2next compliance <domain> --label postlaunch` first (on the live domain, so tracking is on). It's read-only and its report goes into HANDOFF.md. A latest report with the "Analytics is switched off on this build" finding doesn't count |
| `handoff.*` | Progress so far |

Ask what config can't answer. Use AskUserQuestion when available, or a numbered list otherwise. Put
the recommendation first, marked "(Recommended)".

1. **Ownership model.** Confirm `ownership`. If it's wrong, `config.py set ownership <value> --project`.
2. **Client contacts.** The client's account email or org name for each service: GitHub org, Vercel team
   slug, Sanity org, registrar, password manager; a Google account only if the site uses a Google
   service (GA4 when `tracking.analytics` includes `ga4`, GTM when `tracking.tagManager` is `gtm`,
   Search Console when `tracking.searchConsole.google`, Ads when `tracking.tags` has `google-ads`); the
   owner of each form destination (Resend account, HubSpot super admin, monday account owner). Also the
   two people who will be admins. Google recommends at least two admins on GTM (when used) and Bing.
3. **Support period.** The end date, as `YYYY-MM-DD`. Recommended: 30 days after launch, or whatever the
   contract says. Run `config.py set handoff.supportUntil <date> --project`.
4. **Secrets route** (transfer models only). (a) **A shared vault in the client's password manager**,
   with the maker invited for the support period (Recommended). (b) **Vercel env as the source of
   truth**, for clients with no password manager. (c) **One-time share links** for values that can't be
   regenerated.
5. **Timing.** Sanity bills the receiving org from the transfer date and refunds the sender. Sanity
   suggests transferring at the start of a billing cycle (checked 2026-12).

Then set the status and seed the checklist with only the steps that apply. Omit inapplicable steps,
or set them to `n/a`:
```bash
$PY "$SKILL/scripts/config.py" set handoff.status in-progress --project
$PY "$SKILL/scripts/config.py" set handoff.checklist \
  '{"accounts":{"state":"todo"},"backup":{"state":"todo"},"sanity":{"state":"n/a"}}' --project --merge
```

### Runbook by ownership model

| Step id | client-owned | maker-owned-transfer-later | maker-owned |
|---|---|---|---|
| `accounts` | Check the client is Owner or Admin everywhere | The client creates accounts and invites the maker | The client creates the accounts they will own: domain registrar, Google, ad accounts (Recommended) |
| `backup` | Yes | Yes | Yes |
| `ga4` / `analytics-<provider>`, `gtm`, `gsc`, `bing`, `ads-<tag>`, `tool-<tag>`, `cmp`, `forms`, `brand` | Check the client is admin; the maker is removed in `maker-access` | Transfer, or add the client as admin | Recommended: the client owns them anyway. Otherwise add the client with view access and document it |
| `sanity` | `n/a` (check client admin) | Transfer the project to the client's org | Stays. Invite the client's editors |
| `github` | `n/a` | Transfer the repo | Stays. Optional read access |
| `vercel-github-app` | `n/a` | Install on the client org | `n/a` |
| `vercel` | `n/a` | Transfer the project | Stays. The client is a free Viewer on Pro (checked 2026-12) |
| `domain` | Check the client owns the registrar account | Move or transfer, **last** | The client should own it (Recommended); otherwise document the renewal |
| `secrets` | Rotate the tokens the maker created into the client's store | Rotate into the client's store | Stays with the maker; list names and the exit plan |
| `smoke` | Yes | Yes | Yes |
| `docs` | HANDOFF.md | HANDOFF.md | HANDOFF.md, including an exit plan |
| `maker-access` | After `supportUntil` | After `supportUntil` | `n/a` |

Step ids for tracking come from config:
- `ga4` when `tracking.analytics` includes `ga4`.
- `analytics-<provider>` for every other provider except `none`.
- `gtm` when `tracking.tagManager = gtm`.
- `gsc` / `bing` from `tracking.searchConsole.google` / `.bing`.
- `ads-<key>` for ad platforms in `tracking.tags`: `google-ads`, `meta`, `linkedin`, `microsoft-ads`,
  `tiktok`, `pinterest`, `reddit`, `x`, `snap`.
- `tool-<key>` for vendor accounts that aren't ad platforms: `clarity`, `hotjar`, `callrail`, and
  `hubspot` when it appears only as a tag.
- `cmp` when `tracking.cmp.provider` is set and isn't `none`.
- `forms` always (Resend is the default destination); `brand` when `packages/brand` exists.

Print the runbook as a numbered table with columns step id, what happens, who acts, and current state.
In `plan` mode, stop here.

---

## 2. Steps, in order

The order is chosen to avoid downtime. Accounts that don't affect hosting go first. Sanity goes before
GitHub, and GitHub before Vercel. The domain goes last because it's slow and subject to locks.

### `accounts`: client accounts exist, maker invited

Nothing moves in this step, so there is no risk. The client creates the following. Each line says what
to create and why:
- **Registrar account.** It must be in the business's name, with an email the business controls.
- **Vercel team on Pro, with a payment method.** A business site is commercial use, and Hobby is for
  personal, non-commercial use only. Without a payment method, service may be interrupted after a
  transfer. Pro costs $20/month and includes one deploying seat. Extra Owner or Member seats cost
  $20/month each, and Viewers are free (checked 2026-12, https://vercel.com/docs/plans/pro-plan). The
  client invites the maker as **Member** or **Owner**. Vercel's transfer needs the maker to be a member
  of the destination team.
- **Sanity organization.** The client invites the maker with a role that can receive projects. Sanity's
  docs say billing manager, administrator or developer in the receiving org (checked 2026-12,
  https://www.sanity.io/docs/platform-management/platform-terminology).
- **GitHub organization** (Free is fine). The client invites the maker as **Owner**, or gives the maker
  permission to create repos.
- **Google account**, only for the Google services this site uses (GA4 if `tracking.analytics`
  includes `ga4`, GTM if `tracking.tagManager` is `gtm`, Search Console if
  `tracking.searchConsole.google`, Google Ads if `tracking.tags` has `google-ads`), owned by the
  business, not a person who might leave.
- **Password manager vault**, if route (a) was chosen. The client shares it with the maker.
- **Accounts for the consent banner, analytics provider and form destinations**, when the client will
  own them: CMP, HubSpot/Plausible/…, Resend (created directly at resend.com, not through the Vercel
  Marketplace, whose install ties the Resend account to the maker's Vercel team), monday (a member
  account the business owns for the website, not a person's login).

The maker accepts each invitation themselves. Then verify:
```bash
gh api user/memberships/orgs --jq '.[] | "\(.organization.login) \(.role) \(.state)"'
vercel teams ls
pnpm --filter @{code}/studio exec sanity projects list   # current projects; the client org shows after the transfer
```

For **client-owned**, the step is instead a check: the client is Owner or Admin on each service, and
the maker is a member. For **maker-owned**, only the accounts the client will own.

### `backup`

Confirm the destination: a folder **outside the repo**, for example `~/wp2next-backups/{code}/<date>/`.
Hand it to the client later through their storage.

`<B>` is that folder as an absolute path, created first (any shell:
`$PY -c "import os,sys;os.makedirs(os.path.expanduser(sys.argv[1]),exist_ok=True)" "<B>"`). Every line
works in bash and PowerShell:

```bash
git bundle create "<B>/{REPO_NAME}.bundle" --all                         # full git history
$S run -- pnpm --filter @{code}/studio exec sanity dataset export production "<B>/production.tar.gz"   # <B> must be absolute
$S list > "<B>/secret-names.txt"                # names only
```

- DNS: if DNS is on Vercel, run `vercel dns ls {DOMAIN} --scope {VERCEL_TEAM} > "<B>/dns.txt"`.
  Otherwise the user exports the zone or screenshots every record at the DNS host. Include MX, SPF,
  DKIM, DMARC, every verification TXT (Google, Bing, Resend, CMP) and CNAMEs.
- GTM: Admin → **Export Container** → latest version → save to `$B` (verify in the UI).
- Vercel env **names**: Project → Settings → Environment Variables. Compare them with
  `secret-names.txt`. Don't run `vercel env pull`.
- CMP: export the consent log if the plan has one and the client needs proof of consent (verify in the
  UI).

Check: every file exists and is non-empty (`ls -la "$B"`), and the dataset export finished without
errors.

### Tracking and other accounts that don't affect hosting (any order)

The order inside this group doesn't matter. Skip any provider that isn't in config.

**`ga4`** (Google Analytics 4)
- The client becomes admin: Admin → **Account** → Access Management → **+** → Add users → the client's
  email → **Administrator** → Add.
- If the property sits in the maker's account, move it: Admin → Property → **Property details → Move
  property** → the client's account → keep or replace permissions → Move.
  - You need Administrator or Editor on both accounts.
  - The Measurement ID (`G-…`) doesn't change, so no code changes.
  - It's blocked when the property is linked to Ad Manager, the accounts are in different Google
    Marketing Platform organizations, or the destination already has 50 properties.
  - Sources (checked 2026-12): https://support.google.com/analytics/answer/9305788,
    https://support.google.com/analytics/answer/9305872
- Check: the client sees the property under their account, and Reports → Realtime still shows visits.

**`analytics-<provider>`** (not GA4). Verify in the UI. The research didn't confirm transfer flows for
these.
- `hubspot`: add the client's people as Super Admin in the HubSpot account (verify in the UI). If the
  maker owns the portal, a transfer means a new portal for the client, a new Hub ID
  (`tracking.tags.hubspot.id`) and a code or GTM change.
- `plausible`, `fathom`, `matomo` (cloud), `posthog`: invite the client as owner or admin, or move the
  site to the client's account if the product offers it (verify in the UI). A new site ID means updating
  the config key and redeploying.
- `vercel-analytics`: Web Analytics moves with the Vercel project transfer. Check it's still enabled
  afterwards. A paid add-on may need re-enabling on the client's team (verify in the UI).
- Check: the client can sign in and sees today's data.

**`gtm`** (Google Tag Manager). There is no "transfer ownership" button. Ownership means account-level
Administrator.
- Admin → Account → **User Management** → **+** → Add users → the client's email → Account
  permissions **Administrator** → container permission **Publish** → Invite.
- Keep at least two admins. **An account left with no admin is deleted automatically**, so never remove
  the maker before the client has accepted.
- If the container lives in the maker's GTM account and must be in the client's own account, the client
  creates a Web container and imports the export from `backup` (verify in the UI). **The container ID
  changes.** Run `config.py set tracking.gtm GTM-NEW --project`, report the matching `GTM_ID` change in
  `apps/web/src/lib/analytics.ts` and run `wp2next tracking` to regenerate. A redeploy is needed.
- Source (checked 2026-12): https://support.google.com/tagmanager/answer/6107011
- Check: the client sees the container. Preview mode shows the GA4 tag firing on the live site.

**`gsc`** (Google Search Console)
- Best: the client becomes a **verified owner** with their own DNS TXT record on the Domain property
  (`{tracking.gscProperty}`). Add the TXT record at the DNS host, after a yes.
- Quick: Settings → **Users and permissions** → Add user → **Owner**. This makes the client a delegated
  owner.
- Source (checked 2026-12): https://support.google.com/webmasters/answer/7687615
- Check: the client's Settings → Ownership verification shows them as verified owner (or delegated).

**`bing`** (Bing Webmaster Tools)
- **User management** → the client's email → **Administrator** → Add.
- The client must sign up for Bing Webmaster Tools first, or Bing reports that the user doesn't exist
  (a community report, verify in the UI).
- Source (checked 2026-12): https://www.bing.com/webmasters/help/how-to-add-users-to-your-site-account-d5d00364
- Check: the client sees the site.

**`ads-<key>`**. The client owns each ad account and pays its bills. The maker gets partner or manager
access.
- `google-ads`: the client's account links to the maker's manager (MCC) account. An account has only one
  owner manager. Unlink later from Admin → **Access and security → Managers**. Afterwards, check the
  Ads ↔ GA4 link and that conversion IDs and labels in `tracking.tags.google-ads` still match.
  Source (checked 2026-12): https://support.google.com/google-ads/answer/7456532
- `meta`: the client's business portfolio owns the ad account, Pixel and Page. Go to Business Settings →
  Users → **Partners** → give the maker's portfolio access. This needs full control and 2FA.
  Source (checked 2026-12): https://www.facebook.com/business/help/1717412048538897
- `linkedin`: the client's Campaign Manager account → Account Settings → **Manage access** → add the
  maker. The client is the single Billing admin. Source (checked 2026-12):
  https://www.linkedin.com/help/lms/answer/5753
- `microsoft-ads`: the client creates the account and the maker sends a link request. **An account the
  maker created under its own customer can't be unlinked later.** If that's the case, tell the user
  plainly and record it as `blocked`. Source (checked 2026-12):
  https://help.ads.microsoft.com/apex/index/3/en/52083/
- `tiktok`, `pinterest`, `reddit`, `x`, `snap`: same principle (client owns, maker gets partner access),
  verify in the UI.
- Check: the client's account shows the pixel or tag as active, and the maker shows as a partner or
  manager, not the owner.

**`tool-<key>`** (`clarity`, `hotjar`, `callrail`, `hubspot` tag): add the client as admin or owner on
the project (verify in the UI). If a new account means a new ID, update `tracking.tags.<key>.id` and run
`wp2next tracking`.

**`cmp`** (consent banner: `tracking.cmp.provider`)
- If `detectedFromWp` names a WordPress-only plugin, such as Complianz, it should have been replaced
  during the migration. If it wasn't, stop and say so: the new site has no banner.
- The client should own the CMP account and its billing. Add the client as owner, or transfer the site
  or domain to the client's account (verify in the UI; the flow differs by vendor).
- If the client opens a new account, the script or website ID changes: update `tracking.cmp.id` and the
  banner's GTM template or script, redeploy, and check the banner still blocks tags until consent.
  Visitors will see the banner again.
- Check: the banner shows on the live site, and declining stops the non-essential tags (GTM Preview, or
  the browser's network tab).

**`forms`** (`forms.destinations`; setup details in `references/infra.md` → Forms destinations, the
people's version in `docs/guides/forms-and-crm.md`)
- `resend`:
  - **Account.** Already the client's (created at resend.com in phase 8): check the client is the
    account owner and the maker is a member to remove later. If the account is the maker's (or came
    from a Vercel Marketplace install on the maker's team), the client creates their own account at
    resend.com, adds the sending subdomain (`send.{DOMAIN}` or what `FORMS_FROM` uses) and gets the DNS
    records added exactly as the Resend dashboard shows them (confirm first; the names are relative
    to that subdomain, e.g. `send.send` and `resend._domainkey.send` for `send.{DOMAIN}`, so the
    root's mail records are untouched). Verify there.
  - **Key.** The client creates a **Sending access** key restricted to that domain and types it into the
    hidden prompt of `secrets.py put RESEND_API_KEY`. Never paste it in chat. `push-vercel` and redeploy
    in the `secrets` step, then revoke the maker's key after the smoke test.
  - **Recipients.** `FORMS_TO` lists the client's people, not the maker. `FORMS_FROM` stays on the
    verified subdomain.
  - Only then remove the old account's domain, so the two never send for `{DOMAIN}` at the same time.
- `hubspot`:
  - **Rotate the service key** (`HUBSPOT_SK`). A HubSpot super admin on the client side creates a new
    service key with the same scopes (`forms`, `crm.objects.contacts.write`), or uses **Rotate** on the
    existing one ("rotate and expire later" keeps the old key working for 7 days; checked 2026-12,
    [HubSpot](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys)).
    The new value goes into `secrets.py put HUBSPOT_SK`, then `push-vercel` and redeploy. Set the
    automatic rotation period the client wants (3, 6 or 12 months) and note who owns the key.
  - Legacy private-app tokens from older builds keep working, but new ones can't be created (since
    2026-10-26): replace one with a service key now rather than at the next rotation.
  - **IDs.** If the HubSpot account changes (a new portal), the form GUIDs change too: update
    `forms.hubspot.forms`, regenerate `apps/web/src/lib/forms/config.ts` (`config.py forms-config
    --project --out …`), commit, redeploy. The portal itself is read from the key.
  - HubSpot account access is the `analytics-hubspot` / `tool-hubspot` step. Check HubSpot's form
    notification recipients are the client's people, not the maker.
- `monday`:
  - **Token owner.** `MONDAY_API_TOKEN` must belong to a member account the client owns (a website
    service account limited to the leads board), never the maker's or an employee's personal login:
    when that user is deactivated, the integration stops. If it isn't, the client creates that account,
    invites it to the board, and its token goes into `secrets.py put MONDAY_API_TOKEN`; `push-vercel`,
    redeploy, then the old token's owner regenerates (invalidates) their token.
  - Board, group and column IDs stay the same unless the board was duplicated; then update
    `forms.monday.boards` and regenerate `config.ts`.
- `webhook`: if `FORMS_WEBHOOK_URL` points at an automation in the maker's account (Zapier, Make, a CRM),
  the client rebuilds it in their own account. The new URL and token go in with `secrets.py put`.
- Check: one real submission per form arrives at **every** destination the client expects (inbox,
  HubSpot contact, monday item); the `smoke` step repeats this.

**`brand`** (when `packages/brand` exists)
- **Originals go to the client directly**: the files in `assets/_originals/` (gitignored), handed over
  through the client's file share or password manager, never through a public URL, the repo or the
  `/brand/` downloads (which hold generated exports only). Record what was handed over and when.
- **Sign-off.** Show `docs/brand-signoff.md`: rows still open (font licenses unconfirmed, mark
  questions) go into HANDOFF.md → Open items with an owner. Rows are closed, never deleted.
- **Route switch.** Ask once: **Keep `/brand/` off in production (Recommended unless the client wants
  to share the guide)** · **Turn it on** (`WP2NEXT_BRAND_ROUTE=on` in Vercel Production via `vercel env add`, or `vercel env update` if it already exists; redeploy,
  `config.py set routes.brand on --project`). Either way it stays noindex. `/components/` stays off in
  production unless the client's developers ask for it.
- Check: `curl -sI https://{DOMAIN}/brand/` shows 404 (off) or `X-Robots-Tag: noindex, nofollow` (on),
  and `/components/` shows 404.

### `sanity`: project → client org (transfer model)

1. Promote the client to **Administrator** on the project first: manage → project → **Members** →
   Invite → Administrator. You can't leave a project where you're the only Administrator. On the Free
   plan only Administrator and Viewer exist, so content editors who need to publish are Administrators
   too. Editor, Developer and Contributor roles need Growth (checked 2026-12,
   https://www.sanity.io/docs/user-guides/roles).
2. Transfer: sanity.io/manage → project → **Settings** → the organization or transfer option → choose
   the client's org → confirm. Verify in the UI: the docs describe Settings → General → Organization,
   and other sources say Settings → Danger zone. Billing moves to the client org from that date.
   Source (checked 2026-12): https://www.sanity.io/docs/platform-management/projects-organizations-and-billing
3. Run `config.py set sanity.org <client-org-id> --project`.
4. Check that tokens, CORS, webhooks and the Studio host survived (verify in the UI):
   ```bash
   pnpm --filter @{code}/studio exec sanity cors list
   curl -sI https://{STUDIO_HOST}.sanity.studio | head -1
   ```
   The webhook shows under manage → API → Webhooks. Publish a small edit in Studio and confirm it
   appears on the site within seconds.

### `github`: repo → client org (transfer model)

1. Confirm the client org has no repo named `{REPO_NAME}` and that the maker can create repos there.
2. Transfer: repo → **Settings → Danger Zone → Transfer** → new owner `<client-org>` → type the repo name.
   Or, after a yes, run `gh api -X POST repos/{GITHUB_OWNER}/{REPO_NAME}/transfer -f new_owner=<client-org>`.
   - Issues, PRs, history, Actions secrets, webhooks and deploy keys move with it. Old URLs redirect.
     Never create a repo at the old path, or the redirect breaks.
   - Moving a private repo to a Free account removes branch protection.
   - Source (checked 2026-12): https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository
3. Update local and config:
   ```bash
   git remote set-url origin https://github.com/<client-org>/{REPO_NAME}.git
   gh repo view <client-org>/{REPO_NAME} --json nameWithOwner,visibility
   $PY "$SKILL/scripts/config.py" set github.owner <client-org> --project
   ```
4. Check: `git fetch` works against the new URL.

### `vercel-github-app`

Right after the GitHub transfer, a client org **Owner** installs the Vercel GitHub App on the org and
grants it access to the repo: GitHub → org **Settings → GitHub Apps** (or Applications) → Vercel →
Repository access. A non-Owner's install becomes a request that an Owner must approve. Verify in the UI.

Check: the repo appears in the app's repository list. Reconnecting happens in the next step.

### `vercel`: project → client team (transfer model)

1. Prerequisites: the maker is an **Owner** of the source team and a member of the client's team, and
   the client team is on Pro with a payment method.
2. Transfer: Project → **Settings → General** → bottom → **Transfer Project** → choose the client team →
   review the domains, aliases and env vars listed → **Transfer**.
   - It takes 10 seconds to 10 minutes, and Vercel says there's no downtime. Deployments, env vars
     (except any defined in `vercel.json`), domains, Web Analytics, Speed Insights, cron jobs and the Git
     link move.
   - **Integrations don't move**, including a Sanity Marketplace integration. Edge Config, Blob stores,
     logs, log drains and usage history don't move either. Pro-only settings may need re-enabling.
   - A CLI or API for the transfer isn't confirmed. Use the dashboard.
   - Source (checked 2026-12): https://vercel.com/docs/projects/transferring-projects
3. Re-link locally and update config:
   ```bash
   rm -rf .vercel && vercel link --yes --project {VERCEL_PROJECT} --scope <client-team>
   $PY "$SKILL/scripts/config.py" set vercel.team <client-team> --project
   rm -f .env.local     # vercel link may write VERCEL_OIDC_TOKEN here; secrets live in the secret store
   ```
4. Reconnect Git if the transfer or the GitHub move broke it (verify in the UI):
   ```bash
   vercel git disconnect --scope <client-team>
   vercel git connect https://github.com/<client-org>/{REPO_NAME} --scope <client-team>
   ```
5. Re-add integrations. Check Root Directory `apps/web`, Framework **Next.js**, the env var names, and
   the domains. Check whether deploy hooks and the Protection Bypass secret survived (verify in the
   UI). Regenerate any that were shared elsewhere.
6. Redeploy through Git, after a yes: `git commit --allow-empty -m "chore: verify deploy after handoff"`, then `git push`.
7. Check: `vercel ls {VERCEL_PROJECT} --scope <client-team>` shows a new production deployment from
   that commit, and `curl -sI https://{DOMAIN} | head -1` returns 200.

### `domain`: last

Do it only after everything above passes. Ask which case applies:
- **(a) Registration stays where it is; only DNS changes.** Nothing moves. Check the client controls the
  registrar login.
- **(b) Registrar transfer to the client's registrar account.** Unlock the domain, get the auth/EPP code
  from the current registrar, and start the transfer at the client's registrar.
  - ICANN rules can block a transfer for 60 days after registration, a previous transfer or a registrant
    change. Rule changes in 2025–26 are unconfirmed, so check https://www.icann.org/resources/pages/name-holder-faqs-2017-10-10-en.
    A transfer can take up to a week.
- **(c) Bought on Vercel.** Team **Domains** → ⋯ → **Move** → the client team. Or, after a yes, run
  `vercel domains move {DOMAIN} <client-team> --scope <maker-team>`. The scope is the team that holds the
  domain now; by this step `vercel.team` in config already names the client's team. DNS
  records are kept. Custom aliases that aren't project domains are removed. (Checked 2026-12,
  https://vercel.com/docs/domains/working-with-domains/transfer-your-domain)

In every case the registrant contact becomes the business, with an email it controls. If nameservers
change, recreate and check every record from `backup` before switching. Keep the old DNS live while the
change propagates. Check:
```bash
dig +short NS {DOMAIN}; dig +short MX {DOMAIN}; dig +short TXT {DOMAIN}
curl -sI https://{DOMAIN} | head -1
```
Email (MX, SPF, DKIM, DMARC), Search Console and Resend verification records must all still be present.

### `secrets`: rotate, then update Vercel

The goal: every token the maker created is replaced by one the maker no longer holds personally, and
the client's store has the current values.

1. Point the store at the client's place (route chosen in §1). For (a): set `secrets.backend` /
   `secrets.account` / `secrets.vault` / `secrets.namespace` in `wp2next.json` (names only), then run
   `secrets.py info`. For (b): `config.py set secrets.backend vercel --project`.
2. Inventory: `secrets.py list`. Mark which keys the live site needs and which were maker tooling only
   (`SANITY_DEV_API_TOKEN`, often `SANITY_AUTH_TOKEN`). Delete tooling-only tokens instead of rotating
   them, unless the client wants them.
3. Rotate one key at a time. Show this plan for each key and get a yes:

| Key | New value from | Then |
|---|---|---|
| `SANITY_AUTH_TOKEN`, `SANITY_DEV_API_TOKEN` | `pnpm --filter @{code}/studio exec sanity tokens create "<label>" --role <deploy-studio\|editor> -p "$PID" --json`, piped into `secrets.py put KEY` (recipe in migrate.md phase 7) | Delete the old token at manage → API → Tokens |
| `SANITY_REVALIDATE_SECRET` | `$PY "$SKILL/scripts/fsutil.py" random-hex 32 \| secrets.py put SANITY_REVALIDATE_SECRET` | `push-vercel`, redeploy, then set the same value on the Sanity webhook: recreate it with the API script under `secrets.py run` (`references/infra.md` → Sanity webhook), or the user copies it from their password manager into the webhook form. Delete the old webhook if you recreated it. Revalidation is off between redeploy and the webhook update; the hourly `revalidate` backstop covers it. |
| `RESEND_API_KEY` | The client's Resend account (Sending access, restricted to the domain); the user types it at the hidden prompt | `push-vercel`, redeploy, revoke the maker's key |
| `HUBSPOT_SK` | A new or rotated service key from the client's HubSpot super admin | `push-vercel`, redeploy, expire the old key (or let "rotate and expire later" do it after 7 days) |
| `MONDAY_API_TOKEN` | The client-owned website account's token | `push-vercel`, redeploy, regenerate the old owner's token |
| `FORMS_WEBHOOK_URL`, `FORMS_WEBHOOK_TOKEN` | The client's automation | `push-vercel`, redeploy |
| Other keys from `list` | The issuing service | Same pattern |

   ```bash
   $S push-vercel SANITY_REVALIDATE_SECRET RESEND_API_KEY HUBSPOT_SK MONDAY_API_TOKEN   # only the keys rotated; values never printed
   ```
   With backend `vercel`, `put` writes straight to Vercel and `push-vercel` isn't needed. Then redeploy:
   an empty commit and push, after a yes.
4. Outside the store, ask the maker to revoke or regenerate these (verify each in the UI):
   - Vercel personal access tokens that touch this project: Account Settings → Tokens.
   - GitHub fine-grained or classic PATs, and Actions secrets the maker added.
   - Deploy hooks, and the Protection Bypass for Automation secret (`VERCEL_AUTOMATION_BYPASS_SECRET`,
     used by `compliance` scans of protected previews): regenerate it in Vercel → Deployment Protection,
     and delete the maker's copy with the store's own delete command.
5. Never use email or chat for a value. If the client needs a value that can't be regenerated, use the
   password manager's share feature with an expiry: a 1Password item share link, Bitwarden Send or
   Keeper One-Time Share (checked 2026-12; https://support.1password.com/share-items,
   https://bitwarden.com/help/create-send.md, https://docs.keeper.io/user-guides/sharing/one-time-share).
6. Check: `secrets.py list` shows the expected names, and the `smoke` step passes with the new values.
   Record the rotation date in HANDOFF.md, not the values.

For **maker-owned**: no rotation. List the key names and where they live in HANDOFF.md → Exit plan.

### `smoke`

Run after the last change that touched hosting, DNS or secrets:
```bash
curl -sI https://{DOMAIN} | head -1                       # 200
curl -s https://{DOMAIN}/robots.txt | head -5             # indexable after cutover (no Disallow: /)
curl -s -o /dev/null -w '%{http_code}\n' https://{DOMAIN}/sitemap.xml
while read -r p; do c=$(curl -s -o /dev/null -w '%{http_code}' "https://{DOMAIN}$p"); [ "$c" = 200 ] || echo "$c $p"; done < <(head -20 content/urls.txt)
```

The user also checks these by hand:
1. Studio at `https://{STUDIO_HOST}.sanity.studio`: sign in as the client, publish a small edit, and see
   it on the site within seconds.
2. Each form: one **real** submission arrives at every destination (inbox, HubSpot contact, monday
   item). Resend shows the sending domain Verified in the client's account.
3. Analytics: a visit shows in the provider's realtime view, and a test lead records the lead event.
4. Consent banner: it shows, and declining blocks non-essential tags (when a CMP is used).
5. Search Console still shows the property verified.
6. Email for `{DOMAIN}` still sends and receives, if DNS moved.
7. A push from the client org triggers a Vercel deployment. The `vercel` step already checked this.
8. `/components/` answers 404 on the live domain, and `/brand/` answers 404 or carries
   `X-Robots-Tag: noindex, nofollow`, matching the route switch decision.

Any failure: stop, mark `blocked`, fix, rerun.

### `docs`: write HANDOFF.md

Fill `references/handoff-template.md` and write it to `HANDOFF.md` at the repo root. Values come from
`wp2next.json`, the steps above and the user's answers. Rules:
- Remove every `<!-- wp2next: … -->` comment and every section marked for another ownership model. Don't
  leave `{PLACEHOLDER}` text. If a value isn't known, write "Not set yet: ask <who>".
- Secrets: backend, vault or namespace name, key names, rotation date. **Never values.**
- People: only the names and contacts the user gives. If `github.visibility` is `public`, ask before
  including any phone number or personal email, because the file is public.
- Link the latest `.compliance/reports/<date>.md`, if one exists, with "This is not legal advice."
  Prefer the `postlaunch` report (live domain, tracking on) over the pre-launch one.
- Form destinations: which ones, who owns each account and key, key rotation dates, where the IDs live
  (`wp2next.json` `forms`), and how to test (one real submission per form).
- Internal pages: `/components/` and `/brand/`, what each is, the env switches
  (`WP2NEXT_COMPONENTS_ROUTE`, `WP2NEXT_BRAND_ROUTE`: unset = on in previews, off in production; a
  change needs a redeploy), and that both stay out of search either way.
- Brand: edition and status, sign-off rows still open, where the originals went.
- "Built with wp2next `wp2next.version`", the parity sign-off (`parity.signedOff.date` and `.by`, or
  "not signed off"), and the `departures` list.
- Facts that change (plans, prices) carry "(checked <YYYY-MM>)" and a link.
- Show the user the finished file. Commit only after a yes:
  `git add HANDOFF.md wp2next.json`, then `git commit -m "docs: client handoff guide"`.

Check: `grep -nE '\{[A-Z_]+\}|wp2next:' HANDOFF.md` prints nothing, and no line holds a value from the
secret store.

### `maker-access`: after the support period

Run on `cleanup`, or when `handoff.supportUntil` has passed. If the date hasn't passed, say so and ask
whether to go ahead early.

Before removing anything, confirm the client is admin or owner on that service. Several services delete
or lock out an account that's left with no admin: GTM deletes it, Search Console removes access, Sanity
won't let the last Administrator leave. Then remove the maker, one service at a time and each with a
yes:
- Vercel team (and the paid seat), Sanity org and project, GitHub org (or downgrade to outside
  collaborator)
- GTM, GA4, the other analytics provider, CMP, the form destinations (Resend team membership and
  keys, HubSpot user and any service key the maker created, monday board access), Clarity, Hotjar,
  CallRail
- Google Ads: unlink the MCC. Meta, LinkedIn, Microsoft Ads: partner access
- Search Console: remove the user **and delete the maker's verification token** (HTML file, meta tag,
  DNS TXT, or GA/GTM-based), so the maker can't re-verify. First check the token isn't shared with
  Merchant Center or Workspace.
- Bing Webmaster Tools, the registrar, the shared password-manager vault
- The maker's local copies: the secret-store namespace on the maker's machine (dotenv store file,
  Keychain items), `apps/web/.env.local`, `apps/studio/.env`, and the backup folder, once the client has
  confirmed they have their copy

Check: the client confirms each removal in their own UI. Then:
```bash
$PY "$SKILL/scripts/config.py" set handoff.checklist.maker-access \
  "{\"state\":\"done\",\"date\":\"$(date +%F)\"}" --project
$PY "$SKILL/scripts/config.py" set handoff.status done --project
```
Update HANDOFF.md → Handover record with the date access was removed.

---

## 3. Report

At the end of every run, print:

```
Handoff: <displayName> · model <ownership> · status <handoff.status> · support until <date>
Step                 State     Note
accounts             done
backup               done      ~/wp2next-backups/<code>/<date>
ga4                  done      property moved, G-… unchanged
...
maker-access         todo      after <supportUntil>
Open items: <blocked steps with owner>
Code changes needed: <none | file:line fix>
Next: <the next step id, or "wp2next handoff cleanup after <date>">
```

`handoff.status` stays `in-progress` until `maker-access` is `done` or `n/a`. A maker-owned handoff is
`done` once `docs` and `smoke` are done.

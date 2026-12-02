# wp2next configuration

wp2next remembers your choices in two small JSON files so you answer each question once. **Neither
file ever holds a password, token or API key.** Those live in your secret store
(`scripts/secrets.py`, see `references/secrets.md`).

| File | Location | Scope | Commit it? |
|---|---|---|---|
| User config | `${XDG_CONFIG_HOME:-~/.config}/wp2next/config.json` (override with `WP2NEXT_CONFIG=/path/file.json`) | Your defaults for every site | No (it's on your machine) |
| Project config | `wp2next.json` at the root of each site's repo | One site | Yes |

**Precedence:** project > user > built-in default. Objects merge key by key, so a project can set
`sanity.projectId` and still inherit `sanity.org` from your user config.

`wp2next init` writes the user config. `wp2next migrate` creates `wp2next.json` after the interview
and updates `phases` as checkpoints pass.

## The helper: `scripts/config.py`

Python 3.9+, standard library only. Agents use it instead of editing JSON by hand.

```bash
C=<skill folder>/scripts/config.py
$PY $C path                        # user config path
$PY $C path --project              # nearest wp2next.json (walks up from the current folder)
$PY $C show                        # effective config (defaults + user + project) as JSON
$PY $C show --scope user           # also: project, defaults
$PY $C show --expand               # replace {code} with the project's code
$PY $C get vercel.team             # one value; exit 1 if unset
$PY $C get naming.repo --expand --code acme
$PY $C set vercel.plan pro         # writes the user config
$PY $C set github '{"owner":"example-studio"}' --merge   # merge into an object
$PY $C set phases.4 done --project # writes the nearest wp2next.json
$PY $C set tracking.cmp.provider termly --project   # one field of an object
$PY $C unset tracking.tags.meta --project
$PY $C validate                    # user config + nearest wp2next.json (migrates pre-2.0 keys in place)
$PY $C validate --no-migrate       # report only; files untouched
$PY $C validate --project path/to/wp2next.json
$PY $C get tracking.tags --project # --project without FILE auto-discovers, for every command
$PY $C init-project path/to/wp2next.json --code acme --display-name "Acme Dental" \
  --domain example.com --local-slug acme --mode pixel   # or a folder: path/to/acme-site
$PY $C init-project . --code acme --legacy --repo acme-website   # a repo built by wp2next 1.x
$PY $C forms-config --project --out apps/web/src/lib/forms/config.ts   # public form IDs → code
$PY $C forms-config --project --check apps/web/src/lib/forms/config.ts # exit 1 when out of date
```

- Keys are dotted (`tracking.consent`, `phases.7`).
- Values are read as JSON when they parse (`true`, `3`, `["meta"]`, `{"id":"GTM-XXXXXXX"}`),
  otherwise as plain text.
- `set` validates before writing and refuses invalid values (exit 1). `--force` skips that; avoid it.
- `set` refuses anything that looks like a secret: keys named like `token`, `password`, `secret`,
  `apiKey`, `webhookUrl`, and values that look like known token formats (GitHub, Resend `re_…`,
  `sk-…`, HubSpot `pat-…`, JWTs such as monday.com tokens, Slack, AWS, Google, 1Password, Doppler,
  private keys). Token formats are found anywhere in a string, at any depth, including lists and the
  free-form maps (`handoff.checklist`, `departures`, `forms.recipients`…). `validate` checks the same
  way, and `show` and `get` mask them if one slipped in by hand. Only the key path is ever printed.
- Unknown keys are kept and reported as warnings, so newer files still load in older versions.
- `tracking.tags` keys may be aliases (`facebook`, `hs`, `vercel`…); `validate` warns and names the
  preferred key, and fails when two keys mean the same tag with different IDs. The alias table is read
  from `references/gtm-container.py`, so both scripts always agree.
- Public IDs stay text: `set tracking.tags.meta.id 1234567890` stores `"1234567890"`, and a bare ID
  (`set tracking.tags '{"meta":123}'`) becomes `{"id": "123"}`. Not a number
  (the same for `tracking.gtm`, `tracking.ga4` and `tracking.cmp.id`). `validate` rejects a numeric
  tag `id` written by hand.
- Pre-2.0 keys are migrated: `forms.provider` becomes `forms.destinations` (a single value becomes a
  one-item list). `show`/`get` migrate in memory; `set` and `validate` rewrite the file and say so
  (`validate --no-migrate` only reports). `set forms.provider X` writes `forms.destinations` instead,
  and `get forms.provider` still answers with the first destination.
- `init-project` needs `--code`. It copies your defaults into a new `wp2next.json`, fills the naming
  patterns with the site code, records the wp2next version that created it (`wp2next.version`), sets
  every phase to `todo`, and refuses to overwrite an existing file without `--force`.
  Given a folder (or any path not ending in `.json`) it creates the folder and writes
  `<folder>/wp2next.json`. Your `tracking.defaultExtraTags` become `tracking.tags.<key> = {"id": ""}`
  ("chosen, ID not known yet"), but only when `tracking.tagManager` is `gtm`.
  `--legacy` is for a repo built by wp2next 1.x that has no `wp2next.json` yet: it records
  `wp2next.version` `1.0.0` so `upgrade` applies every migration note. Pass the names the repo really
  uses with `--repo`, `--vercel-project` and `--studio-host` (otherwise they come from your naming
  patterns), then `set sanity.projectId` and `forms.destinations` from the repo.
- `forms-config` turns `forms.destinations`, `forms.hubspot.forms` and `forms.monday.boards` into
  `apps/web/src/lib/forms/config.ts` (public IDs only). It refuses while `wp2next.json` has errors.
  Run it again whenever those keys change; `--check` is for checkpoints and CI.
- A config folder that can't be written (for example `XDG_CONFIG_HOME` pointing nowhere) gives a
  one-line error and exit 1, not a traceback.
- Exit codes: 0 ok, 1 invalid or missing, 2 usage error.

## User config keys

`""` means "not set yet": the next interview will ask.

| Key | Allowed values | Default | What it means |
|---|---|---|---|
| `version` | `1` | `1` | File format version |
| `profile.role` | `freelancer`, `agency`, `in-house`, `site-owner` | `""` | Who you are; changes the recommendations |
| `profile.orgName` | text | `""` | Your business name, for docs and handover notes |
| `profile.defaultDisplaySuffix` | text | `""` | Optional text added to site titles (e.g. " · Acme Group") |
| `paths.reposDir` | folder | `~/Sites` | Where new site repos are created |
| `paths.localSitesDir` | folder | `~/Local Sites` | Where Local keeps its sites |
| `naming.repo` | pattern with `{code}` | `{code}-site` | GitHub repo name |
| `naming.vercelProject` | pattern | `{code}-web` | Vercel project name |
| `naming.sanityProject` | pattern | `{code}` | Sanity project name |
| `naming.studioHost` | pattern | `{code}` | Studio address: `<host>.sanity.studio` |
| `github.ownerType` | `personal`, `org` | `org` | Repos under your own account or an organization |
| `github.owner` | GitHub login or org | `""` | Account that owns new repos |
| `github.visibility` | `private`, `public`, `internal` | `private` | New repo visibility |
| `vercel.team` | team slug | `""` | Vercel team for new projects |
| `vercel.plan` | `hobby`, `pro`, `enterprise` | `pro` | Hobby is for non-commercial use only |
| `sanity.org` | organization ID | `""` | Blank = personal Sanity account |
| `sanity.plan` | `free`, `growth`, `enterprise` | `free` | Free fits most small marketing sites |
| `ownership` | `client-owned`, `maker-owned-transfer-later`, `maker-owned` | `client-owned` | Who owns the accounts the site lives in |
| `secrets.backend` | `1password`, `keeper`, `bitwarden`, `doppler`, `infisical`, `keychain`, `vercel`, `dotenv` | `dotenv` | Where passwords and keys are stored |
| `secrets.account` | text | `""` | 1Password only: account sign-in address or ID (not a password). Other stores don't use it |
| `secrets.namespace` | pattern | `wp2next/{code}` | Item, project or folder name in the store (the only naming key for secrets; the old `naming.secretsNamespace` is read only as a fallback and `validate` warns about it) |
| `secrets.vault` | vault name | unset | 1Password vault (default: your default vault). May be a user default |
| `forms.destinations` | ordered list of `resend`, `hubspot`, `monday`, `webhook`, each once | `["resend"]` | Where form submissions go (`references/forms.md`). Email (`resend`) or `webhook` is the safety net and must succeed; `hubspot` and `monday` are CRM copies made after it, and their failures are logged without losing the lead. Typical: `["resend"]`, `["resend","hubspot"]`, `["resend","monday"]`. `validate` warns when there is no safety net |
| `forms.provider` | old single value or list | — | **Deprecated** (before 2.0). Migrated to `forms.destinations`; never write it |
| `forms.monday.defaultCountry` | two-letter code, e.g. `US` | `US` | Country for phone numbers written to monday.com phone columns |
| `routes.brand`, `routes.components` | `auto`, `on`, `off` | `auto`, `auto` | The unlinked `/brand/` guide and `/components/` library. `auto` = on in development and preview, off (404) in production. Applied as env `WP2NEXT_BRAND_ROUTE` / `WP2NEXT_COMPONENTS_ROUTE` (`on`/`off`; `auto` = leave unset) in phase 11 |
| `brand.guide` | `true`, `false` | `true` | Build the private brand guide at `/brand/` (logos, colors, type from the WordPress site). `false` keeps only the `packages/brand` source of truth |
| `seo.aiCrawlers` | `allow-all`, `search-only`, `block-all`, `undecided` | `undecided` | robots.txt policy for AI crawlers. Always the user's choice; `seo aeo` presents the options |
| `seo.llmsTxt` | `true`, `false` | `false` | Publish `/llms.txt` (optional; Google Search does not use it) |
| `seo.indexNow` | `true`, `false` | `false` | Ping IndexNow (Bing and others) when content is published |
| `tracking.analytics` | `ga4`, `hubspot`, `plausible`, `fathom`, `matomo`, `posthog`, `vercel-analytics`, `none`, or a list for a hybrid (e.g. `["ga4","plausible"]`; `none` can't be combined) | `ga4` | Analytics tool. The interview proposes GA4 and you confirm or pick another |
| `tracking.tagManager` | `gtm`, `none` | `gtm` | `gtm`: every tag loads through Google Tag Manager. `none`: the analytics tool loads directly, no extra tags |
| `tracking.searchConsole.google`, `tracking.searchConsole.bing` | `true`, `false` | `true`, `true` | Verify the domain in Google Search Console and Bing Webmaster Tools (free; independent of analytics) |
| `tracking.defaultExtraTags` | list of tag keys (below) | `[]` | Tags you usually add through GTM (ignored when `tagManager` is `none`) |
| `tracking.consent` | `us-only`, `consent-mode-v2`, `cmp` (same as `consent-mode-v2`) | `us-only` | Consent setup for visitors' region |
| `tracking.cmp.provider` | `termly`, `cookieyes`, `cookiebot`, `usercentrics`, `onetrust`, `osano`, `iubenda`, `enzuzo`, `other`, `none` | `""` | Consent banner (CMP) you usually use. wp2next never picks one for you |
| `tracking.cmp.googleCertified` | `true`, `false` | `false` | Whether that CMP is on Google's certified list (matters for AdSense/Ad Manager in the EEA/UK/CH) |
| `parity.defaultMode` | `pixel`, `faithful`, `facelift` | `pixel` | Default migration mode |
| `quality.wcag` | `2.1-AA`, `2.2-AA`, `2.2-AAA` | `2.2-AA` | Accessibility target |
| `quality.useImpeccable` | `true`, `false` | `true` | Use the impeccable design skill when it is installed |
| `agent.primary` | `claude-code`, `codex`, `cursor`, `other` | `""` | Your main AI tool (changes install hints) |
| `companions.installed` | list of companion ids (the ids in `references/companions.md` §2, e.g. `sanity-toolkit`) | `[]` | Companion skills you installed (`references/companions.md`); `doctor` checks them |
| `companions.autoOffer` | `true`, `false` | `true` | Offer companion installs and post-parity reviews automatically |
| `install.method` | `plugin`, `skills-cli`, `git`, `copy`, `unknown` | `unknown` | How this skill was installed; `update` and `uninstall` detect it and record it here |
| `report.endpoint` | `https://…` or `""` | `""` | Optional. Where `wp2next report` POSTs an anonymous completion report (JSON, no auth, 10 s timeout) instead of opening a GitHub issue. Off by default; for the wp2next website's counter API once it exists (`references/commands/report.md`) |

Tag keys understood by the GTM generator: `google-ads`, `meta`, `linkedin`, `microsoft-ads`,
`clarity`, `hotjar`, `tiktok`, `callrail`, `pinterest`, `reddit`, `x`, `snap`, `hubspot`
(`$PY references/gtm-container.py --list-tags`, which also lists aliases). The public IDs of tools the site code loads
directly also live under `tracking.tags`: `plausible`, `fathom`, `matomo`, `posthog`, `vercel-analytics` (and `hubspot`,
`google-ads`, `clarity` without GTM); fields in `references/analytics-providers.md`. Any other key (a tag typed into "Other", e.g.
`nextdoor`) is kept with a warning: the generator skips it and lists it in `docs/analytics/README.md`
under "Set up by hand", and you add it in GTM yourself.

`tracking.cmp` was plain text in older files (`"cmp": "CookieYes"`). It still loads, with a warning;
`init-project` turns it into `{"provider": "cookieyes"}`.

Full example: `references/config.example.json`.

## Project keys (`wp2next.json`)

A project file may also contain any user key above to override it for this site (for example a
different `vercel.team`). On top of those:

| Key | Type | What it means |
|---|---|---|
| `code` | lowercase letters, digits, dashes (required) | Short site code; fills `{code}` everywhere |
| `displayName` | text | Public site name (Studio title, page titles) |
| `domain` | host, e.g. `example.com` (no `https://`) | Production domain |
| `localSlug` | text | Local site folder; the site runs at `https://<localSlug>.local` |
| `repo`, `vercelProject`, `studioHost` | text | Final names, after the patterns are filled in |
| `sanity.projectId`, `sanity.dataset` | text | Set when the Sanity project is created (phase 7) |
| `mode` | `pixel`, `faithful`, `facelift` | This site's mode |
| `breakpoint` | number or `null` | WP's own desktop breakpoint, measured in phase 1 |
| `forms.destinations`, `forms.source`, `forms.recipients` | list, text, list | Delivery destinations (as above), source label (the domain), and who gets each form by email: addresses or `{"form": "...", "to": ["..."]}` (they become env `FORMS_TO`) |
| `forms.hubspot.forms` | `{ "<form type>" or "*": "<form GUID>" or { "guid", "mode", "consent" } }` | How each form type is recorded in HubSpot. A GUID string = `mode: "form"` (Forms API: marketing contact, visit attribution, consent recorded). `{"mode": "crm"}` = CRM upsert by email (non-marketing contact, no GUID). `consent` = `{ "processText", "marketingText", "subscriptionTypeId" }`, the exact checkbox wording, only when the HubSpot form has consent options on. Newsletter forms always use `form`. Form types with no entry are skipped and reported |
| `forms.monday.boards` | `{ "<form type>" or "*": { "boardId", "groups", "columns", "topicField", "itemName" } }` | Where each form type lands in monday.com. `boardId` (digits, as text), `groups` = `{ "<topic>" or "*": "<group id>" }` (no match → skipped; never the board's top group), `columns` = `{ "<field>": { "id": "<column id>", "type": "email" / "phone" / "long_text" / "text" / "status" / "dropdown" / "link" / "date" / "numbers" } }`. `topicField` picks the group (default `topic`); `itemName` is a template (default `"{firstName} {lastName}"`) |
| `routes.brand`, `routes.components` | as above | This site's internal-route switches |
| `brand.guide` | as above | This site gets the `/brand/` guide |
| `brand.slug` | lowercase letters, digits, dashes | Brand file name: `packages/brand/brands/<slug>.json` (default: `code`) |
| `brand.edition` | version like `1.0` or `1.0.0`, or `""` | Brand guide edition, mirrored from `brands/<slug>.json` `edition.version` |
| `brand.status` | `proposed`, `approved`, `released` | `proposed` until the client signs off (`docs/brand-signoff.md`); `released` once the guide is shared externally, a revised mark is used, or the site is aligned in production |
| `brand.signedOff` | `{ "date": "YYYY-MM-DD", "by": "..." }` or `null` | When the brand was approved, and by whom (a role, not a personal email) |
| `seo.aiCrawlers`, `seo.llmsTxt`, `seo.indexNow` | as above | This site's choices |
| `seo.lastParity`, `seo.lastAudit` | `YYYY-MM-DD` / ISO timestamp, or `""` | Last `seo parity` / `seo audit` run (`.wp2next/seo/`) |
| `content.voiceGuide` | path | Voice guide used by `content refresh` (default `docs/content/voice.md`) |
| `content.lastAudit` | `YYYY-MM-DD` / ISO timestamp, or `""` | Last `content audit` run (`.wp2next/content/`) |
| `tracking.analytics`, `tracking.tagManager`, `tracking.searchConsole` | as above | This site's tracking stack, confirmed in the migrate interview |
| `tracking.gtm`, `tracking.ga4` | `GTM-XXXXXXX`, `G-XXXXXXXXXX` | Container and measurement IDs (public IDs, not secrets). Only with `tagManager: gtm` / `analytics` incl. `ga4` |
| `tracking.gscProperty` | text, e.g. `sc-domain:example.com` | Search Console Domain property, set once verified (`""` until then) |
| `tracking.tags` | object, `{ "<tag key>": { "id": "...", ... } }` | Extra GTM tags and their public IDs, as text. `"id": ""` = chosen, ID not known yet: the generator skips it with a warning and the README lists it as open |
| `tracking.leadParams` | list of lower_snake_case names | Event parameters the lead event carries; must match what `ContactForm` pushes. Default when unset: `["form_type", "form_location"]` |
| `tracking.consent` | as above | This site's consent setup |
| `tracking.cmp` | `{ "provider", "id", "googleCertified", "detectedFromWp" }` | This site's consent platform. `id` = the CMP's public site key (Termly website UUID, CookieYes website key, Cookiebot CBID, Usercentrics settings ID, OneTrust domain script ID…). `detectedFromWp` = what phase 1 found on the WordPress site (plugin slug or script host, e.g. `complianz-gdpr`); `""` if nothing |
| `secrets.record` | Keeper record UID | **Per site.** The one Keeper record that holds this site's keys |
| `secrets.project` | ID or name | **Per site.** Bitwarden Secrets Manager project ID, Doppler project, or Infisical project ID |
| `secrets.config` | name | **Per site.** Doppler config (default `dev`) |
| `secrets.env` | slug | **Per site.** Infisical environment (default `dev`) |
| `secrets.environmentId` | ID | **Per site.** 1Password Environment ID (switches `secrets.py` to Environments mode) |
| `compliance.industry` | list of `health`, `legal`, `finance` (incl. lending), `real-estate`, `alcohol-cannabis` (incl. vape), `education`, `nonprofit`, `kids` (under-13 audience), or `["none"]` | Industry rules the `compliance` scan checks for. `[]` = not asked yet |
| `compliance.regions` | list of `us`, `us-<state>` (e.g. `us-ca`), `eu-uk` (EEA, UK, Switzerland), `canada`, `other` | Where visitors are. Drives consent and which privacy laws the scan considers |
| `compliance.lastScan` | `YYYY-MM-DD` or `""` | Date of the last `compliance` report (`.compliance/reports/<date>.md`) |
| `handoff.status` | `not-started`, `in-progress`, `done` | Client handover progress (`wp2next handoff`) |
| `handoff.supportUntil` | `YYYY-MM-DD` or `""` | End of the agreed support period after handover |
| `handoff.checklist` | object, `{ "<item>": { ... } }` | Free-form record of each handover step (e.g. `{"github": {"done": true, "date": "2026-12-01"}}`); written by `handoff` |
| `phases` | `{ "1": "done" … "12": "todo" }` | Each phase is `done`, `in-progress` or `todo`. Phase 0 (the interview) is not tracked |
| `wp2next.version` | version, e.g. `2.0.0` | The wp2next version that built (or last upgraded) this site. Set by `init-project`; `upgrade` reads it to pick the migration notes in `CHANGELOG.md`, then updates it |
| `parity.signedOff` | `{ "date": "YYYY-MM-DD", "by": "..." }` or `null` | When parity was signed off and by whom (a role like `client`, not a personal email). Before sign-off, `optimize` only applies changes with no visual effect |
| `lighthouse.lastRun` | `YYYY-MM-DD` / ISO timestamp, or `""` | Last `scripts/lighthouse.mjs` run (reports in `.wp2next/lighthouse/`) |
| `optimize.lastRun` | `YYYY-MM-DD` / ISO timestamp, or `""` | Last `optimize` run |
| `status.dashboardUrl` | `https://…` or `""` | Private URL of the published `status --dashboard` page, reused on the next publish |
| `departures` | list of text or objects | Intentional differences from WordPress, with reason and who approved |
| `report.status` | `not-asked`, `declined`, `sent`, `pending` | Opt-in completion count (`wp2next report`). Offered once after phase 12; `declined` is never asked again; `pending` = approved but not sent yet |
| `report.mode` | `anonymous`, `showcase`, or `""` | What was (or will be) sent. `showcase` adds the site name and domain, only with the client's permission |
| `report.id` | UUID or `""` | Random report ID made by `report.py` once; a resend reuses it so the counter can drop duplicates. Not shown by `status` |
| `report.sentAt` | ISO timestamp or `""` | When the report went out |
| `report.issueUrl` | `https://…` or `""` | The GitHub issue it created (empty for an endpoint POST) |
| `report.endpoint` | as above | Per-site override of the user's `report.endpoint` |
| `report.sourceType` | `gutenberg`, `php-templates`, `block-theme`, `elementor`, `divi`, `wpbakery`, `beaver-builder`, `bricks`, `oxygen`, `avada`, `other` | Optional. Overrides the source type `report.py` detects from the playbooks in CLAUDE.md |

Example:

```json
{
  "version": 1,
  "code": "acme",
  "displayName": "Acme Dental",
  "domain": "example.com",
  "localSlug": "acme",
  "repo": "acme-site",
  "vercelProject": "acme-web",
  "studioHost": "acme",
  "github": { "owner": "example-studio", "visibility": "private" },
  "vercel": { "team": "example-studio" },
  "sanity": { "org": "", "projectId": "", "dataset": "production" },
  "secrets": { "backend": "1password", "namespace": "wp2next/acme", "vault": "Sites" },
  "mode": "pixel",
  "breakpoint": 992,
  "forms": {
    "destinations": ["resend", "hubspot"],
    "source": "example.com",
    "recipients": [{ "form": "Contact", "to": ["office@example.com"] }],
    "hubspot": {
      "forms": {
        "contact": { "mode": "crm" },
        "newsletter": {
          "guid": "1a2b3c4d-1a2b-1a2b-1a2b-1a2b3c4d5e6f",
          "consent": {
            "processText": "I agree to Acme Dental storing my details to reply to me.",
            "marketingText": "Send me the monthly newsletter.",
            "subscriptionTypeId": "12345678"
          }
        }
      }
    },
    "monday": { "boards": {}, "defaultCountry": "US" }
  },
  "tracking": {
    "analytics": ["ga4", "hubspot"],
    "tagManager": "gtm",
    "searchConsole": { "google": true, "bing": true },
    "gtm": "GTM-ABC1234",
    "ga4": "G-ABCDE12345",
    "gscProperty": "sc-domain:example.com",
    "tags": {
      "google-ads": { "id": "AW-123456789", "leadLabel": "AbCdEf123GhIjK" },
      "hubspot": { "id": "12345678" },
      "meta": { "id": "" }
    },
    "leadParams": ["form_type", "form_location"],
    "consent": "consent-mode-v2",
    "cmp": { "provider": "termly", "id": "", "googleCertified": true, "detectedFromWp": "complianz-gdpr" }
  },
  "compliance": { "industry": ["health"], "regions": ["us", "us-ca", "eu-uk"], "lastScan": "2026-11-20" },
  "handoff": { "status": "not-started", "supportUntil": "", "checklist": {} },
  "phases": {
    "1": "done", "2": "done", "3": "done", "4": "in-progress", "5": "todo", "6": "todo",
    "7": "todo", "8": "todo", "9": "todo", "10": "todo", "11": "todo", "12": "todo"
  },
  "departures": [
    { "what": "Footer link contrast raised to 4.5:1", "why": "WCAG 2.2 AA", "approvedBy": "client", "date": "2026-12-01" }
  ],
  "wp2next": { "version": "2.0.0" },
  "parity": { "signedOff": null },
  "lighthouse": { "lastRun": "" },
  "status": { "dashboardUrl": "" },
  "optimize": { "lastRun": "" },
  "routes": { "brand": "auto", "components": "auto" },
  "brand": { "guide": true, "slug": "acme", "edition": "", "status": "proposed", "signedOff": null },
  "seo": { "aiCrawlers": "search-only", "llmsTxt": false, "indexNow": true, "lastParity": "", "lastAudit": "" },
  "content": { "voiceGuide": "docs/content/voice.md", "lastAudit": "" },
  "report": { "status": "not-asked", "mode": "", "id": "", "sentAt": "", "issueUrl": "", "endpoint": "" }
}
```

A monday.com board entry looks like this (how to find the IDs: `docs/guides/forms-and-crm.md` → monday.com):

```json
{ "contact": {
    "boardId": "1234567890",
    "groups": { "sales": "new_group_ab12", "*": "topics" },
    "columns": {
      "email": { "id": "email_mkx1", "type": "email" },
      "phone": { "id": "phone_mkx2", "type": "phone" },
      "topic": { "id": "status", "type": "status" },
      "message": { "id": "long_text_mkx3", "type": "long_text" }
    } } }
```

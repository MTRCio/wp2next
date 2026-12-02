# Interview question bank (single source of truth)

Used by `init` (global defaults → user config) and `migrate` (per site → `wp2next.json`).
Other files point here; do not copy questions elsewhere.

## Rules

- **Ask before acting.** In `migrate`, do not read the WP database, scaffold, query or create anything
  until the echo-back table is confirmed. Fine before that: listing folders in `paths.localSitesDir`,
  reading config, and fetching the site's public home page once with `curl` to detect trackers and a
  consent banner (see [Detect before asking](#detect-before-asking-migrate)).
- **Load defaults first:** `$PY "$SKILL/scripts/config.py" show` (`$SKILL` = this skill's folder).
  Precedence: project `wp2next.json` > user config > built-in default.
- **Skip what config already fixes**, but still show it in the echo-back table (source `config`).
  A value counts as fixed when it is non-empty in user or project config. `init` re-asks everything,
  with the current value first. Exception: the tracking stack (M4 Q1) is always confirmed per site.
- **Tool:** `AskUserQuestion` when available. Max 4 questions per call, 2–4 options per question,
  `multiSelect` where marked. The user can always type into "Other". Headers ≤ 12 characters.
- **No tool** (Codex, Cursor, other agents, or a headless run): ask the same batch in chat as the
  numbered list in [Chat fallback](#chat-fallback). One batch per message. Wait for the answer.
- **Option order:** the best-practice option goes first and its label ends with `(Recommended)`.
  For a fact about the user (their domain, their role) there is no best practice: put the current or
  detected value first, labeled `(current)` or `(detected)`. **Vendor choices with no clear best
  practice (which consent banner, which privacy-first analytics tool) get no "(Recommended)" label;**
  the detected or current one goes first. Never pick a CMP for the user.
- **Free-text answers** (code, domain, names, IDs): offer 1–3 best guesses as options; the user types
  the real value into "Other".
- **Plain language.** Questions are read by non-experts. One sentence of why in each option description.
  Link to `docs/guides/accounts-and-plans.md` etc. instead of explaining plans at length.
- **Prices and limits change.** Quote them only as written here, with "(checked 2026-12)".
- **Never ask for secrets** (tokens, passwords, API keys, `BWS_ACCESS_TOKEN`, Keeper one-time tokens)
  in the interview or in chat. Secrets go through `scripts/secrets.py put` later. Tracking IDs (GTM-,
  G-, pixel IDs, CMP site keys) and secret-store record/project IDs are not secrets; tracking IDs are
  collected in migrate phase 5, not here.
- **Follow-ups** are allowed when an answer opens a branch (e.g. "Other secret manager"). Group the
  follow-ups that one batch opens into one call (still max 4 questions); ask a question only when its
  condition is met.
- **Not legal advice.** Consent, region and industry questions decide what wp2next sets up and what the
  `compliance` scan checks. Say so once if the user asks "do I legally need X?", and point them to a
  lawyer for the answer.

---

## `init` interview (global defaults)

Before batch I1, detect what you can, without printing secrets:
`gh api user --jq .login` and `gh api user/orgs --jq '.[].login'` (GitHub owners), `vercel teams ls`
(Vercel teams), `command -v op bws ksm doppler infisical security` (installed secret-manager CLIs),
`ls "$HOME/Local Sites"` (Local folder), the agent you are running in.

### Batch I1: who you are and where code lives

| # | header | question | options (first = recommended/current) | multi | key |
|---|---|---|---|---|---|
| 1 | Role | What best describes you? | **Freelancer** – I build sites for clients · **Agency** – a team building for clients · **In-house** – I work for the business that owns the site · **Site owner** – it's my own site | no | `profile.role` |
| 2 | GitHub | Where should new site repos live on GitHub? | **An organization (Recommended)** – free GitHub org; easy to add teammates or hand a repo to a client · **My personal account** – fine for your own site or solo work | no | `github.ownerType` |
| 3 | GH owner | Which GitHub account or org name? | detected org(s) and `gh` user as options, `(detected)` | no | `github.owner` |
| 4 | Visibility | Repo visibility? | **Private (Recommended)** – client sites are not open source · **Public** | no | `github.visibility` |

Recommendation logic for Q2: freelancer/agency → org. Site owner → org too (Recommended: a free
organization in the business's name, matching `docs/guides/accounts-and-plans.md`, so a contractor can be
added and removed cleanly); personal is acceptable for someone who will always work alone.

Role `site-owner`, batch I3 Q1: show **I own everything (Recommended)** – the accounts are in your
or your business's name; invite helpers as members (→ `client-owned`, since the site owner *is* the
client) · **A contractor owns them for now, transfer later** (→ `maker-owned-transfer-later`). Don't
show "Client owns, you're invited" to a site owner.

### Batch I2: hosting and CMS plans

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Vercel plan | Which Vercel plan will sites deploy on? | **Pro (Recommended)** – required for any business site, including your own; $20/mo per deploying seat (checked 2026-12) · **Hobby** – free, but personal/non-commercial use only · **Enterprise** | no | `vercel.plan` |
| 2 | Vercel team | Which Vercel team? | detected teams `(detected)` · "Create one later" | no | `vercel.team` |
| 3 | Sanity plan | Which Sanity plan by default? | **Free (Recommended)** – fits most small marketing sites: up to 20 users, 2 roles, public datasets, hard usage caps (checked 2026-12) · **Growth** – $15 per editor seat/mo; more roles, private datasets, pay-as-you-go instead of hard caps · **Enterprise** | no | `sanity.plan` |
| 4 | Sanity org | Sanity organization ID? (Blank = personal account.) | "Personal account (no org)" · "I'll paste the org ID" | no | `sanity.org` |

Details and sources: `docs/guides/accounts-and-plans.md`. Vercel Hobby forbids commercial use (Vercel ToS),
so any client or business site needs Pro. That includes a site owner's own business site: the role
never removes the warning.

### Batch I3: ownership and secrets

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Ownership | Who should own each site's accounts (GitHub, Vercel, Sanity, domain)? | **Client owns, you're invited (Recommended)** – client keeps control if you part ways · **You own now, transfer later** – faster start; write down the transfer steps · **You own and run it** – for your own sites or managed-hosting deals | no | `ownership` → `client-owned` / `maker-owned-transfer-later` / `maker-owned` |
| 2 | Secrets | Where should API tokens and keys be stored? Use the password manager you already have. | Put detected CLIs first, `(detected)`. Otherwise: **1Password** · **Bitwarden** (Secrets Manager) · **Keeper** · **None of these** | no | `secrets.backend` |
| 3 | Forms | Where should website form submissions go? Pick all that apply. | **Email via Resend (Recommended)** – each message arrives in an inbox; the safety net if a CRM is down; needs a Resend account and a verified sending domain · **HubSpot** – also creates or updates the contact in HubSpot · **monday.com** – also adds an item to a monday.com board · **Webhook** – posts each message as JSON to Zapier, Make, n8n or your own system | yes | `forms.destinations` (order below) |
| 4 | Parity | Default goal when moving a site? | **Pixel parity (Recommended)** – desktop looks exactly like WordPress; mobile is redesigned · **Faithful** – same content and brand, small visual differences OK · **Facelift** – same content, pages and URLs, new design | no | `parity.defaultMode` → `pixel` / `faithful` / `facelift` |

Q3 order and defaults: write `forms.destinations` in this order: `resend`, `webhook`, `hubspot`,
`monday` (safety nets first). Nothing selected → `["resend"]`. Only HubSpot and/or monday.com selected
→ say once: "Without email or a webhook, a failed CRM write means the visitor has to retry. Add Email
via Resend as a safety net?" (**Yes, add it (Recommended)** · **No, CRM only**). Never write the old
`forms.provider` key. Account and key setup per service: `docs/guides/forms-and-crm.md`; the keys themselves
are stored per site in `migrate`, never here.

Follow-up for Q2 "None of these" / "Other" (1 question, header "Secret store"):
**Doppler** · **Infisical** · **macOS Keychain** (built in, Mac only; don't offer it on Windows or Linux) · **Plain .env files** (gitignored;
simplest, least safe). Typed "Vercel" → `vercel` (Vercel env is the source of truth). Values:
`1password|keeper|bitwarden|doppler|infisical|keychain|vercel|dotenv`.

Then, **only for 1Password**, ask "Which 1Password account?" (detected sign-in addresses from
`op account list` first, `(detected)`; the user may type one) → `secrets.account`, and optionally
"Default vault for site items?" (**Your default vault (Recommended)** · type a vault name) →
`secrets.vault`. No other backend reads `secrets.account`.
The store's per-site settings (Keeper record, Bitwarden/Doppler/Infisical project, 1Password
Environment) are asked in `migrate` (M3 follow-up) and saved in `wp2next.json`, never here: in the user
config they would make every site share one store. Setup per manager: `references/secrets.md` and
`docs/guides/secrets.md`.

### Batch I4: tracking, quality, agent

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Tracking | Which tracking setup should new sites start from? You confirm it for each site. | **Google stack: GA4 + Tag Manager + Search Console (Recommended)** – free; GA4 feeds Google Ads bidding and links to Search Console; Tag Manager adds ad tags without code changes · **HubSpot** – when HubSpot CRM is where leads live; its tracking code ties form leads to contacts · **Privacy-first (Plausible, Fathom or Matomo)** – simple, cookieless dashboards; no Google Ads conversion import · **Other or none** – PostHog, Vercel Web Analytics, or no analytics | no | `tracking.analytics`, `tracking.tagManager` (mapping below) |
| 2 | Visitors | Where are your sites' visitors, usually? | **Mostly US / outside Europe** – no cookie banner by default · **Includes EU, UK or Switzerland** – needs Google Consent Mode v2 and a consent banner (CMP) | no | `tracking.consent` → `us-only` / `consent-mode-v2` |
| 3 | Quality | Quality checks? | **WCAG 2.2 AA + impeccable reviews (Recommended)** – accessibility standard plus automated design critique/audit · **WCAG 2.2 AA only** – skip impeccable | no | `quality.wcag` = `2.2-AA`; `quality.useImpeccable` true/false |
| 4 | Agent | Which AI coding tool do you mainly use? | **Claude desktop app (Recommended)** · **Claude Code in a terminal** · **Codex** · **Cursor** (mark the one you are running in `(detected)`; Other is typed) | no | `agent.primary` → `claude-code` (both Claude options: same engine and `~/.claude`) / `codex` / `cursor` / `other` |

Q1 mapping (also used by M4 Q1):

| Answer | `tracking.analytics` | `tracking.tagManager` |
|---|---|---|
| Google stack | `"ga4"` | `"gtm"` |
| HubSpot | `"hubspot"` | ask "Ad tags" below |
| Privacy-first | ask "Tool" below: `"plausible"` / `"fathom"` / `"matomo"` | ask "Ad tags" below |
| Other or none | ask "Tool" below: `"posthog"` / `"vercel-analytics"` / `"none"` | ask "Ad tags" below |
| Typed hybrid, e.g. "GA4 + Plausible" | `["ga4","plausible"]` | `"gtm"` |
| Typed tool wp2next doesn't support (e.g. Simple Analytics) | `"none"`; name the tool in CLAUDE.md as set up by hand | ask "Ad tags" below |

`tracking.searchConsole` is not asked in init: it defaults to Google + Bing (both free, independent of
the analytics tool). `migrate` asks it per site.

**I4 follow-ups** (one call, only the questions whose condition holds):

| # | header | when | question | options | multi | key |
|---|---|---|---|---|---|---|
| a | Tool | Q1 = privacy-first | Which privacy-first tool? | **Plausible** – cookieless, simple goals and funnels, Search Console link; from $9/mo (checked 2026-12) · **Fathom** – cookieless, managed only, Search Console on every plan; from $15/mo (checked 2026-12) · **Matomo** – closest to GA4 in depth; cloud or self-hosted | no | `tracking.analytics` |
| a | Tool | Q1 = other or none | Which one? | **PostHog** – analytics plus funnels and session replay; large free tier · **Vercel Web Analytics** – zero setup on Vercel; custom events need Pro (checked 2026-12) · **None** – no analytics | no | `tracking.analytics` |
| b | Ad tags | Q1 ≠ Google stack | Will sites need ad or marketing tags (Google Ads, Meta, LinkedIn…)? | **Yes – use Google Tag Manager (Recommended if you run ads)** – one place for every tag; consent applies to all of them · **No – load the analytics tool directly** – fewer moving parts; no extra tags | no | `tracking.tagManager` → `gtm` / `none` |
| c | Extra tags | Q1 = Google stack (or b = Yes, in a second 1-question call) | Which ad tags do your sites usually need? | **Google Ads** · **Meta Pixel** · **LinkedIn Insight** · **Microsoft Ads (UET)** | yes | `tracking.defaultExtraTags` (keys `google-ads`, `meta`, `linkedin`, `microsoft-ads`; none selected = `[]`) |
| d | CMP | Q2 = Includes EU… | Which consent banner (CMP) do you usually use? | **I'll choose per site** · **Termly** · **CookieYes** · **Cookiebot** (type Usercentrics, OneTrust, Osano, iubenda or Enzuzo in "Other") | no | `tracking.cmp.provider` (`""` for "per site"); `tracking.cmp.googleCertified` = true for the eight named products (Google's certified CMP list, checked 2026-12) |

Without a tag manager (`tagManager = none`), `defaultExtraTags` is not asked; set it to `[]`.
HubSpot with GTM: HubSpot loads as the GTM tag `hubspot`, so add `hubspot` to `defaultExtraTags`.

### Batch I5: folders and naming

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Repos dir | Where should new site repos be created? | **~/Sites (Recommended)** · current folder `(current)` · "~/Developer" | no | `paths.reposDir` |
| 2 | Local dir | Where does Local keep its sites? | **~/Local Sites (Recommended)** – Local's default | no | `paths.localSitesDir` |
| 3 | Naming | How should each site's resources be named? `{code}` is a short site code like `acme`. | **Defaults (Recommended)** – repo `{code}-site`, Vercel `{code}-web`, Sanity `{code}`, Studio `{code}.sanity.studio`, secrets `wp2next/{code}` · **Custom** – I'll type patterns | no | `naming.repo`, `naming.vercelProject`, `naming.sanityProject`, `naming.studioHost`, `secrets.namespace` |
| 4 | Org name | Your business or display name (for docs and handover notes)? Optional. | "Skip" · detected GitHub org name | no | `profile.orgName` |

Custom naming follow-up: ask in chat for each pattern; each must contain `{code}`. The secrets pattern
is saved as `secrets.namespace` (the only key for it).

### After init

1. Echo back the init table (below) and wait for "yes".
2. Write each key: `$PY "$SKILL/scripts/config.py" set <key> <value>` (user config), then
   `$PY "$SKILL/scripts/config.py" validate`. Objects: `set tracking.cmp.provider termly`,
   lists: `set tracking.analytics '["ga4","plausible"]'`.
3. Run `doctor` (`references/commands/doctor.md`).

Init echo-back template:

| Setting | Value | Source |
|---|---|---|
| Role / org name | `profile.role` / `profile.orgName` | answer |
| GitHub | `github.ownerType` `github.owner`, repos `github.visibility` | answer / detected |
| Vercel | team `vercel.team`, plan `vercel.plan` | answer |
| Sanity | org `sanity.org` (blank = personal), plan `sanity.plan` | answer |
| Ownership | `ownership` | answer |
| Secrets | `secrets.backend` (1Password: account `secrets.account`, vault `secrets.vault`), namespace `secrets.namespace` | answer |
| Forms | `forms.destinations` (e.g. Resend → HubSpot) | answer |
| Tracking stack | analytics `tracking.analytics`, tag manager `tracking.tagManager`, Search Console: Google + Bing (default) | answer / default |
| Extra tags | `tracking.defaultExtraTags` (only with GTM) | answer |
| Consent | `tracking.consent`, CMP `tracking.cmp.provider` (blank = choose per site) | answer |
| Parity default | `parity.defaultMode` | answer |
| Quality | WCAG `quality.wcag`, impeccable `quality.useImpeccable` | answer |
| Folders | repos `paths.reposDir`, Local `paths.localSitesDir` | answer |
| Naming | repo / Vercel / Sanity / Studio / secrets patterns | answer |
| Agent | `agent.primary` | answer |
| Config file | output of `config.py path` | derived |

Warnings to print under the table when they apply:
- `vercel.plan = hobby`, whatever the role: "Hobby is for personal, non-commercial use only. A business
  site, including your own, needs Pro." (checked 2026-12, [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines))
- `github.ownerType = personal` and role is agency: "An org makes handover and teammates easier."
- `secrets.backend = dotenv`: "Plain .env files are the least safe option. Keep them out of git and backups."
- `tracking.analytics` without `ga4` and `google-ads` in `defaultExtraTags`: "Without GA4, Google Ads
  needs its own conversion tag (the `google-ads` tag in Tag Manager), or bidding loses its signal."
- `tracking.analytics = vercel-analytics` with `vercel.plan = hobby`: "Hobby has no custom events, so
  leads aren't counted (checked 2026-12)."
- `forms.destinations` includes `hubspot` and `tracking.analytics` without `hubspot`: "HubSpot gets the
  leads but can't tie them to visits without its tracking code. Add HubSpot to analytics, or keep it as
  CRM only."
- `forms.destinations` without `resend` or `webhook`: "No email safety net: a failed CRM write means
  the visitor has to retry."

---

## `migrate` interview (per site)

### Detect before asking (migrate)

Before batch M1:
- `$PY "$SKILL/scripts/config.py" show` → defaults. If there is no user config, offer `init` first
  (one question: **Run init first (Recommended)** · **Continue with built-in defaults**).
- `ls "<paths.localSitesDir>"` → Local site folders for M1 Q4.
- If the user named a site in the request (`migrate acme`, a domain, a Local folder), pre-fill from it.
- If a `wp2next.json` already exists in the target repo, this is a resume: show its echo-back table,
  ask only for blanks, and hand over to `status`.

Before batch M4, once the domain (M1 Q3) or the Local site (M1 Q4) is known, fetch the home page once
and look for trackers and a consent banner. This reads only public HTML; it is not the database scan.
Use the "tracker scan" one-liner in `references/commands/migrate.md` → phase 1 ("Detect the consent
platform and trackers") against `https://<domain>/` (or `https://<localSlug>.local/` with `curl -k`).
Use the hits only to pre-fill M4 and M4b as `(detected)`. They are hints: the signatures are
unconfirmed, a banner may load only for EU visitors, and phase 1 confirms them from `active_plugins`.

### Batch M1 (A. Site)

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Site code | A short code for this site, used in repo and project names (lowercase, e.g. `acme`). | 1–2 guesses from the Local folder or domain | no | `code` |
| 2 | Name | The site's public name (Studio title, docs), e.g. "Acme Dental". | guess from the code/folder, title-cased | no | `displayName` |
| 3 | Domain | Production domain? | guess `<code>.com` · "No domain yet" | no | `domain` |
| 4 | Local site | Which Local site is it? | up to 3 matching folders `(detected)` · **Not in Local yet** | no | `localSlug` |

"Not in Local yet": point to `docs/guides/wordpress-into-local.md` (Local Connect, migration plugins, manual
DB+files; REST-only fallback in `references/playbooks/block-themes-rest.md`). Pause the migrate run until the
site is in Local, or continue REST-only if the user has no other way.

### Batch M2 (A. Hosting, B. Goals)

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Live host | Where is the live WordPress site hosted, and what access do you have? | **WP Engine or Flywheel** – Local Connect can pull it · **Other host, with WP admin + hosting login** · **Other host, WP admin only** · **No access** – public site only | no | CLAUDE.md → Brief |
| 2 | Goal | What should the new site look like? | config `parity.defaultMode` first, `(Recommended)`; then the other two of **Pixel parity** – desktop identical to WP, mobile redesigned · **Faithful** – same content and brand, minor visual differences OK · **Facelift** – same content, pages, URLs and SEO; new design | no | `mode` → `pixel` / `faithful` / `facelift` |
| 3 | Blog | Keep the blog/posts? | **Keep all posts and archives (Recommended)** – keeps search traffic · **Keep posts, drop archives** – archive URLs get 301 redirects · **No blog** – posts are redirected to the closest page | no | CLAUDE.md → Brief (Scope) |
| 4 | Languages | How many languages? | **One (Recommended)** · **Two or more** – multilingual plugin (WPML, Polylang…); needs locale routing and adds time | no | CLAUDE.md → Brief |

"No access" or "WP admin only": cutover will need whoever controls DNS (M3 Q4); note it.
"Two or more": warn that multilingual is not covered by the default phases; agree the URL scheme before phase 6.

### Batch M3 (B. Team and timing, C. Accounts)

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Editors | How many people will edit content? | **1–3 (Recommended fit for Sanity Free)** · **4–20** · **More than 20, or need editor roles** – needs Sanity Growth | no | CLAUDE.md → Brief; check `sanity.plan` |
| 2 | Deadline | Launch date or hard deadline? | **No fixed date** · **Within 4 weeks** · **A specific date** (type it) | no | CLAUDE.md → Brief |
| 3 | Accounts | Use your saved accounts? (description lists: GitHub `github.owner`, Vercel `vercel.team` (`vercel.plan`), Sanity `sanity.org` (`sanity.plan`), secrets `secrets.backend`) | **Yes, use them (Recommended)** · **Change for this site** | no | `github.*`, `vercel.*`, `sanity.*`, `secrets.backend` |
| 4 | DNS | Who can change DNS for the domain? | **I can** – I have the registrar/DNS login · **The client** – I'll ask them · **Their IT person or web host** · **Not sure** | no | CLAUDE.md → Cutover |

"Change for this site" → one follow-up batch with I1 Q3, I2 Q2, I2 Q4 and I3 Q2; save the answers in
`wp2next.json` (project overrides user). If ownership is `client-owned`, ask whose GitHub org, Vercel
team and Sanity org to use: the client's, with you invited.
Editors "More than 20" with `sanity.plan = free`: flag it in the echo-back (Free caps at 20 users).

**M3 follow-up: secret store for this site** (one call, keyed on the site's `secrets.backend`; these
are the settings `scripts/secrets.py` needs; all are IDs or names, never secret values; written with
`--project` only):

| backend | header | question | options | key |
|---|---|---|---|---|
| `1password` | 1P mode | Store this site's keys in a 1Password Environment or a vault item? | **Environment (Recommended if your plan has Environments)** – paste its ID; works with the 1Password MCP server · **Vault item** – one Secure Note named `<secrets.namespace>`, works on every plan | `secrets.environmentId` (Environment only) |
| `1password` | Vault | Which vault holds the item? (vault item mode only) | `secrets.vault` `(current)` or **Default vault (Recommended)** · type a vault name | `secrets.vault` |
| `keeper` | Keeper rec | Which Keeper record holds this site's keys? (required) | **Create a new record for this site (Recommended)** – one record per site keeps keys apart; then paste its UID · **Paste an existing record's UID** | `secrets.record` |
| `bitwarden` | BW project | Which Bitwarden Secrets Manager project? (required) | **Create a new project for this site (Recommended)** – then paste its ID · **Paste an existing project ID** | `secrets.project` |
| `doppler` | Doppler | Doppler project and config for this site? | **Project `{code}`, config `dev` (Recommended)** – create the project if needed · **Use the folder's `doppler setup`** – leaves both unset · type `project/config` | `secrets.project`, `secrets.config` |
| `infisical` | Infisical | Infisical project ID and environment? | **Paste the project ID, environment `dev` (Recommended)** · **Use the folder's `.infisical.yaml`** – leaves both unset | `secrets.project`, `secrets.env` |
| `keychain`, `vercel`, `dotenv` | — | nothing to ask | — | — |

Keeper and Bitwarden ignore `secrets.namespace` and stop with an error without their record/project.
How to create each one: `references/secrets.md` → that backend. Never ask for the access token
(`BWS_ACCESS_TOKEN`, a Keeper one-time token, `op` sign-in): the user sets that up on their machine.
"Create … now": the user does it in the manager's app; wait for the ID, or leave it blank and list it
as open before phase 7 (phase 7 is the first `secrets.py put`).

### Batch M4 (D. Tracking stack, Search Console, visitors, consent)

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Tracking | How should this site measure visitors? (description: what the scan found, e.g. "WordPress loads GA4 G-… via GTM-…") | **Google stack: GA4 + Tag Manager + Search Console (Recommended)** – free; GA4 feeds Google Ads bidding; Tag Manager holds every ad tag · **HubSpot** – when HubSpot CRM is where leads live · **Privacy-first (Plausible, Fathom or Matomo)** – cookieless dashboards; no Google Ads conversion import · **Other or none** – PostHog, Vercel Web Analytics, or no analytics. Append `(detected)` or `(your default)` to the matching label. | no | `tracking.analytics`, `tracking.tagManager` (mapping in I4) |
| 2 | Search | Verify the domain with the search engines? Free, and independent of the analytics tool. | **Google Search Console (Recommended)** – shows search queries and indexing problems after the move · **Bing Webmaster Tools (Recommended)** – imports from Google Search Console in a few clicks | yes | `tracking.searchConsole.google`, `.bing` (unselected = `false`) |
| 3 | Visitors | Where are the site's visitors? Pick all that apply. | **United States** · **EU, UK or Switzerland** – needs Google Consent Mode v2 and a consent banner · **Canada** · **Elsewhere**. US states can be typed into "Other" (e.g. "CA, TX") | yes | `compliance.regions` → `us` / `eu-uk` / `canada` / `other` (+ `us-ca`…); `tracking.consent` = `consent-mode-v2` if `eu-uk`, else `us-only` |
| 4 | Consent | Does the site use, or need, a cookie consent banner (CMP)? | See "CMP options" below | no | `tracking.cmp.provider`, `.googleCertified`, `.detectedFromWp` |

Pre-select Q3 from config: `tracking.consent = consent-mode-v2` → "EU, UK or Switzerland".

**CMP options** (Q4; max 4, no "(Recommended)" on a product):
- Scan found a SaaS CMP (Termly, CookieYes, Cookiebot, Usercentrics, OneTrust/CookiePro, Osano,
  iubenda, Enzuzo): **Keep <name> (detected)** – it works outside WordPress; we carry over its site
  key · then two of **Termly** · **CookieYes** · **Cookiebot** · and **None – no banner**.
- Scan found a WordPress-only banner plugin (Complianz, or another cookie plugin): say in the question
  "<plugin> only works inside WordPress, so it has to be replaced." Options: **Termly** · **CookieYes** ·
  **Cookiebot** · **None – no banner**.
- Nothing found: user default `tracking.cmp.provider` first `(your default)` if set; otherwise
  **None – no banner** first when Q3's pre-selection is US-only, else **Termly** · **CookieYes** ·
  **Cookiebot** · **None – no banner**.
- Always add to the description: "Type Usercentrics, OneTrust, Osano, iubenda or Enzuzo into Other."
- One sentence per product, all as of 2026-12 (`docs/guides/tracking-and-search.md` has sources):
  Termly – free up to 10k banner views/mo and writes privacy and cookie policies; CookieYes – free up
  to 5k pageviews/mo, has a "Respect GPC" setting; Cookiebot – free for 1 domain under 50 subpages.
- Writes: `tracking.cmp.provider` = slug (`termly`, `cookieyes`, `cookiebot`, `usercentrics`,
  `onetrust`, `osano`, `iubenda`, `enzuzo`; another typed product → `other` and name it in CLAUDE.md;
  None → `none`). `googleCertified` = `true` for the eight named slugs (all on Google's certified CMP
  list, checked 2026-12), `false` for `other`/`none`. `detectedFromWp` = the scan hit (plugin slug or
  script host), or `""`. The CMP's site key (`tracking.cmp.id`) comes from the scan or phase 5.

### Batch M4b (D. Tracking details; only the questions whose condition holds)

| # | header | when | question | options | multi | key |
|---|---|---|---|---|---|---|
| 1 | Tool | M4 Q1 = privacy-first or other/none | Which tool? | as I4 follow-up a | no | `tracking.analytics` |
| 2 | Ad tags | M4 Q1 ≠ Google stack | Will this site need ad or marketing tags (Google Ads, Meta, LinkedIn…)? | as I4 follow-up b. Pre-select Yes if the scan found ad pixels | no | `tracking.tagManager` |
| 3 | Existing | GA4 or GTM in play, or M4 Q2 includes Google | Which of these does the site already have? Pick all that apply; pick none if unsure (phase 1 checks). | **GA4 property** – keep it; keeps history · **Tag Manager container** – our tags are merged into it · **Search Console, Domain property** · **Search Console, URL-prefix only** – we'll add a Domain property. Pre-select scan hits `(detected)` | yes | CLAUDE.md → Tracking (keep or create); `tracking.gscProperty` = `sc-domain:<domain>` if Domain property, else `""` (phase 11 verifies by DNS TXT) |
| 4 | Ad tags | `tagManager = gtm` already known (Google stack) | Which ad platforms should Tag Manager include? | **Google Ads** – conversions + remarketing · **Meta Pixel** · **LinkedIn Insight** · **Microsoft Ads (UET)**. Append "(your default)" / "(detected)" | yes | `tracking.tags.google-ads`, `.meta`, `.linkedin`, `.microsoft-ads` |

Other tags (below): with the Google stack, ask it in M4b as well (M4b then has Existing, Ad tags and
Other tags). Otherwise, if M4b Q2 = Yes, ask "Ad tags" and "Other tags" in one more call (M4c).

| header | question | options | multi | key |
|---|---|---|---|---|
| Other tags | Any analytics or call-tracking tags through Tag Manager? | **Microsoft Clarity** – free heatmaps · **Hotjar** · **TikTok Pixel** · **CallRail** – call tracking. Type others in "Other": Pinterest, Reddit, X, Snap, HubSpot, or anything else | yes | `tracking.tags.clarity`, `.hotjar`, `.tiktok`, `.callrail`, `.pinterest`, `.reddit`, `.x`, `.snap`, `.hubspot` |

Tag rules:
- Each chosen tag is written as `tracking.tags.<key> = {"id": ""}` ("chosen, ID not known yet");
  IDs are collected in phase 5. `gtm-container.py` skips a tag with an empty `id`, prints a warning
  and lists it as open in `docs/analytics/README.md`, so GA4/GTM still generate. Keys:
  `$PY "$SKILL/references/gtm-container.py" --list-tags`.
- "Other" tags outside that list (e.g. Nextdoor, Quora) are also written under their own lowercase key
  (`tracking.tags.nextdoor = {"id": ""}`). The generator skips them with a warning and lists them in
  the README under "Set up by hand"; the user adds them in GTM (gallery template or Custom HTML).
  Record each in CLAUDE.md → Tracking as "set up by hand".
- `analytics` includes `hubspot` and `tagManager = gtm`: HubSpot loads as the GTM tag, so add
  `tracking.tags.hubspot`. Never load a tool both directly and through GTM.
- `tagManager = none`: no ad tags (ad pixels other than the Google Ads tag need GTM); `tracking.tags`
  later holds only the directly loaded tool's public ID (phase 5). If the scan found ad pixels, show
  them and say they will not be carried over unless the user switches to Tag Manager.
- Selecting nothing, or typing "none", means no extra tags.

### Batch M5 (E. Forms, compliance)

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Forms | Where should this site's form submissions go? Pick all that apply. (description: what phase-0 detection found, e.g. "WordPress runs the HubSpot plugin") | **Email via Resend (Recommended)** – every message in an inbox; the safety net · **HubSpot** – contact created or updated in HubSpot · **monday.com** – item on a board · **Webhook** – JSON to Zapier, Make, n8n or your own system. Pre-select config `forms.destinations`; append `(your default)` / `(detected)` to matching labels | yes | `forms.destinations` (order as in I3) |
| 2 | Spam | Spam protection for forms? | **Hidden honeypot field (Recommended)** – invisible to people, no setup · **Honeypot + Cloudflare Turnstile** – adds a challenge widget; needs a Cloudflare account | no | CLAUDE.md → Forms |
| 3 | Industry | Is the business in one of these fields? Pick any; pick none if not. | **Health or medical** – patient-privacy rules; ad pixels on appointment or condition pages are a risk · **Legal** – bar advertising rules, contact-form disclaimers · **Finance or lending** – privacy notice and lender disclosures · **Real estate** – fair-housing ad rules, license numbers | yes | `compliance.industry` → `health` / `legal` / `finance` / `real-estate` |
| 4 | Audience | Do any of these apply? Pick any; pick none if not. | **Alcohol, cannabis or vape** – age gate · **Education** – student-privacy rules · **Nonprofit** – donation-page disclosures · **Children under 13** – children's privacy law (COPPA) | yes | `compliance.industry` += `alcohol-cannabis` / `education` / `nonprofit` / `kids` |

Nothing selected in Q3 and Q4 → `compliance.industry = ["none"]`. The answers decide what the
`compliance` scan checks (`references/commands/compliance.md`); they are not legal advice.

Q1: same order rule and CRM-only follow-up as I3 Q3. When `tracking.analytics` includes `hubspot` (or
the WP scan found the HubSpot plugin or `js.hs-scripts.com`), pre-select HubSpot as well as Resend.
Every form still posts to `/api/contact`; `references/forms.md` explains the delivery rule (email first,
then CRMs; a CRM failure never loses a lead that was emailed). Keys (`RESEND_API_KEY`, `HUBSPOT_SK`,
`MONDAY_API_TOKEN`, `FORMS_WEBHOOK_URL`) are stored in phase 7 with `secrets.py put`, never asked here.
HubSpot form GUIDs and monday.com board/group/column IDs are public and collected in phase 7
(`docs/guides/forms-and-crm.md`), not in the interview.
Form recipients come from the WP inventory (phase 1) into `forms.recipients[]`; `forms.source` = `domain`.

### Batch M5b (E. Forms details, brand guide, AI crawlers)

Always asked (Q3, Q4 unless config already fixes them); Q1 and Q2 only when their condition holds.
One call, max 4 questions.

| # | header | when | question | options | multi | key |
|---|---|---|---|---|---|---|
| 1 | HubSpot | `hubspot` in `forms.destinations` | How should HubSpot record contact-form leads? (Newsletter sign-ups are always recorded as form submissions.) | **Form submission, with an unticked opt-in box** – marketing contact; HubSpot links the lead to the visitor's page views and records consent · **Form submission, no opt-in box** – marketing contact with page history; no marketing consent recorded · **CRM contact only** – non-marketing contact; doesn't count toward HubSpot's marketing-contact billing; no page history. No "(Recommended)": it depends on how the client uses HubSpot | no | `forms.hubspot.forms.<type>` → GUID or `{"guid"}` (+ `consent` from phase 7) / `{"mode":"crm"}` |
| 2 | monday.com | `monday` in `forms.destinations` | Whose monday.com account will the website's token come from? | **A dedicated member in the client's account (Recommended)** – keeps working when people leave; access to the leads board only · **The client's admin, for now** – change before launch · **Mine, transfer at handover** – the token must be replaced at handoff | no | CLAUDE.md → Forms; handoff checklist |
| 3 | Brand guide | `brand.guide` not fixed in config | Build a private brand guide page for this site? | **Yes (Recommended)** – logos, colors and fonts from the WordPress site at `/brand/`; unlinked, not indexed, and off in production until you switch it on · **No** – keep only the brand source files in the repo | no | `brand.guide` → `true` / `false` |
| 4 | AI crawlers | `seo.aiCrawlers` is `undecided` | Should AI tools be allowed to read the site? (This sets robots.txt; it is your choice.) | **Allow all** – search engines and AI tools may read and train on it · **Allow search and answers, block training** – AI search and assistants can cite the site; model-training crawlers are blocked · **Block all AI crawlers** – may reduce visibility in AI answers · **Decide later** – `seo aeo` asks again before launch. No "(Recommended)" | no | `seo.aiCrawlers` → `allow-all` / `search-only` / `block-all` / `undecided` |

Q1 applies to every non-newsletter form type found in phase 1; per-form exceptions can be typed in
"Other" (e.g. "quote: CRM only"). With "opt-in box", the site form gets an unticked marketing checkbox
and the HubSpot form's consent options are turned on; the exact wording is copied in phase 7
(`forms.hubspot.forms.<type>.consent`). Regions include `eu-uk` and the answer is "no opt-in box" →
warn under the echo-back table.
Internal routes (`routes.brand`, `routes.components`) are not asked: `auto` = on in development and
preview, off in production; switch them on later with `WP2NEXT_BRAND_ROUTE` / `WP2NEXT_COMPONENTS_ROUTE`.

### Batch M6 (F. Quality, build setup)

| # | header | question | options | multi | key |
|---|---|---|---|---|---|
| 1 | Quality | Quality bar? | **WCAG 2.2 AA, Core Web Vitals "good", impeccable critique + audit at phase 10 (Recommended)** · **Same, without impeccable** · **Custom** (type it) | no | `quality.*` (project override) |
| 2 | Reference | Start from an earlier wp2next build? | **No, scaffold from scratch (Recommended)** · **Yes** – type the repo path | no | CLAUDE.md → header |
| 3 | Repo dir | Where should the new repo go? | **`<paths.reposDir>/<repo>` (Recommended)** · current folder + `/<repo>` | no | `repo` (name), folder |
| 4 | Names | Resource names for this site? (description lists repo, Vercel project, Sanity project, Studio host from `naming.*`) | **Use these (Recommended)** · **Change them** | no | `repo`, `vercelProject`, `studioHost` |

Derived names: `repo` = `naming.repo`, `vercelProject` = `naming.vercelProject`, Sanity project name
= `naming.sanityProject`, `studioHost` = `naming.studioHost`, secrets namespace = `secrets.namespace`,
each with `{code}` replaced. Studio host must be decided now (renaming later means undeploy + new appId).

### Migrate echo-back table (wait for an explicit "yes")

Fill every row. Source = `answer`, `config`, `default`, `detected` or `derived`.

| Thing | Value | Source |
|---|---|---|
| Site | `{displayName}` (`{code}`), `https://{domain}` | answer |
| Local site | `{localSitesDir}/{localSlug}` → `https://{localSlug}.local` (exists? running?) | answer / detected |
| Live host / access | … | answer |
| Goal | `pixel` (desktop ≥ WP breakpoint, found in phase 4) / `faithful` / `facelift` | answer |
| Scope | blog: …; languages: …; editors: …; deadline: … | answer |
| Repo | `{reposDir}/{repo}`, GitHub `{github.owner}/{repo}` (`{github.visibility}`) | derived |
| Package scope | `@{code}/web`, `@{code}/studio`, `@{code}/sanity` | derived |
| Sanity | project `{sanityProject}` in org `{sanity.org}` (`{sanity.plan}`), dataset `production` (public) | derived |
| Studio | `https://{studioHost}.sanity.studio`, titled "{displayName}" | derived |
| Vercel | project `{vercelProject}`, team `{vercel.team}` (`{vercel.plan}`), Root Directory `apps/web` | derived |
| Secrets | `{secrets.backend}` namespace `{secrets.namespace}` via `scripts/secrets.py`; store: 1Password Environment `{environmentId}` or vault `{vault}` / Keeper record `{record}` / project `{project}` (config/env `{config}`/`{env}`) or "open, needed before phase 7"; deploy-time values also in Vercel env | config / answer |
| Ownership | `{ownership}` | config |
| DNS | who controls it | answer |
| Tracking stack | analytics `{tracking.analytics}`, tag manager `{tracking.tagManager}`; GA4 keep/new, GTM keep/new (or "not used") | answer / detected |
| Search engines | Google Search Console: `{gscProperty}` or "verify by DNS TXT in phase 11" / not wanted; Bing: import from GSC / not wanted | answer |
| Extra tags | GTM tags: …; set up by hand: …; IDs collected in phase 5 | answer |
| Visitors / consent | regions `{compliance.regions}` → `us-only` / `consent-mode-v2` | answer |
| Consent banner | `{cmp.provider}` (Google-certified: yes/no); found on WP: `{detectedFromWp}` or none | answer / detected |
| Industry | `{compliance.industry}`; `compliance` baseline scan runs in phase 1, gate in phase 12 | answer |
| Forms | `{forms.destinations}` (email first, then CRMs); HubSpot: form submission (opt-in / no opt-in) or CRM contact; monday.com token owner; spam: honeypot (+ Turnstile); recipients, form GUIDs and board IDs in phases 1 and 7 | answer |
| Brand and internal routes | brand guide `{brand.guide}` at `/brand/`; component library at `/components/`; both `auto` (on in dev and preview, 404 in production) | answer / default |
| AI crawlers | `{seo.aiCrawlers}` | answer |
| Quality | WCAG 2.2 AA, Core Web Vitals good, impeccable yes/no | answer / config |
| Reference build | none / path | answer |
| Project config | `{reposDir}/{repo}/wp2next.json` (committed, no secrets) | derived |

Warnings under the table, when they apply:
- Vercel `hobby` → "Hobby is for personal, non-commercial use only. A business site, including your
  own, needs Pro." Print it for every role.
- More than 20 editors on Sanity `free` → needs Growth.
- Regions include `eu-uk` and CMP is `none` or blank → a CMP must be chosen before launch.
- WP-only banner found (e.g. `complianz-gdpr`) → it can't move: copy the policy pages' text into
  Sanity in phase 7, export consent records if the client needs proof of consent, and expect visitors
  to see the new banner once after launch.
- `keeper` or `bitwarden` with no record/project → `secrets.py` stops until it is set (before phase 7).
- `analytics` without `ga4` while the site runs Google Ads (chosen tag or detected) → "Google Ads then
  needs its own conversion source: the `google-ads` tag in Tag Manager, or HubSpot's plan-gated sync."
- `tagManager = none` while the scan found ad pixels → those pixels are dropped at launch.
- `vercel-analytics` on Vercel Hobby → no custom events, so leads aren't counted (checked 2026-12).
- `forms.destinations` without `resend` or `webhook` → no email safety net: a failed CRM write means
  the visitor has to retry.
- `hubspot` destination with "no opt-in box" while regions include `eu-uk` → marketing to EEA/UK
  contacts needs recorded consent; add the opt-in box or use CRM contact only.
- `resend` destination → the client creates the Resend account directly (not through the Vercel
  Marketplace), so it can be handed over.
- Search Console and Bing both unticked → not recommended: they are free and show indexing problems after the move.
- Industry `health` → no ad pixels on appointment, patient or condition pages unless the client's
  counsel approves; the `compliance` scan flags them.
- Industry `kids` → children's privacy rules need a human review before launch.
- Multilingual → outside the default phases; agree the URL scheme first.
- No DNS access → cutover blocked until someone with access is available.
- Mode `facelift` → phases 9–10 follow `references/commands/facelift.md`.

After "yes", create the repo folder and work from it (any shell:
`$PY -c "import os;os.makedirs(r'<repo dir>',exist_ok=True)"`, then `cd "<repo dir>"`):
```bash
$PY "$SKILL/scripts/config.py" init-project wp2next.json --code <code> --display-name "<name>" \
  --domain <domain> --local-slug <slug> --mode <pixel|faithful|facelift>
$PY "$SKILL/scripts/config.py" set <key> '<json-or-string>' --project   # once per remaining answer
$PY "$SKILL/scripts/config.py" validate --project
```
`init-project` (needs `--code`) pre-fills names, accounts, secrets backend and namespace, forms (`forms.destinations`,
empty `forms.hubspot.forms` and `forms.monday.boards`), `routes` (`auto`), `brand` (guide, slug = code, status
`proposed`), `seo` and `content` defaults, the tracking stack
(`analytics`, `tagManager`, `searchConsole`), consent, the CMP provider, `tracking.tags` (from
`defaultExtraTags`, only with GTM), empty `compliance` and `handoff` blocks, `phases` (all `todo`), `wp2next.version`, and empty
lifecycle keys (`parity.signedOff: null`, `lighthouse.lastRun`, `optimize.lastRun`, `status.dashboardUrl`)
from user config. Then overwrite with the answers, for example:
```bash
C="$SKILL/scripts/config.py"
$PY "$C" set tracking.analytics hubspot --project            # or '["ga4","plausible"]'
$PY "$C" set tracking.tagManager gtm --project
$PY "$C" set tracking.searchConsole '{"google":true,"bing":true}' --project
$PY "$C" set tracking.tags '{"google-ads":{"id":""},"hubspot":{"id":""},"nextdoor":{"id":""}}' --project
$PY "$C" set tracking.consent consent-mode-v2 --project
$PY "$C" set tracking.cmp '{"provider":"cookieyes","id":"","googleCertified":true,"detectedFromWp":"cookie-law-info"}' --project
$PY "$C" set tracking.gscProperty sc-domain:example.com --project   # only if already a verified Domain property
$PY "$C" set compliance.regions '["us","us-ca","eu-uk"]' --project
$PY "$C" set compliance.industry '["health"]' --project
$PY "$C" set secrets.record <record UID> --project            # per backend, M3 follow-up
$PY "$C" set forms.destinations '["resend","hubspot"]' --project   # ordered; default ["resend"]
$PY "$C" set forms.hubspot.forms '{"contact":{"mode":"crm"},"newsletter":{"guid":""}}' --project  # GUIDs in phase 7
$PY "$C" set brand.guide true --project
$PY "$C" set seo.aiCrawlers search-only --project
```
Write only keys from the tables above. Answers marked "CLAUDE.md" have no config key: keep them in
the session and write them into the client CLAUDE.md (Brief, Forms, Tracking, Cutover) in phase 3/12.
Any change after this goes through the same table: show the changed rows and confirm.

---

## Chat fallback

Use when `AskUserQuestion` is not available. Send one batch per message, in this format, and accept
short answers like `1a 2b 3: acme 4a` (multi-select: `2ab`). Bold = recommended or current. Ask a
follow-up line only when its condition holds. Then show the echo-back table as a markdown table and
wait for "yes".

### init

```
Batch 1 of 5: you and GitHub
1. What best describes you?  a) Freelancer  b) Agency  c) In-house  d) Site owner
2. Where should site repos live on GitHub?  a) An organization (Recommended)  b) My personal account
3. GitHub account or org name?  a) <detected>  b) <detected>  or type one
4. Repo visibility?  a) Private (Recommended)  b) Public

Batch 2 of 5: hosting and CMS plans (checked 2026-12, details in docs/guides/accounts-and-plans.md)
1. Vercel plan?  a) Pro (Recommended; needed for business sites)  b) Hobby (non-commercial only)  c) Enterprise
2. Vercel team?  a) <detected>  b) Create one later  or type one
3. Sanity plan?  a) Free (Recommended for most small sites)  b) Growth  c) Enterprise
4. Sanity org ID?  a) Personal account (no org)  or paste the ID

Batch 3 of 5: ownership, secrets, forms, goal
1. Who owns each site's accounts?  a) Client owns, you're invited (Recommended)  b) You own now, transfer later  c) You own and run it
   (site owner: a) I own everything (Recommended)  b) A contractor owns them for now, transfer later)
2. Where should tokens and keys be stored? (use the manager you already have)
   a) 1Password  b) Bitwarden  c) Keeper  d) Doppler  e) Infisical  f) macOS Keychain  g) Vercel env  h) plain .env files
   (1Password only) Which account?  a) <detected>  or type it.  Default vault?  a) Your default vault (Recommended)  or type one
3. Where should form submissions go? (pick any)  a) Email via Resend (Recommended)  b) HubSpot  c) monday.com  d) Webhook (Zapier, Make, n8n)
4. Default goal?  a) Pixel parity (Recommended)  b) Faithful  c) Facelift

Batch 4 of 5: tracking, quality, agent
1. Default tracking setup (confirmed per site)?  a) Google stack: GA4 + Tag Manager + Search Console (Recommended)
   b) HubSpot  c) Privacy-first (Plausible, Fathom or Matomo)  d) Other or none (PostHog, Vercel Web Analytics, none)
2. Visitors?  a) Mostly US / outside Europe  b) Includes EU/UK/Switzerland (consent banner needed)
3. Quality checks?  a) WCAG 2.2 AA + impeccable (Recommended)  b) WCAG 2.2 AA only
4. Main AI tool?  a) Claude desktop app (Recommended)  b) Claude Code in a terminal  c) Codex  d) Cursor  e) other   (mark the detected one)
Follow-ups (only those that apply):
4a. (privacy-first) Which?  a) Plausible  b) Fathom  c) Matomo     (other/none) Which?  a) PostHog  b) Vercel Web Analytics  c) None
4b. (not Google stack) Ad or marketing tags needed?  a) Yes, use Google Tag Manager (Recommended if you run ads)  b) No, load the tool directly
4c. (Tag Manager) Usual ad tags? (pick any)  a) Google Ads  b) Meta Pixel  c) LinkedIn  d) Microsoft Ads  e) none
4d. (EU/UK visitors) Usual consent banner?  a) I'll choose per site  b) Termly  c) CookieYes  d) Cookiebot  or type another

Batch 5 of 5: folders and names
1. Repos folder?  a) ~/Sites (Recommended)  b) <current folder>  or type one
2. Local sites folder?  a) ~/Local Sites (Recommended)  or type one
3. Resource names?  a) Defaults: {code}-site, {code}-web, {code}, {code}.sanity.studio, secrets wp2next/{code} (Recommended)  b) Custom
4. Business/display name? (optional)  type it or "skip"
```

### migrate

```
Batch 1 of 6: the site
1. Short site code (lowercase)?  a) <guess>  b) <guess>  or type one
2. Public site name?  a) <guess>  or type one
3. Production domain?  a) <guess>.com  b) No domain yet  or type one
4. Which Local site?  a) <folder>  b) <folder>  c) Not in Local yet

Batch 2 of 6: hosting and goals
1. Live host and your access?  a) WP Engine/Flywheel  b) Other host, WP admin + hosting login  c) Other host, WP admin only  d) No access
2. Goal?  a) <config default> (Recommended)  b) <other>  c) <other>   (Pixel parity / Faithful / Facelift)
3. Blog?  a) Keep all posts and archives (Recommended)  b) Keep posts, drop archives  c) No blog
4. Languages?  a) One (Recommended)  b) Two or more

Batch 3 of 6: team, timing, accounts
1. Content editors?  a) 1-3  b) 4-20  c) More than 20 or need roles
2. Launch date?  a) No fixed date  b) Within 4 weeks  c) type a date
3. Use saved accounts (GitHub <owner>, Vercel <team> (<plan>), Sanity <org> (<plan>), secrets <backend>)?  a) Yes (Recommended)  b) Change for this site
4. Who can change DNS?  a) I can  b) The client  c) Their IT/web host  d) Not sure
Follow-up for the secret store (only the line for your backend; IDs, never passwords):
3a. 1Password: a) Environment (Recommended if your plan has it): paste its ID  b) Vault item in vault: <default> or type one
    Keeper: record UID for this site?  a) I'll create a new record (Recommended), then paste the UID  b) paste an existing UID
    Bitwarden: Secrets Manager project ID?  a) I'll create a new project (Recommended), then paste the ID  b) paste an existing ID
    Doppler: a) project <code>, config dev (Recommended)  b) use this folder's doppler setup  or type project/config
    Infisical: a) paste project ID, environment dev (Recommended)  b) use this folder's .infisical.yaml

Batch 4 of 6: tracking (found on the current site: <scan hits or "nothing">)
1. How should this site measure visitors?  a) Google stack: GA4 + Tag Manager + Search Console (Recommended)
   b) HubSpot  c) Privacy-first (Plausible, Fathom or Matomo)  d) Other or none (PostHog, Vercel Web Analytics, none)
2. Verify with search engines? (pick any)  a) Google Search Console (Recommended)  b) Bing Webmaster Tools (Recommended)
3. Where are visitors? (pick all)  a) United States  b) EU, UK or Switzerland (consent banner needed)  c) Canada  d) Elsewhere  or type US states (e.g. CA, TX)
4. Consent banner (CMP)?  a) Keep <detected> (detected)  b) Termly  c) CookieYes  d) Cookiebot  e) None, no banner
   or type: Usercentrics, OneTrust, Osano, iubenda, Enzuzo.  (A WordPress-only banner such as Complianz must be replaced.)

Batch 4b of 6: tracking details (only the lines that apply)
1. (privacy-first) Which?  a) Plausible  b) Fathom  c) Matomo     (other/none) Which?  a) PostHog  b) Vercel Web Analytics  c) None
2. (not Google stack) Ad or marketing tags needed?  a) Yes, use Google Tag Manager (Recommended if you run ads)  b) No, load the tool directly
3. Already has? (pick any, or none if unsure)  a) GA4 property  b) Tag Manager container  c) Search Console Domain property  d) Search Console URL-prefix only

Batch 4c of 6: Tag Manager tags (only with Tag Manager; IDs are asked later, in phase 5)
1. Ad platforms? (pick any)  a) Google Ads  b) Meta Pixel  c) LinkedIn Insight  d) Microsoft Ads (UET)  e) none
2. Other tags? (pick any)  a) Microsoft Clarity  b) Hotjar  c) TikTok Pixel  d) CallRail  e) none  or type: Pinterest, Reddit, X, Snap, HubSpot, anything else
   (Tags outside this list are set up by hand in Tag Manager.)

Batch 5 of 6: forms and compliance (not legal advice; this decides what the compliance scan checks)
1. Where should form submissions go? (pick any)  a) Email via Resend (Recommended)  b) HubSpot  c) monday.com  d) Webhook   (your default: <forms.destinations>)
2. Spam protection?  a) Hidden honeypot (Recommended)  b) Honeypot + Cloudflare Turnstile
3. Business field? (pick any, or none)  a) Health or medical  b) Legal  c) Finance or lending  d) Real estate  e) none
4. Also applies? (pick any, or none)  a) Alcohol, cannabis or vape  b) Education  c) Nonprofit  d) Children under 13  e) none

Batch 5b of 6: form details, brand guide, AI crawlers (only the lines that apply)
1. (HubSpot) Record contact-form leads as?  a) Form submission + unticked opt-in box  b) Form submission, no opt-in  c) CRM contact only (non-marketing)
2. (monday.com) Whose account does the website's token come from?  a) Dedicated member in the client's account (Recommended)  b) Client's admin for now  c) Mine, transfer at handover
3. Private brand guide at /brand/ (logos, colors, fonts; not indexed; off in production until switched on)?  a) Yes (Recommended)  b) No
4. AI crawlers (robots.txt; your choice)?  a) Allow all  b) Allow search and answers, block training  c) Block all  d) Decide later

Batch 6 of 6: quality and setup
1. Quality bar?  a) WCAG 2.2 AA, Core Web Vitals good, impeccable reviews (Recommended)  b) Same without impeccable  c) Custom
2. Start from an earlier wp2next build?  a) No, from scratch (Recommended)  b) Yes: type the path
3. Repo folder?  a) <reposDir>/<repo> (Recommended)  b) <cwd>/<repo>
4. Names: repo <repo>, Vercel <vercelProject>, Sanity <sanityProject>, Studio <studioHost>.sanity.studio?  a) Use these (Recommended)  b) Change
```

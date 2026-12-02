# wp2next migrate [site]

The full port: a WordPress site served by Local (`https://{LOCAL_SLUG}.local`) → a pnpm monorepo:
`apps/web` (Next.js 16 with Turbopack, React 19.3, Tailwind v4 as a token engine only, CSS Modules),
`apps/studio` (Sanity Studio, Sanity-hosted), `packages/sanity` (schema, queries, projection
types, seed) and `packages/brand` (the brand's single source, its exports and the generated root
`DESIGN.md`). Proven on template-hardcoded PHP themes and on Gutenberg sites with content in the DB.

`$SKILL` = this skill's folder. Process rules: `references/process-rules.md` (the one canonical
block; `SKILL.md` §6 points to it).
Gotchas: `references/gotchas.md`. Read the reference a phase points to before doing that phase.

**Next 16 in one paragraph** (details: `references/gotchas.md` → Next.js 16): `next lint` is gone and
`next build` no longer lints, so every checkpoint runs `pnpm lint` (ESLint CLI + `check-styles.mjs`)
as its own step. Turbopack is the default for `dev` and `build` (no `--turbopack` flags). Parity is
always measured on a production build (`next build && next start`), never on `next dev`. Cache
Components stays **off**, so `export const revalidate` and the webhook + `revalidatePath` pattern work
as before. `params`/`searchParams` are always awaited.

**Companion skills** (`references/companions.md`): wp2next loads installed companions at the phases
named below. Before parity is signed off (`parity.signedOff` in `wp2next.json`) only the companions
`companions.md` marks pre-parity safe are loaded, and wp2next's own rules win where they disagree (no
`next/image`, no `next/font`, no Tailwind utilities or `prose`, no shadcn bootstrap). Review and
optimization companions run later through `optimize`. A missing companion is never a blocker: say
which one would help and how to install it, once, then carry on.

---

## Step 0: interview, then `wp2next.json`

**Do not read the WP database, scaffold, query or create anything until this step is confirmed.**

1. Run the `migrate` interview in `references/interview.md` (batches M1–M6 with their follow-ups, or
   the chat fallback). Before M4 it fetches the home page once with the tracker scan from phase 1
   below, to pre-fill the tracking and consent questions.
2. Show its echo-back table and wait for an explicit "yes".
3. Create the repo folder and the project config, exactly as `references/interview.md` → "After yes":
   `$PY "$SKILL/scripts/config.py" init-project wp2next.json --code … --mode …`, then
   `config.py set <key> <value> --project` for the remaining answers, then `config.py validate --project`.
4. Record which wp2next version built the project, so `upgrade` knows where to start later:
   `config.py get wp2next.version --project`. `init-project` writes it from this skill's
   `metadata.version` (SKILL.md frontmatter, same as `CHANGELOG.md`); if it is empty, set it:
   `config.py set wp2next.version <version> --project`. Only `upgrade` changes it after this.

`wp2next.json` is committed with the scaffold (phase 3). It never holds secrets.

### Placeholders

Every command below uses these. Resolve each from the repo root with
`$PY "$SKILL/scripts/config.py" get <key> --expand` (project > user > default).
**Nothing downstream is hardcoded to a previous site.**

| Placeholder | Key | Notes |
|---|---|---|
| `{code}` / `{CODE}` | `code` | lowercase / uppercase |
| `{DISPLAY_NAME}` | `displayName` | Studio title, public names |
| `{DOMAIN}` | `domain` | bare host, no `https://` |
| `{LOCAL_SLUG}` | `localSlug` | `{LOCAL_SITES}/{LOCAL_SLUG}` |
| `{LOCAL_SITES}` | `paths.localSitesDir` | default `~/Local Sites` |
| `{REPO_NAME}` | `repo` | from `naming.repo` |
| `{REPO_DIR}` | folder holding `wp2next.json` | chosen in M6 |
| `{GITHUB_OWNER}` | `github.owner` | visibility `github.visibility` |
| `{VERCEL_TEAM}` | `vercel.team` | plan `vercel.plan` |
| `{VERCEL_PROJECT}` | `vercelProject` | from `naming.vercelProject` |
| `{SANITY_ORG}` | `sanity.org` | blank = personal account, omit `--organization` |
| `{SANITY_PROJECT}` | `naming.sanityProject` | Sanity project *name* |
| `{SANITY_PROJECT_ID}` | `sanity.projectId` | set in phase 7 |
| `{DATASET}` | `sanity.dataset` | `production` |
| `{STUDIO_HOST}` | `studioHost` | `https://{STUDIO_HOST}.sanity.studio` |
| `{MODE}` | `mode` | `pixel` / `faithful` / `facelift` |
| `{BP}` | `breakpoint` | WP's desktop breakpoint, set in phase 4. `992` below means `{BP}` |
| `{BRAND}` | `brand.slug` | default `{code}`; one `brands/<slug>.json` per brand |
| `{REFERENCE_REPO}` | interview M6 (CLAUDE.md) | earlier wp2next build, or none |

### Phase tracking

`wp2next.json` → `phases` holds `"1"`…`"12"` = `todo` / `in-progress` / `done`. `status` reads it.
- Starting a phase: `$PY "$SKILL/scripts/config.py" set phases.N in-progress --project`
- Its checkpoint passes: `set phases.N done --project`, then commit `wp2next.json` with the phase's work
  (from phase 3 on; before that the repo has no git).
- Never mark `done` on a failed or skipped checkpoint. Write down why in CLAUDE.md instead.
- Intentional departures: also append to `departures` (`{"what","why","approvedBy","date"}`), e.g.
  `config.py set departures '[…]' --project` with the full list.

### Confirmations and secrets

- Phases 7 and 11 (and the DNS steps in 11–12) create external, sometimes billable, resources.
  Confirm with the user before each one.
- Secrets go through `$S` only: `put KEY` (value on stdin or hidden prompt,
  never as an argument), `has KEY`, `list` (names), `run -- <cmd>`, `env-file <path>`, `push-vercel`.
  Backend and namespace come from `secrets.backend` / `secrets.namespace`. Per-backend setup:
  `references/secrets.md`. Never print a value, `cat` a `.env*` file, or paste a secret into chat,
  commits or `.env.example`.
- Deploy-time values also go to Vercel env (phase 11, `secrets.py push-vercel`).

---

## Phases

Each phase ends with a **checkpoint**. Don't start the next phase until it passes.

| Mode | Phases 1–8 | Phase 9 | Phase 10 | 11–12 |
|---|---|---|---|---|
| `pixel` | all | pixel parity loop (prod build) + sign-off, offer `optimize` | mobile redesign + critique/audit | all |
| `faithful` | all | parity as visual review + sign-off, offer `optimize` | mobile redesign + critique/audit | all |
| `facelift` | all (5: WP tokens are the "before") | `references/commands/facelift.md` build, offer `optimize` (no gate) | facelift finish + critique/audit | all |

### 1. Inventory: where does the content live?

The site must be running in Local. Everything in this phase is **read-only**. Work in `{REPO_DIR}`
(it exists since step 0). Phases 1–2 only add `scripts/`, `content/` and `assets/`; the rest of the
scaffold lands in phase 3.

Local's database is reached through `export-wp.py` (read-only), which finds the connection from
Local's own files on every OS: the site's socket on macOS/Linux when it exists, otherwise TCP to
`127.0.0.1` on the port Local assigned (always TCP on Windows), with Local's bundled `mysql` client.
`q "<SQL>"` below means (any shell; `<site>` = `{LOCAL_SITES}/{LOCAL_SLUG}` with `~` expanded, quoted):

```bash
$PY "$SKILL/references/export-wp.py" --site "<site>" --sql "<SQL>"     # SELECT/SHOW/DESCRIBE only; prints a table
$PY "$SKILL/references/export-wp.py" --site "<site>" --print-connection   # if it can't connect: how it tried (no password)
```

If it can't connect: the site must be running in Local. On Windows the port can change after Local
restarts; add `--port <port>` with the Port on Local → the site → **Database**. Wrong client found:
`--mysql <path>`. The user can also open Local's **Open Site Shell** (on Windows a cmd.exe window
with `mysql` and `wp` on PATH; use double quotes there, cmd keeps single quotes literally).

The inventory queries:
```bash
q "SELECT option_name, LEFT(option_value,200) FROM wp_options WHERE option_name IN
   ('template','stylesheet','active_plugins','permalink_structure','show_on_front','page_on_front','home')"
q "SELECT post_type, post_status, COUNT(*) FROM wp_posts GROUP BY 1,2 ORDER BY 3 DESC"
q "SELECT ID, post_name, LENGTH(post_content) len, post_content LIKE '%<!-- wp:%' gutenberg,
   (SELECT meta_value FROM wp_postmeta WHERE post_id=ID AND meta_key='_wp_page_template') tpl
   FROM wp_posts WHERE post_type='page' AND post_status='publish'"
```

No local copy (site not in Local): see `docs/guides/wordpress-into-local.md`; for a REST-only export read
`references/playbooks/block-themes-rest.md`.

#### Match a playbook

Open `references/playbooks/index.md` and match its detection signals against what the queries above
returned: `active_plugins` slugs, `template`/`stylesheet` theme names, meta keys (for example
`_elementor_data`, `_et_pb_use_builder`, `_fl_builder_data`) and the markup/class patterns in a
rendered page (bash: `curl -sk https://{LOCAL_SLUG}.local/ | grep -oE 'class="[^"]*(elementor|et_pb|vc_|fl-|brxe|oxy|fusion)[^"]*"' | head`;
PowerShell: `curl.exe -sk https://{LOCAL_SLUG}.local/ | Select-String -AllMatches 'class="[^"]*(elementor|et_pb|vc_|fl-|brxe|oxy|fusion)[^"]*"' | % { $_.Matches.Value } | Select-Object -First 10`).
A site can match more than one (a block theme with a page builder on some pages).
- **A match:** read that playbook now and follow its "Where content lives", "Export & conversion
  recipe" and "Parity traps" in phases 1, 7 and 9. A playbook marked "needs contribution" or
  UNVERIFIED has detection signals only: treat everything else as unknown and take notes as below.
- **No match, or a stub:** create `.wp2next/notes/<builder>.md` (`<builder>` = plugin or theme
  slug; it lives in the project repo) with the headings from
  `references/playbooks/_template.md`. Add to it through the port: where content lived, the export
  recipe that worked, parity traps, gotchas, versions and commands. Never write client names,
  domains, IDs or emails into it. At the end, `wp2next contribute` can turn it into a playbook.
- Record the playbook (or notes file) used in the findings list and CLAUDE.md → Content.

Companions for this phase (if installed): `sanity-migration` (its WordPress reference covers REST,
WXR and WP-CLI extraction). wp2next's Local, socket/TCP and self-signed-certificate handling takes
precedence over it.

Decide, per page, where its content comes from:
- **DB / Gutenberg**: `post_content` has `<!-- wp:` blocks. You'll need a converter (phase 7).
- **Theme templates**: `post_content` is empty and the copy is hardcoded in `page-*.php`.
  Transcribe it into fixtures or the seed.
- **Page builder**: Elementor (`_elementor_data`), WPBakery shortcodes and so on. Check that the plugin
  is actually **active** before trusting its data. Stale Elementor meta on an inactive plugin is common.
- **Chrome**: header and footer usually come from `theme_mods_{stylesheet}`, nav menus, widgets and the
  Customizer's `custom_css` post (often the real design layer).

Also list, for later phases:
- **Brand sources** (phase 5): the Customizer logo (`custom_logo` inside `theme_mods_{stylesheet}`), the
  site icon (`site_icon` option), logo files in the theme folder and in uploads (`*logo*`), and any
  brand PDF or style guide in uploads. Read-only:
  `q "SELECT option_value FROM wp_options WHERE option_name IN ('site_icon','theme_mods_<stylesheet>')"`
  (the theme mods are PHP-serialized; read `custom_logo` from them), then
  `q "SELECT ID, guid, post_mime_type FROM wp_posts WHERE ID IN (<custom_logo>, <site_icon>)"`.
- **Form integrations** (phase 8): where WP sends leads today. CRM plugins in `active_plugins`
  (HubSpot's `leadin`, form add-ons for HubSpot, Zapier or monday), webhook URLs in the form plugin's
  settings, and the notification emails. They tell you which `forms.destinations` to confirm.
  Recipients and subjects per form come from `export.json` → `forms` (configuration only, never
  entries): `gravityForms` (notifications), `cf7` (`_mail`), `elementor` (Elementor Pro form widgets,
  including popups: `form_name`, `email_to`, `email_subject`, fields; `email_to: null` = the site admin
  email) and `wpforms` (`notifications[].email` / `subject`, fields; `{admin_email}` = the site admin
  email). The Elementor and WPForms parts are UNVERIFIED until a contributor runs them on a live site;
  if one is empty but the site has such forms, read the form's settings in WP admin and say so.

#### Detect the consent platform and trackers

Read `active_plugins` (first query above) and scan the rendered HTML of the home page and one inner
page. The **tracker scan** (also used before interview batch M4, against the live domain):

```bash
scan() { curl -skL "$1" | grep -oiE 'GTM-[A-Z0-9]{4,12}|G-[A-Z0-9]{6,14}|UA-[0-9]{4,10}-[0-9]{1,4}|AW-[0-9]{6,14}|data-(cbid|domain-script|settings-id)="[^"]+"|(app\.termly\.io|cdn-cookieyes\.com|consent\.cookiebot\.com|[a-z]+\.usercentrics\.eu|cdn\.cookielaw\.org|cookie-cdn\.cookiepro\.com|cmp\.osano\.com|[a-z]+\.iubenda\.com|app\.enzuzo\.com|fundingchoicesmessages\.google\.com)[^"'"'"' ]*|plugins/[a-z0-9-]*(complianz|cookie|gdpr|consent)[a-z0-9-]*|connect\.facebook\.net|snap\.licdn\.com|bat\.bing\.com|clarity\.ms|static\.hotjar\.com|analytics\.tiktok\.com|s\.pinimg\.com|redditstatic\.com|static\.ads-twitter\.com|sc-static\.net|cdn\.callrail\.com|js\.hs-scripts\.com|plausible\.io|cdn\.usefathom\.com|[a-z0-9./-]*(matomo|piwik)\.js|posthog|va\.vercel-scripts\.com' | sort -u; }
scan "https://{LOCAL_SLUG}.local/"; scan "https://{DOMAIN}/"   # the live site may differ from the Local copy
```
PowerShell: put the same pattern in a single-quoted string (double each `'` inside it, so the
bash `[^"'"'"' ]` part becomes `[^"'' ]`), then
`function scan($u) { curl.exe -skL $u | Select-String -AllMatches $Pattern | % { $_.Matches.Value } | Sort-Object -Unique }`.

Match the hits against this table. The plugin slugs and script hosts come from background research
and are **not confirmed** (checked 2026-12): treat a hit as a lead and confirm it in WP admin or the
page source. A banner that shows only to EU visitors may not appear in one fetch; the `compliance`
scan below loads the site with an EU and a US locale.

| CMP | WP plugin slug | Script host / attribute | Site key to carry over (`tracking.cmp.id`) |
|---|---|---|---|
| Termly | `uk-cookie-consent` | `app.termly.io` | website UUID (in the resource-blocker URL) |
| CookieYes | `cookie-law-info` | `cdn-cookieyes.com/client_data/<key>/` | website key |
| Cookiebot | `cookiebot` | `consent.cookiebot.com/uc.js`, `data-cbid` | CBID |
| Usercentrics | `usercentrics-…` | `web.cmp.usercentrics.eu`, `app.usercentrics.eu`, `data-settings-id` | settings ID |
| OneTrust / CookiePro | none (or custom) | `cdn.cookielaw.org`, `cookie-cdn.cookiepro.com`, `data-domain-script` | domain script ID |
| Osano | `osano` | `cmp.osano.com/<account>/<config>/osano.js` | account and config IDs |
| iubenda | `iubenda-cookie-law-solution` | `cdn.iubenda.com`, `embeds.iubenda.com` | siteId / cookiePolicyId |
| Enzuzo | not known | `app.enzuzo.com` | domain ID |
| Complianz | `complianz-gdpr`, `complianz-gdpr-premium` | `/wp-content/plugins/complianz-gdpr/` | nothing: WordPress-only, replace it |
| Other WP cookie plugins | e.g. `gdpr-cookie-compliance`, `cookie-notice`, `real-cookie-banner`, `borlabs-cookie` | `/wp-content/plugins/<slug>/` | likely nothing: probably WordPress-only, replace it |
| Google's own CMP | — | `fundingchoicesmessages.google.com` | comes with AdSense; not a general banner |

Then, after confirming with the user:
- `config.py set tracking.cmp.detectedFromWp <plugin slug or script host> --project` (`""` if none).
- A SaaS CMP the user keeps (interview M4 Q4): `set tracking.cmp.id '<site key>' --project`. Site
  keys are public (they ship in the page).
- A WordPress-only banner (Complianz and similar): its banner, cookie scan, consent log and generated
  policy pages disappear with WordPress. List the policy pages (privacy, cookie, terms) as content to
  move into Sanity in phase 7 with the same URLs, ask whether the client needs its consent records
  exported, and tell the client visitors will see the new banner once after launch (the cookie name
  changes).
- Trackers: list every ID and vendor found (GA/UA, GA4 `G-`, GTM `GTM-`, Ads `AW-` and conversion
  label, pixels, HubSpot, privacy-first tools) and how WP loaded them (theme code, GTM, Site Kit, a
  plugin). They pre-fill phase 5.

#### Compliance baseline (gap inventory)

Run the `compliance` sub-command (`references/commands/compliance.md`) against the WordPress site:
`wp2next compliance https://{LOCAL_SLUG}.local/` (and the live domain if the user agrees). It is
read-only and writes `.compliance/reports/<YYYY-MM-DD>.md` and `.json` and sets
`compliance.lastScan`. Start it as a side process (Claude Code background subagent; a second session
in Codex or Cursor) and keep going with the inventory. It uses `compliance.regions` and
`compliance.industry` from the interview. Its findings (missing policies, banner vs trackers that
actually fire, Do Not Sell/Share link and GPC where they apply, accessibility, form consent text,
industry items) are the **gap inventory**: carry each gap into the plan as "fix in the new site",
"carry over as is" or "client decision". The report is not legal advice.

**Never export or read PII tables**: `wp_users`, `wp_usermeta`, `wp_comments`, `wp_gf_entry*`, other
form-entry tables (WPForms, Flamingo, Elementor submissions), or `wp_wc_*` orders.

Then run the export (copy `references/export-wp.py` to `scripts/export-wp.py`):
```bash
$PY scripts/export-wp.py --site "{LOCAL_SITES}/{LOCAL_SLUG}"    # → content/wordpress-site/export.json
# Windows, or whenever it can't find the socket or port itself: add --host 127.0.0.1 --port <Database tab port>
$PY -c "import json,re,collections as c;d=json.load(open('content/wordpress-site/export.json',encoding='utf-8'));print(c.Counter(m for p in d['posts'] for m in re.findall(r'<!-- wp:([a-z0-9/-]+)',p['content'])).most_common())"
```
Both lines work in bash and PowerShell. `export-wp.py` reads over the socket when it exists and over
TCP otherwise, finds `mysql` / `mysql.exe` itself, and writes UTF-8.

**Checkpoint:** write a findings list for the plan and the client CLAUDE.md. It covers pages
(id, slug, content source, blocks), posts, taxonomies, menus, forms (fields, recipients, subjects,
consent text), tracking (see "Detect the consent platform and trackers"), the consent platform,
policy pages, fonts, colors, breakpoints, containers, uploads size, Yoast titles and descriptions,
old-slug redirects, exclusions, and the playbook matched (or the `.wp2next/notes/` file opened). The compliance baseline report exists (or the user chose to skip
it, noted in CLAUDE.md) and its gaps are in the plan. Then:
- `config.py set forms.recipients '[…]' --project` (one entry per form: subject + recipient emails).
- Compare the form integrations found with the interview's `forms.destinations` (Resend is the
  default). A CRM WP already feeds (HubSpot, monday) that the interview didn't pick: ask once whether
  to add it as a destination; never drop a lead path silently.
- `tracking.cmp.detectedFromWp` is set (`""` = nothing found).
- Compare the tracking found with the interview's choices (M4–M4c). Show the user any tracker WP
  loaded that wasn't chosen (or that `tagManager = none` would drop), and any existing IDs (they
  become phase 5 defaults). Confirm before changing `tracking.*`. Old tags not carried over: note
  "not carried over (decision YYYY-MM-DD)".

### 2. Snapshot the source (tracked in git, except media)

Every line works in bash and PowerShell (`$PY` and `$SKILL` written out; `<site>` = `{LOCAL_SITES}/{LOCAL_SLUG}`
with `~` expanded, quoted because of the space in `Local Sites`; `<theme>` = the stylesheet the first
line prints):

```bash
$PY -c "import json;print(json.load(open('content/wordpress-site/export.json',encoding='utf-8'))['theme']['stylesheet'])"
$PY "$SKILL/scripts/fsutil.py" copy-tree "<site>/app/public/wp-content/themes/<theme>" content/wordpress-site/theme --include "*.css" --include "*.php" --include "*.js" --prune-empty
# repeat for the parent theme (export.json theme.template) when it differs
$PY -c "import json;[open('content/wordpress-site/custom.css','w',encoding='utf-8').write(c['css']) for c in json.load(open('content/wordpress-site/export.json',encoding='utf-8'))['customCss']]"
curl -sk https://{LOCAL_SLUG}.local/wp-sitemap.xml   # or /sitemap_index.xml (Yoast); gather every URL. PowerShell: curl.exe
# for each path: curl -sk "https://{LOCAL_SLUG}.local<path>" -o "content/rendered/<slug>.html"   (create content/rendered first)
#   slug rule = slugOf() in references/pages.ts ("/" → home, "/a/b/" → a__b)
$PY "$SKILL/scripts/fsutil.py" copy-tree "<site>/app/public/wp-content/uploads" assets/site-media   # gitignored; README tracked
```

For many URLs, fetch them from a small script (Node's `fetch` or Python's `urllib`) rather than a shell
loop, so the same steps work in every shell. Local's certificate is self-signed: `curl -k`, or an
unverified context in the script.

Keep the full URL list in `content/urls.txt` (one path per line). Phases 8 and 12 crawl it.
**Slug collision check:** `$PY -c "import re;[print(l.strip()) for l in open('content/urls.txt',encoding='utf-8') if re.match(r'^/(brand|components)(/|$)',l)]"`. A hit means the WP
site has its own page there, which the internal route would silently hide: rename the internal route
folder as `references/brand/brand-guide-routes.md` → "Slug collisions" says, and note it in CLAUDE.md.
The rendered HTML is the source of truth for markup, class names and block order after plugins run.

**Checkpoint:** `content/wordpress-site/{export.json,custom.css,theme/}`, `content/rendered/*.html`
(one file per URL), `content/urls.txt` and `assets/site-media/` are present, and `assets/README.md`
says where they came from.

### 3. Scaffold (from a reference build, or from scratch)

Everything lands in `{REPO_DIR}`. Don't copy or commit `node_modules`, `.next`, `.vercel`, `.env*`,
`content/` or `assets/`. The scaffold must contain:
- Root: `package.json` (`"packageManager": "pnpm@11.10.0"` (exact pin), `"engines": {"node": ">=24 <25"}`,
  workspace scripts; template below), `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `catalog`,
  `allowBuilds`; template below), `.nvmrc` (`24`; no `.node-version` or Volta pin), `pnpm-lock.yaml`
  (the only lockfile), `.gitignore`, `.gitattributes`, `.vercelignore` and `.claude/launch.json` (the last three in
  `references/scaffold.md`; `.gitattributes` keeps LF line endings on Windows checkouts), `.prettierrc` if wanted, and `wp2next.json` (from step 0).
- `.gitignore` before the first commit: `.env`, `.env.*`, `!.env.example`, `node_modules`, `.next`
  (covers `.next/dev`, where `next dev` now writes), `.vercel`, `assets/site-media/`, `apps/web/parity/`,
  `next-env.d.ts`, `*.tsbuildinfo` (TypeScript's incremental cache), `dist/` (the Studio build
  output), `.sanity/` (the Studio's runtime folder), `.DS_Store`, `*.pem`; brand originals and fonts: `assets/_originals/`, `assets/_archive/`, `*.otf`,
  `*.ttf`, `*.woff`, `*.woff2` (a font file is added only on purpose, `git add -f`, once its license
  allows it); generated wp2next files: `.wp2next/status.html`, `.wp2next/contrib/`,
  `.wp2next/feedback/`, `.wp2next/upgrade/*/`, `.wp2next/optimize/*-tmp/`. `.wp2next/notes/`,
  `.wp2next/lighthouse/`, `.wp2next/seo/`, `.wp2next/content/` and `.wp2next/optimize/` reports stay
  committed (later phases and `contribute` read them).
- `apps/web`: `package.json` (`engines.node` `>=24 <25`, like the root), `next.config.ts`,
  `eslint.config.mjs`, `postcss.config.mjs` (templates below; Turbopack runs the PostCSS config as
  is), `tsconfig.json` (as create-next-app writes it), `scripts/*` (from
  `references/`: `check-styles.mjs`, `capture.ts`, `parity.ts`, `compare.py`, `inspect.ts`,
  `probe.ts`, `shot.ts`, `pages.ts`). From `references/scaffold.md`: `DESIGN.md` (the site's
  hand-written design system; starts as headings only), `src/styles/{globals,base,tokens}.css`
  (tokens start empty, see phase 5), the root `src/app/layout.tsx` (replaces create-next-app's
  "Create Next App" metadata and imports `globals.css`), `src/components/ui/{Img,VisuallyHidden,Button,Icon}`,
  `src/components/chrome/SkipLink`, `src/lib/{site,revalidate}.ts`, `src/lib/seo/index.ts` (from
  `references/seo.md`), `src/app/{sitemap,robots}.ts` (the sitemap lists `/` until phase 8) and
  `src/app/api/revalidate/route.ts`. `src/app/api/contact/route.ts` comes with the forms (below).
  Not yet: tracking (`src/lib/analytics.ts`, `src/components/chrome/{ConsentHead,Analytics,AnalyticsListener,DirectProviders}`)
  is phase 5, and so is the brand guide (below). No `middleware.ts`: if the site ever
  needs request-time logic it is `src/proxy.ts` exporting `proxy` (Next 16 rename). Redirects stay
  in `next.config.ts`.
  - **Forms:** copy `references/forms/` to `src/lib/forms/` (`index`, `shared`, `resend`, `hubspot`,
    `monday`, `webhook`; its `route.ts` goes to `src/app/api/contact/route.ts`), guide
    `references/forms.md`. A destination the site will never use may be deleted with its `ADAPTERS`
    entry. `config.ts` is generated, never hand-edited:
    `$PY "$SKILL/scripts/config.py" forms-config --project --out apps/web/src/lib/forms/config.ts`.
  - **Internal routes** (two folders, don't confuse them: `src/components/` = shared components,
    `src/app/components/` = the `/components/` route that shows them):
    `src/app/components/` (component library: `layout.tsx` and `page.tsx` from
    `references/brand/brand-guide-routes.md`, `Library.module.css` from `references/scaffold.md`) now.
    The brand guide (`src/app/brand/`: `/brand/` redirects to `/brand/{BRAND}/`; sub-pages `logos`,
    `typography`, `color`, `applications`, `downloads`; with `src/components/brand/` and
    `src/lib/{brand,signature}.ts`) waits for phase 5: `lib/brand.ts` imports
    `brands/{BRAND}.json` and `Guide.module.css` needs its `tokenPrefix`, so on the empty scaffold
    it fails typecheck. Until then `/brand/` is a plain 404. Both routes use `routeEnabled()` (below)
    and stay out of nav, sitemap and search. With `brand.guide` false (`config.py get brand.guide`),
    the brand guide is never added; only the package is.
- `packages/brand` (`@{code}/brand`, private, no runtime code): `brands/`, `logo/`,
  `scripts/design-md.mjs` (copy `references/brand/design-md.mjs`), `brand.schema.json` (copy
  `references/brand/brand.schema.json`), `package.json` (template below) with `build` (marks →
  exports → root `DESIGN.md`) and `lint` (`node scripts/design-md.mjs --check`; with no brand file
  yet it prints a warning and exits 0, so `pnpm lint` passes on the empty scaffold). Filled in phase
  5; full pattern in `references/brand.md`.
- `docs/brand-signoff.md` from `references/brand/brand-signoff.md` (empty table).
- `apps/studio`: `package.json`, `sanity.config.ts`, `sanity.cli.ts` (`studioHost: "{STUDIO_HOST}"`,
  no `appId` until the first deploy), `tsconfig.json` (templates below).
- `packages/sanity`: `package.json`, `tsconfig.json` (templates below), `src/{env,client,image,types}.ts`,
  `src/queries.ts`, `src/schemaTypes/index.ts`, `scripts/seed.ts` skeleton (copy
  `references/seed-upsert.ts`).
- After copying any reference file, replace its placeholders (`{code}`, `{CODE}`, `{DOMAIN}`,
  `{LOCAL_SLUG}`, `{DISPLAY_NAME}`) with the project's values, then grep the copies for a leftover `{`
  placeholder before the checkpoint.

**Toolchain** (every wp2next site; checked 2026-12 with pnpm 11.10.0, Node 24 and create-next-app 16.4.6):
- Node 24 LTS: `.nvmrc` holds `24`; `engines.node` is `>=24 <25` in the root `package.json` and in
  `apps/web/package.json` (the deployed app: Vercel's Root Directory is `apps/web`, and Vercel takes
  the Node major from that package's `engines`), and in no other package. CI reads `.nvmrc` (workflow in `references/infra.md` → "Node, pnpm and CI"). Recommend fnm (`fnm env --use-on-cd`) or nvm so the shell switches on
  `cd`. No odd Node releases.
- pnpm 11, pinned exactly in the root `packageManager`. Install it with `npm install -g pnpm@11.10.0`
  (not Corepack: Node stops bundling Corepack from v25). Commit `pnpm-lock.yaml` only.
- A workspace even with one app; internal packages are linked with `"workspace:*"`. Every package
  declares what it imports in its own `package.json`; no hoisting settings (`shamefully-hoist`,
  `node-linker=hoisted`, broad `publicHoistPattern`).
- Third-party versions shared by several packages live in the workspace `catalog` and are referenced
  as `"catalog:"`.
- Run package scripts with `pnpm --filter @{code}/<pkg> <script>` (not `cd`; `pnpm -C <dir> …` for a
  package that has no name yet), installed binaries with `pnpm --filter @{code}/<pkg> exec <bin>`, and
  one-off tools inside the repo with `pnpm dlx <tool>` (not `npx`). `npx` is only for global tools run
  before a repo exists (e.g. `npx skills add`). The Sanity CLI is the Studio's own copy:
  `pnpm --filter @{code}/studio exec sanity <command>` (same `sanity` version as the Studio);
  `pnpm dlx sanity@latest` only before `apps/studio` exists.
- pnpm 11 runs dependency install scripts only for packages listed in `allowBuilds`. A blocked build
  makes `pnpm install` exit 1 (`ERR_PNPM_IGNORED_BUILDS`) and writes a placeholder entry
  (`<pkg>: set this to true or false`) into `pnpm-workspace.yaml`: replace it with `true` (needed) or
  `false` (not needed) plus a reason. Never `pnpm approve-builds` blindly. With the template below
  the first install exits 0 with no `ERR_PNPM_IGNORED_BUILDS` (checked 2026-12; `@parcel/watcher`
  and playwright never come up), so don't wait for an error that won't come. `pnpm ignored-builds`
  then lists `sharp` and `unrs-resolver` as explicitly ignored (the `false` entries; expected),
  and may also print a "Cannot identify as no node_modules found" line for packages that were
  never installed, which is harmless.
- A global pnpm 9 or 10 inside the repo switches itself to the `packageManager` version, so
  `pnpm -v` printing `11.10.0` doesn't prove pnpm 11 is installed globally (see
  `docs/guides/troubleshooting.md`). That works, but install pnpm 11 anyway for use outside the repo.

Root `package.json`:
```json
{
  "name": "{REPO_NAME}",
  "private": true,
  "packageManager": "pnpm@11.10.0",
  "engines": { "node": ">=24 <25" },
  "scripts": {
    "dev": "pnpm --filter @{code}/web dev",
    "lint": "pnpm -r lint",
    "typecheck": "pnpm -r typecheck",
    "build": "pnpm --filter @{code}/web build",
    "capture": "pnpm --filter @{code}/web capture",
    "parity:serve": "pnpm --filter @{code}/web parity:serve",
    "parity": "pnpm --filter @{code}/web parity",
    "brand": "pnpm --filter @{code}/brand build"
  }
}
```
`.nvmrc`: `24`.

`pnpm-workspace.yaml` (comments with a single space before `#`: `pnpm add` rewrites this file and
collapses aligned comments, so aligned ones churn on the first add):
```yaml
packages:
  - "apps/*"
  - "packages/*"

# One version for dependencies shared by several packages; each package.json says "catalog:".
catalog:
  next: ^16.4.6
  react: ^19.3.1
  react-dom: ^19.3.1
  typescript: ^6.0.3 # not 7.x: eslint-config-next does not support it yet (checked 2026-12)
  "@types/node": ^24
  "@types/react": ^19
  "@types/react-dom": ^19
  sanity: ^6
  "@sanity/client": ^8 # the major sanity 6 uses; ^7 installs a second copy and seed.ts fails typecheck
  next-sanity: ^13
  styled-components: ^6.1.15 # sanity 6 needs >=6.1.15; plain ^6 makes `sanity build` warn
  eslint: ^9 # expected deprecation warning on install, see below
  eslint-config-next: ^16.4.6
  tsx: ^4
  dotenv: ^16

# pnpm 11 runs install scripts only for packages listed here. true = needed, false = known and not
# needed. Every entry says why. These are what a full wp2next install reported (checked 2026-12);
# add whatever `pnpm install` reports as ignored later, with a reason.
allowBuilds:
  esbuild: true # tsx and the Sanity CLI (Vite) use it; postinstall checks the platform binary
  sharp: false # prebuilt binaries via optionalDependencies; no script needed
  unrs-resolver: false # eslint-config-next's import resolver; prebuilt binaries, no script needed
```
**eslint stays on ^9.** Every install prints `[WARN] deprecated eslint@9.x: This version is no longer
supported`. That warning is expected until eslint-config-next's plugins (`eslint-plugin-import`,
`eslint-plugin-jsx-a11y`, `eslint-plugin-react`) accept eslint 10. eslint ^10 lints the scaffold
cleanly too, but installs with unmet-peer warnings from those three plugins (checked 2026-12 with
eslint-config-next 16.4.6).

Both paths start the same way:
```bash
cd {REPO_DIR}
node -v                  # v24.x (fnm/nvm reads .nvmrc)
pnpm -v                  # 11.10.0 (else npm install -g pnpm@11.10.0)
# Write the root package.json, pnpm-workspace.yaml, .nvmrc, .gitignore and .gitattributes above first.
```

**From scratch** (no `{REFERENCE_REPO}`): create-next-app for `apps/web`, then the other packages
from the templates below. The Sanity project itself is provisioned in phase 7.
```bash
$PY -c "import os;os.makedirs('apps',exist_ok=True)"   # create-next-app refuses a path whose parent doesn't exist ("not writable")
pnpm dlx create-next-app@16 apps/web --ts --eslint --app --src-dir --no-tailwind --empty --use-pnpm \
  --skip-install --disable-git --no-agents-md --no-agent-feedback --import-alias "@/*" --yes
# Checked 2026-12 against create-next-app 16.4.6 under pnpm 11.10.0 (`--help` and a trial run):
# - AGENTS.md is written by default (--agents-md); --no-agents-md skips it. If a later version rejects
#   the flag, drop it and delete or commit AGENTS.md per the agentRules decision below.
# - --yes turns ON cacheComponents and partialPrefetching. wp2next keeps both off: replace
#   next.config.ts with the template below.
# - It writes its own apps/web/pnpm-workspace.yaml (allowBuilds sharp/unrs-resolver: false, already in
#   the root file) and a "packageManager" line in apps/web/package.json. Remove both: the workspace
#   file and the pnpm pin live at the repo root only.
# - It writes apps/web/README.md (create-next-app boilerplate: delete it) and apps/web/.gitignore
#   (delete it: the root .gitignore above covers it, and its ".env*" line would also hide an
#   apps/web/.env.example).
# - Its src/app/layout.tsx says "Create Next App" and loads no stylesheet: replace it with the
#   references/scaffold.md version.
# - It pins next, react, react-dom and eslint-config-next exactly and adds typescript ^5 and
#   @types/node ^20; the `pkg set` below points all of them at the catalog.
rm -f apps/web/pnpm-workspace.yaml apps/web/README.md apps/web/.gitignore
#   PowerShell: Remove-Item -Force -ErrorAction SilentlyContinue apps/web/pnpm-workspace.yaml, apps/web/README.md, apps/web/.gitignore
pnpm -C apps/web pkg delete packageManager
pnpm -C apps/web pkg set name=@{code}/web "engines.node=>=24 <25"
# Now write, from the templates below: packages/brand (package.json, scripts/design-md.mjs,
# brand.schema.json, brands/ and logo/), packages/sanity (package.json, tsconfig.json, src/,
# scripts/seed.ts), apps/studio (package.json, sanity.config.ts, sanity.cli.ts, tsconfig.json), and in
# apps/web next.config.ts, eslint.config.mjs, postcss.config.mjs and the references/scaffold.md files.
# Shared dependencies → "catalog:", internal packages → "workspace:*". This replaces create-next-app's
# two dependency maps whole (it lists only next, react, react-dom, typescript, the three @types,
# eslint and eslint-config-next, all covered here). Use `pkg set`, not `pnpm add next@catalog:`:
# pnpm 11's add rewrites the catalog entry to the resolved version and keeps create-next-app's exact
# pin (the catalog ends up with next 16.4.6 instead of ^16.4.6). Dotted `pkg set` keys can't hold
# "-", "@" or ":" (ERR_PNPM_UNEXPECTED_TOKEN_IN_PROPERTY_PATH), hence --json, for the scripts too.
# PowerShell: needs 7.3+ (5.1 drops the inner double quotes); end continued lines with ` instead of \
pnpm -C apps/web pkg set --json \
  'scripts={"dev":"next dev","build":"next build","start":"next start","lint":"eslint . && node scripts/check-styles.mjs","typecheck":"next typegen && tsc --noEmit","capture":"tsx scripts/capture.ts","parity:serve":"next build && next start","parity":"tsx scripts/capture.ts --base=http://localhost:3000 --out=next --widths=1440,1920,2560 && tsx scripts/parity.ts","parity:diff":"tsx scripts/parity.ts"}' \
  'dependencies={"next":"catalog:","react":"catalog:","react-dom":"catalog:","next-sanity":"catalog:","@{code}/sanity":"workspace:*","@{code}/brand":"workspace:*"}' \
  'devDependencies={"typescript":"catalog:","@types/node":"catalog:","@types/react":"catalog:","@types/react-dom":"catalog:","eslint":"catalog:","eslint-config-next":"catalog:","tsx":"catalog:"}'
# Web-only dependencies (not in the catalog). The workspace links need packages/sanity and
# packages/brand to exist, since this add installs the whole workspace.
pnpm --filter @{code}/web add @sanity/webhook
pnpm --filter @{code}/web add -D tailwindcss @tailwindcss/postcss playwright pixelmatch pngjs @types/pngjs
```

**From a reference build** (only with `{REFERENCE_REPO}`; skip this block on the from-scratch path):
copy the files listed above from the reference repo (delete its `appId` from `sanity.cli.ts`), then
rename. A reference built on Next 15, pnpm 9 or Node 22 needs `wp2next upgrade` applied first (or
copy only `src/` and `packages/`, and take the root files and configs from this phase).
`<ref>` and `<ref-domain>` are the reference repo's code and production domain. Run this before
`pnpm install` (no `node_modules` yet); both lines work in bash and PowerShell:
```bash
$PY "$SKILL/scripts/fsutil.py" replace . "@<ref>/" "@{code}/"     # package scope, every file
git grep -nIi --no-index -e "<ref>" -e "<ref-domain>"   # fix every hit by hand, until it prints nothing
```

Either way (package names `@{code}/web`, `@{code}/studio`, `@{code}/sanity`, `@{code}/brand`; internal
dependencies as `"workspace:*"`, shared third-party ones as `"catalog:"`):
```bash
pnpm install             # with the allowBuilds above: exit 0, no ignored builds. Exit 1 with
                         # ERR_PNPM_IGNORED_BUILDS → settle allowBuilds (above), run again
pnpm --filter @{code}/web exec playwright install chromium   # native Windows needs Windows 11 (Playwright doesn't list Windows 10)
git init
git add -A
git commit -m "Scaffold {REPO_NAME}"
```

**Templates for the other packages** (from scratch; a reference build already has them, check them
against these). Every file below was run through `pnpm install`, `pnpm lint`, `pnpm typecheck` and
both builds (checked 2026-12, pnpm 11.10.0, Node 24).

`apps/web/postcss.config.mjs` (a named const: an anonymous default export trips the
`import/no-anonymous-default-export` lint rule):
```js
const config = {
  plugins: { "@tailwindcss/postcss": {} },
};

export default config;
```

`packages/brand/package.json` (the same file as `references/brand.md` §3):
```json
{
  "name": "@{code}/brand",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": { "./brands/*": "./brands/*", "./logo/*": "./logo/*" },
  "scripts": {
    "build": "node scripts/design-md.mjs",
    "lint": "node scripts/design-md.mjs --check"
  }
}
```
Git keeps no empty folders: put a `.gitkeep` in `brands/` and `logo/` until phase 5 fills them.

`packages/sanity/package.json` (source-only: `exports` points at the `.ts` files, `apps/web`
transpiles them through `transpilePackages`; import as `@{code}/sanity/client`,
`@{code}/sanity/queries`, `@{code}/sanity/types`, `@{code}/sanity/schemaTypes`):
```json
{
  "name": "@{code}/sanity",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    "./schemaTypes": "./src/schemaTypes/index.ts",
    "./*": "./src/*.ts"
  },
  "scripts": {
    "typecheck": "tsc --noEmit",
    "seed": "tsx scripts/seed.ts"
  },
  "dependencies": {
    "@sanity/client": "catalog:",
    "next-sanity": "catalog:",
    "sanity": "catalog:"
  },
  "devDependencies": {
    "@types/node": "catalog:",
    "dotenv": "catalog:",
    "tsx": "catalog:",
    "typescript": "catalog:"
  }
}
```
Add a dependency here when `src/` starts importing it (for example
`pnpm --filter @{code}/sanity add @sanity/image-url` once `image.ts` builds URLs).

`packages/sanity/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "allowImportingTsExtensions": true,
    "types": ["node"]
  },
  "include": ["src", "scripts"]
}
```

`packages/sanity/src` on the empty scaffold (phases 6 and 7 fill it in):
```ts
// src/env.ts
export const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "placeholder"; // set in phase 7
export const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production";
export const apiVersion = process.env.NEXT_PUBLIC_SANITY_API_VERSION ?? "2025-02-19";

// src/client.ts
import { createClient } from "next-sanity";
import { apiVersion, dataset, projectId } from "./env";
export const client = createClient({ projectId, dataset, apiVersion, useCdn: true });

// src/schemaTypes/index.ts
import type { SchemaTypeDefinition } from "sanity";
export const schemaTypes: SchemaTypeDefinition[] = [];

// src/image.ts, src/types.ts, src/queries.ts: `export {};` until phase 6
```

`apps/studio/package.json`:
```json
{
  "name": "@{code}/studio",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "sanity dev",
    "build": "sanity build",
    "deploy": "sanity deploy",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@{code}/sanity": "workspace:*",
    "react": "catalog:",
    "react-dom": "catalog:",
    "sanity": "catalog:",
    "styled-components": "catalog:"
  },
  "devDependencies": {
    "@types/node": "catalog:",
    "@types/react": "catalog:",
    "typescript": "catalog:"
  }
}
```

`apps/studio/sanity.config.ts` (phase 7 adds the `siteSettings` singleton structure from
`references/infra.md`):
```ts
import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { schemaTypes } from "@{code}/sanity/schemaTypes";

export default defineConfig({
  name: "default",
  title: "{DISPLAY_NAME}",
  projectId: process.env.SANITY_STUDIO_PROJECT_ID ?? "placeholder", // set in phase 7
  dataset: process.env.SANITY_STUDIO_DATASET ?? "production",
  plugins: [structureTool()],
  schema: { types: schemaTypes },
});
```

`apps/studio/sanity.cli.ts`:
```ts
import { defineCliConfig } from "sanity/cli";

export default defineCliConfig({
  api: {
    projectId: process.env.SANITY_STUDIO_PROJECT_ID ?? "placeholder", // set in phase 7
    dataset: process.env.SANITY_STUDIO_DATASET ?? "production",
  },
  studioHost: "{STUDIO_HOST}",
  // deployment: { appId: "…" },  added after the first deploy (phase 7)
});
```

`apps/studio/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "esnext"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "preserve",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true
  },
  "include": ["**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules", "dist"]
}
```

`apps/web/package.json` scripts, as the `pkg set` above writes them (no `--turbopack` flags:
Turbopack is the default; `--webpack` is the escape hatch and must then be used for every parity
capture too):
```jsonc
"dev": "next dev",
"build": "next build",                       // does NOT lint any more
"start": "next start",
"lint": "eslint . && node scripts/check-styles.mjs",
"typecheck": "next typegen && tsc --noEmit", // typegen writes the PageProps/LayoutProps helpers
"capture": "tsx scripts/capture.ts",
"parity:serve": "next build && next start",
"parity": "tsx scripts/capture.ts --base=http://localhost:3000 --out=next --widths=1440,1920,2560 && tsx scripts/parity.ts",
"parity:diff": "tsx scripts/parity.ts"
```
The root `package.json` (template above) forwards `dev`, `build`, `capture`, `parity:serve` and
`parity` with `pnpm --filter @{code}/web <script>`, runs `lint` and `typecheck` across all packages with
`pnpm -r` (so `pnpm lint` also runs the brand check in `packages/brand`), and has
`"brand": "pnpm --filter @{code}/brand build"`. `pnpm brand` needs workstation tools and gitignored
masters, so it never runs in the Vercel build; its committed outputs are what ships.

`apps/web/next.config.ts` (complete for phase 3, route switches included; phase 5 adds nothing here):
```ts
import type { NextConfig } from "next";

// Same rule as routeEnabled() in src/lib/site.ts. Kept as a copy because next.config.ts
// should not import app code. "on" | "off"; unset = on in dev and Vercel preview, off in production.
const routeOn = (value: string | undefined) => {
  const v = value?.trim().toLowerCase();
  if (v === "on") return true;
  if (v === "off") return false;
  if (process.env.VERCEL_ENV) return process.env.VERCEL_ENV !== "production";
  return process.env.NODE_ENV !== "production";
};
// Internal routes and their files never get indexed, whatever NEXT_PUBLIC_SITE_INDEXABLE says.
const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

const nextConfig: NextConfig = {
  trailingSlash: true,                  // WP URLs keep their slash
  devIndicators: false,
  transpilePackages: ["@{code}/sanity"],
  // cacheComponents stays off (the default): keeps `export const revalidate` and revalidatePath.
  agentRules: false,                    // or true + commit apps/web/AGENTS.md (decide below)
  images: {
    remotePatterns: [new URL("https://cdn.sanity.io/**")],
    qualities: [75],                    // add any other quality <Img> passes, or /_next/image answers 400
  },
  // turbopack: { root: path.join(import.meta.dirname, "../..") },  // only if Turbopack warns it
  //                                                                 // can't find the workspace root
  async redirects() {
    return [/* old WP slugs → new, permanent, one hop (phase 8) */];
  },
  async headers() {
    return [
      // Pages and files: /brand/:path* also covers public/brand/files/**, and the bare /brand.
      { source: "/brand/:path*", headers: NOINDEX },
      { source: "/components/:path*", headers: NOINDEX },
    ];
  },
  async rewrites() {
    // Exported brand files are plain public files, which layouts cannot switch off. While the guide
    // is off, send them to a brand slug that cannot exist (dynamicParams = false), so they 404 too.
    return {
      beforeFiles: routeOn(process.env.WP2NEXT_BRAND_ROUTE) ? [] : [{ source: "/brand/files/:path*", destination: "/brand/_off/" }],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
```
Never add `eslint`, `experimental.turbopack`, `experimental.dynamicIO`/`useCache`/`ppr`, `images.domains`,
`serverRuntimeConfig`/`publicRuntimeConfig` or a `webpack()` function (a `webpack()` config makes the
Turbopack build fail).

`apps/web/eslint.config.mjs` (flat config for the ESLint CLI; the four rules are off because wp2next
loads fonts and WP stylesheets with `<link>` and renders images through `<Img>` on purpose):
```js
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@next/next/no-img-element": "off",        // <Img> wraps getImageProps
      "@next/next/no-page-custom-font": "off",   // fonts via <link>, for metric parity
      "@next/next/no-css-tags": "off",
      "@next/next/google-font-display": "off",
      "@next/next/google-font-preconnect": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "parity/**"]),
]);
```

**Route switches** (`/brand/`, `/components/`): copy the code from
`references/brand/brand-guide-routes.md` → "Shared pieces" (`routeEnabled()` and `INTERNAL_PATH` in
`apps/web/src/lib/site.ts`, `robots.ts`, `sitemap.ts`; the `next.config.ts` template above already
has the `routeOn` helper, `headers()` and `rewrites()`, so nothing more goes into that file; `references/scaffold.md` has the empty-scaffold `site.ts` and `sitemap.ts`)
and the component library's layout (the brand guide's layout comes in phase 5). In short: `WP2NEXT_BRAND_ROUTE` /
`WP2NEXT_COMPONENTS_ROUTE` = `on` | `off`, server-side only; unset = on in `next dev` and on Vercel
preview, off in production (including a local `next build && next start`). Each route's layout and
index page call `notFound()` when off, `app/brand/[brand]/` returns `[]` from `generateStaticParams`
with `dynamicParams = false`, and a `beforeFiles` rewrite hides `/brand/files/**` while the guide is
off. The switch is read at build time for static pages (tested on Next 16.4.6: a page built with
the switch on keeps answering 200 after a restart with it off), so after changing it in Vercel env,
redeploy. Set it to `on` locally to look at a route on a production build. Record the intent with
`config.py set routes.components auto --project` (and `routes.brand`; `auto` = the defaults).

Next 16 code conventions for the scaffold:
- `params` and `searchParams` are Promises everywhere (pages, layouts, `generateMetadata`, route
  handlers): `const { slug } = await params`, typed with `PageProps<"/[slug]">` / `LayoutProps`.
  Code copied from a Next 15 reference that reads them synchronously: run
  `pnpm dlx @next/codemod@canary next-async-request-api apps/web`.
- `<Img>` forwards `preload` (or `loading="eager"`), not `priority` (deprecated). It still strips
  the `style` that `getImageProps` returns.
- If WP's CSS sets `html { scroll-behavior: smooth }`, put `data-scroll-behavior="smooth"` on
  `<html>` in the root layout, so route changes still jump instantly.
- `revalidateTag` needs a second argument (`revalidateTag(tag, "max")`); wp2next uses
  `revalidatePath`, which is unchanged.

**AGENTS.md decision** (Next 16.3+ writes a managed block into `apps/web/AGENTS.md` when `next dev`
detects a coding agent): ask once, recommendation first. **Keep it off (`agentRules: false`)
(Recommended: the project's CLAUDE.md/AGENTS.md at the root is the single source of rules)** · **On:
`agentRules: true` and commit `apps/web/AGENTS.md`** (useful when other developers use agents on the
repo; the block points agents at the Next docs bundled in `node_modules/next/dist/docs/`). Either
way the file never goes uncommitted and half-written. Source: [agentRules](https://nextjs.org/docs/app/api-reference/config/next-config-js/agentRules) (checked 2026-12).

Start the client `CLAUDE.md` now from `references/CLAUDE.template.md` (Brief from the interview:
mode, scope, languages, editors, deadline, live host, DNS owner; Layout). Phase 12 completes it.
The layout is in `references/CLAUDE.template.md` → Layout: apps/web, apps/studio, packages/sanity,
content/, assets/ and scripts/.

Companions for phases 3–8 (if installed; pre-parity safe): `composition-patterns` and
`react-best-practices` (rules only) while building components, the Vercel CLI skill for later
deploys. Never run the Vercel plugin's `bootstrap` (it adds shadcn and Tailwind utilities).

**Checkpoint:** `pnpm lint`, `pnpm typecheck` and `pnpm build` each pass on the empty scaffold, run
as **separate** steps (`next build` no longer lints, so a green build says nothing about lint).
`pnpm lint` prints one warning from `packages/brand` (no brand files until phase 5) and still exits 0.
`pnpm --filter @{code}/studio build` passes with the placeholder project ID (no login needed), and
`git status` after it shows no `apps/studio/dist/` or `.sanity/`.
On `pnpm dev`, `/components/` answers 200; on the production build (`pnpm --filter @{code}/web start`)
`/components/` and `/brand/` answer 404, and `curl -sI http://localhost:3000/components/` shows
`X-Robots-Tag: noindex, nofollow`. `git status` shows no `.env*` file. If you copied from a reference build, a grep for its code,
domain, project ID and phone number finds nothing.

### 4. Parity baseline

Runs in every mode. In `facelift` it is the "before" record and the content-parity source, not a target.

- `apps/web/scripts/pages.ts` (`references/pages.ts`): every page, landing pages, the blog index, 2–3
  representative posts, one of each archive type, and a 404.
- `capture.ts` (`references/capture.ts`): set `BASE` to `https://{LOCAL_SLUG}.local` and rewrite `PROBES`
  for this theme's selectors (header, logo, nav, hero, main headings and paragraphs, buttons, footer,
  forms). Every probe also lists a `[data-parity=…]` alternative that the Next build will expose;
  on the Next side capture.ts uses **only** those (it refuses to start if one is missing or selects
  a class). Never target a CSS Module class name: Turbopack's production class names differ from
  dev ones. Freeze sliders on slide 1.
- `parity.ts`, `compare.py` and `inspect.ts` are copied as-is from references.
- **Find `{BP}`:** WP's own breakpoint is the width where the theme swaps to its mobile menu, typically
  992 or 1200 (Bootstrap xl). Check with `scripts/shot.ts` at 1100 and 1000 (then narrow it down),
  then `config.py set breakpoint <N> --project`. Do this before writing any CSS.

```bash
pnpm capture                                   # → apps/web/parity/wp/<width>/*.png + measurements.json
pnpm --filter @{code}/web exec tsx scripts/inspect.ts https://{LOCAL_SLUG}.local/ 'header' 5 1440   # computed-style tree
```

`inspect.ts` prints only the values an element sets itself, so it reads like source CSS. Transcribe
each WP component into its CSS Module from that output.

**Lighthouse baseline of WordPress** (every mode): `scripts/lighthouse.mjs` (in this skill) runs
Lighthouse mobile + desktop, three runs per page, median, over the pages in `apps/web/scripts/pages.ts`:
```bash
node "$SKILL/scripts/lighthouse.mjs" --base https://{LOCAL_SLUG}.local --label wp
#   → .wp2next/lighthouse/wp-<YYYY-MM-DD>.json   (run `--help` for the full flag list)
```
Local's numbers are a lab baseline on your machine, not the live host's speed. If the user agrees,
also run it against `https://{DOMAIN}` (`--label wp-live`). The phase 9 and 12 runs compare
against this file. Field data (`--psi`, PageSpeed Insights / CrUX) works for public sites only; its optional
`PSI_API_KEY` comes from the secret store under `secrets.py run --` and is never printed. It needs
`lighthouse` and `chrome-launcher` as dev dependencies (`pnpm add -D -w lighthouse chrome-launcher`;
before phase 3, run it from a scratch folder as its `--help` says). Set
`config.py set lighthouse.lastRun <YYYY-MM-DD> --project`.

**Checkpoint:** a baseline exists for 390/1440/1920/2560, every probe resolves on WP (capture prints
no "no match" for a probe the page has; `parity/wp/meta.json` → `missing`), `breakpoint` is set in
`wp2next.json`, and the WP Lighthouse baseline file exists (or the reason it doesn't is in CLAUDE.md).

### 5. Tokens, brand, chrome and tracking

- `tokens.css`: `@theme static { --*: initial; … }`. Include only the colors, fonts, leading, radii,
  easing and durations that WP actually uses. **Comment the WP source on each one**
  (file/selector/Customizer). Put ambient values (`--fs`, `--gutter`) in `:root` with the WP
  breakpoints. (`facelift`: these WP tokens are the "before"; the new token set replaces them in phase 9.)
- `base.css`: port **WP's own** reset, not Tailwind preflight. Keep the UA margins the layout relies on,
  and keep link color where WP left it at the UA default.
- CSS Modules under Turbopack (Lightning CSS): only the `:global(.x)` function form, no `@value`, no
  ICSS `:import`/`:export`, and `composes`/`@import` only from other `.module.css` files.
  `check-styles.mjs` (part of `pnpm lint`) flags each one; some of them build "successfully" and
  silently drop the rule. Lightning CSS also rounds numbers to 5 decimals: transcribe WP values as
  WP wrote them and expect `1.4705882353` to become `1.47059` (`node scripts/check-styles.mjs
  --precision` lists them). CSS order follows import order: never let two modules set the same
  property on the same element and rely on which loads last.
- Fonts: load WP's exact source (a Google Fonts `<link>`, or a Typekit kit) rather than `next/font`, so
  metrics match for parity.
- Icons: inline SVG components sized to match the WP icon fonts.
- Chrome: `SiteHeader` (mobile drawer below 992px), `SiteFooter`, `SkipLink`. Build each on
  `/components/` first.

**Brand seeding** (every mode; recipe and field-by-field rules in `references/brand.md`). The WP site
is the brand's first source, so the guide starts as a faithful record of it, not a redesign:
1. `packages/brand/brands/{BRAND}.json` (schema `references/brand/brand.schema.json`): identity
   (`slug`, `name` = `{DISPLAY_NAME}`, `tokenPrefix`), `edition` `{version: "0.1.0", date, status:
   "Proposed"}`.
   - `colors[]` from the `tokens.css` you just transcribed (one entry per brand color, `role` from
     how WP uses it, a `notes[]` line saying where it came from). CMYK/Pantone stay empty unless the
     client supplies them; never invent them.
   - `type[]` from the WP font sources, `license: "unconfirmed"` until the client confirms it in
     writing.
   - `marks[]` from the phase 1 brand sources: the Customizer logo, the site icon, theme logo files.
2. Logos: copy what WP has into `assets/_originals/` (gitignored). Only clean SVGs become
   `packages/brand/logo/{BRAND}-<mark>-<ink>.svg`; a raster-only logo stays raster and is listed as a
   finding ("no vector master") for the client. Never trace or redraw a mark without approval.
3. Repeat each brand ink in `tokens.css` as `--color-<prefix>-<key>` (same hex) so the brand check can
   compare them.
4. `pnpm brand` writes the root `DESIGN.md`; commit it. `pnpm lint` now runs `design-md.mjs --check`
   (stale DESIGN.md or token drift fails lint).
5. `docs/brand-signoff.md`: one row per font license, per mark question (raster-only, several
   versions in use) and per proposed usage rule; status open.
6. Brand guide (only with `brand.guide` true): now that `brands/{BRAND}.json` and its `tokenPrefix`
   exist, add the guide from `references/brand/brand-guide-routes.md` → Brand guide:
   `src/lib/{brand,signature}.ts`, `src/app/brand/**` and `src/components/brand/**`, with `{slug}`
   = `{BRAND}` and `{prefix}` = its `tokenPrefix`. Phase 3 left these out because they don't
   typecheck without a brand file.
`facelift`: seed from WordPress all the same; the new design changes `tokens.css` and
`apps/web/DESIGN.md`, not the brand, unless the user asks for a brand change (then it is a signed-off
`docs/brand-signoff.md` row and a new edition).

**Tracking** branches on `tracking.tagManager` and `tracking.analytics` (read both with
`config.py get`). Create the tracking files now (phase 3 left them out): `src/lib/analytics.ts` and
`src/components/chrome/{ConsentHead,Analytics,AnalyticsListener,DirectProviders}.tsx` from
`references/analytics.md`, deleting the provider branches and imports the site doesn't use;
`<ConsentHead />` goes in the root layout. Every branch shares the same code shape:
`lib/analytics.ts` `track()` is the only event API; `Analytics.tsx` loads only in production, never
while `NEXT_PUBLIC_DISABLE_ANALYTICS` is set, and only after consent where consent applies;
`AnalyticsListener` sends `contact_click` for tel:/mailto: clicks and `virtual_page_view` on
client-side route changes. Event names stay `generate_lead`, `contact_click` and `virtual_page_view`
in every tool, so reports read the same.

- **A. `tagManager = gtm`** (the Google stack, or any tool plus ad tags): the code loads GTM
  (`tracking.gtm`) and the container (generated below) holds GA4 when `analytics` includes `ga4`,
  plus Google Ads, HubSpot, Clarity and every ad pixel in `tracking.tags`. A privacy-first tool in a
  hybrid (`plausible`, `fathom`, `matomo`, `posthog`, `vercel-analytics`) is not a GTM tag: the code
  loads it directly, next to GTM. **Never load a tool both directly and through GTM**, or leads
  count twice.
- **B. `tagManager = none`:** no GTM. `Analytics.tsx` loads each chosen tool directly and `track()`
  fans events out to it. Ad pixels other than the Google Ads tag need GTM; if one was chosen, go back
  to the user and recommend `gtm`.
- Install, events, route-change page views and consent per tool: `references/analytics.md` (code)
  and `references/analytics-providers.md` (one section per tool, with sources and what is
  unconfirmed). With `analytics = vercel-analytics` on Vercel Hobby there are no custom events, so
  leads are not counted (checked 2026-12, [Vercel](https://vercel.com/docs/analytics/limits-and-pricing)).
- **Google Ads without GA4:** keep `tracking.tags.google-ads` (through GTM, or the direct gtag loader
  without GTM), or bidding loses its conversion signal. Say so in CLAUDE.md → Tracking.
- **Collect IDs now** (not in the interview). Ask for each one the user chose; pre-fill from the
  phase 1 inventory. IDs are public (they ship to the browser), so they go in `wp2next.json`, never
  in the secret store: `tracking.gtm`, `tracking.ga4`, `tracking.cmp.id`, and `tracking.tags.<key>`
  for every tag **and** every directly loaded tool (`plausible`, `fathom`, `matomo`, `posthog`,
  `hubspot`; fields in `analytics-providers.md`). With GTM, `tracking.gtm` (and `tracking.ga4` when
  `analytics` includes `ga4`) are required to generate the container (create them now if they don't
  exist). Any other ID may stay `""` ("pending"): the generator skips that tag with a warning and
  lists it as open. List it as open in CLAUDE.md and rerun `tracking` once it arrives.

  | Key | Ask for | Where the user finds it |
  |---|---|---|
  | `tracking.gtm` | Container ID `GTM-XXXXXXX` | tagmanager.google.com, top bar of the container. New container: create one (Web) first. |
  | `tracking.ga4` | Measurement ID `G-XXXXXXXXXX` | GA4 → Admin → Data streams → the web stream |
  | `google-ads` | `id` = `AW-…`, `leadLabel`, optional `contactLabel`, `remarketing` | Google Ads → Goals → Conversions → a manual *Website* action → Tag setup → Use Google Tag Manager. Auto-created actions have no label. |
  | `meta` | Pixel (dataset) ID, numeric | Meta Events Manager → Data sources |
  | `linkedin` | Partner ID, numeric; optional `leadConversionId` | Campaign Manager → Signals manager / Insight Tag |
  | `microsoft-ads` | UET tag ID, numeric | Microsoft Advertising → UET tags |
  | `clarity` | Project ID | the URL `clarity.microsoft.com/projects/view/<id>/` |
  | `hotjar` | Site ID, numeric | Hotjar site settings |
  | `tiktok` | Pixel ID | TikTok Events Manager → Data sources |
  | `callrail` | full `swap.js` URL | CallRail → Integrations → Google Tag Manager |
  | `pinterest` | Tag ID | Pinterest Ads → Conversions |
  | `reddit` | Pixel ID | Reddit Events Manager |
  | `x` | Pixel ID, optional `leadEventId` | X Ads Manager → Tools → Events Manager |
  | `snap` | Pixel ID | Snap Ads Manager → Events Manager |
  | `hubspot` | Hub ID, numeric | HubSpot → Settings → Tracking & Analytics → Tracking code |
  | `tracking.cmp.id` | the CMP's site key (see the phase 1 table) | the CMP's dashboard → install / embed code |
  | `plausible`, `fathom`, `matomo`, `posthog` | the tool's site ID / script name (fields in `analytics-providers.md`) | the tool's site settings → installation |

  Write them: `config.py set tracking.gtm GTM-XXXX --project`, `set tracking.ga4 G-XXXX --project`,
  `set tracking.tags.<key> '{"id":"…", …}' --project` (numbers are stored as text). Field names:
  `references/gtm-container.py --list-tags` and `analytics-providers.md`. Tags typed in as "Other"
  have no generator support: the README lists them under "Set up by hand". Then copy the IDs into
  `IDS` in `apps/web/src/lib/analytics.ts` (`references/analytics.md`).
- **Consent** (`tracking.consent`, `tracking.cmp`):
  - `us-only`: no banner; Consent Mode defaults granted. If `compliance.regions` includes US states
    with GPC laws and the site runs ad pixels, the `compliance` scan checks GPC; a CMP with a GPC
    setting is the usual fix.
  - `consent-mode-v2` with GTM (branch A): the CMP (`tracking.cmp.provider`, site key
    `tracking.cmp.id`) runs either as its gallery template on "Consent Initialization – All Pages"
    (`CMP_VIA_GTM = true` in `lib/analytics.ts`) or as a script in the root layout (`CMP_SCRIPT`),
    never both, so there is one set of defaults. `references/analytics.md` has the code; the
    generated `docs/analytics/README.md` has the steps for the chosen CMP.
  - `consent-mode-v2` without GTM (branch B): load order in `app/layout.tsx` is (1) an inline Consent
    Mode default with `ad_storage`, `analytics_storage`, `ad_user_data` and `ad_personalization`
    denied for the EEA/UK/CH plus `wait_for_update`, `strategy="beforeInteractive"` (only if a Google
    tag is present); (2) the CMP script with its site key; (3) the analytics tool, which waits for the
    CMP's analytics (or marketing) category before it loads. Sources: [Google CMP integrations](https://support.google.com/tagmanager/answer/10718549)
    and [consent guide](https://developers.google.com/tag-platform/security/guides/consent)
    (checked 2026-12).
  - Never pick or invent a CMP. If `tracking.cmp.provider` is blank or `none` with `consent-mode-v2`,
    ask, or leave the step open in CLAUDE.md (the phase 12 compliance gate catches it).
- **Generate the container** (branch A only): run the `tracking` sub-command flow
  (`references/commands/tracking.md`). It runs `$PY "$SKILL/references/gtm-container.py" --config
  wp2next.json` and writes `docs/analytics/gtm-container.json` (import file) and
  `docs/analytics/README.md` (import, template and verification checklist). Lead params in the
  container (`tracking.leadParams`) must match what `ContactForm` pushes.

**Checkpoint:** `pnpm lint` (including the brand check) and `pnpm typecheck` pass. `/components/`
shows the tokens, type scale, buttons and chrome; `/brand/{BRAND}/` renders the seeded guide on
`pnpm dev` with status "Proposed". Header and footer probe boxes match within 0.5px at 1440/1920/2560 on a production build
(`pnpm parity:serve`, then `pnpm parity`; `pixel` mode). Branch A: `docs/analytics/gtm-container.json`
exists and the generator's self-validation passed. Branch B: the tool loads in a production build
(`NEXT_PUBLIC_DISABLE_ANALYTICS` unset) and `track()` reaches it. Every chosen tag or tool has an ID or
is listed as open in CLAUDE.md, and the CMP (if any) loads before any tracker.

### 6. Content contract (components never know the source)

- `packages/sanity/src/types.ts` defines **projection types**: `ImageData {src, alt, width, height, focal?}`,
  `SiteSettings`, `PageData`, one type per block, `PostCard`, `PostData` and so on.
- Components import only these types, never `@sanity/image-url`, Sanity image sources or raw WP data.
- GROQ (`defineQuery`) projects images straight into `ImageData`:
  ```groq
  "image": image{ "src": asset->url, "alt": coalesce(alt, ""), "width": asset->metadata.dimensions.width,
                  "height": asset->metadata.dimensions.height, "focal": hotspot{x, y} }
  ```
- `PageBuilder.tsx` is an exhaustive `switch` on `_type` with a `never` check.
- A site whose copy is hardcoded in theme templates can ship on fixtures (`packages/sanity/src/fixtures`) first. The loaders in
  `apps/web/src/lib/content.ts` then become the only thing that changes when switching to GROQ.

**Checkpoint:** `pnpm typecheck` passes with fixtures or queries producing exactly these types.

### 7. Sanity: provision, schema, converter, seed

Companions for this phase (if installed; pre-parity safe, per `references/companions.md`):
`content-modeling-best-practices` and `sanity-singletons` (schema), `sanity-best-practices` (GROQ,
TypeGen, Studio), `portable-text-conversion` (converter; keep wp2next's `texturize()` pass) and
`portable-text-serialization` (rendering). Overrides: ignore their `next/image`, `next-sanity/image`,
`next/font`, `create-next-app --tailwind` and Tailwind `prose` advice; use `<Img>`, `<link>` fonts and
CSS Modules. Also ignore `defineLive`/`<SanityLive>`: wp2next keeps the webhook + `revalidatePath`
pattern with next-sanity 13. Run the Sanity CLI as the Studio's own copy,
`pnpm --filter @{code}/studio exec sanity <command>` (the same `sanity` version the Studio builds
with; `apps/studio` exists since phase 3); there is no global install and no `npx` inside the repo.
Provisioning creates external resources: **confirm with the user first.**
Plan check: more than 20 editors, more than 2 roles, or a private dataset needs Growth, not Free
(`sanity.plan`; details in `docs/guides/accounts-and-plans.md`).

Recipes: `references/infra.md` → Sanity. In summary: create project `{SANITY_PROJECT}` in org
`{SANITY_ORG}` with dataset `production` (public). Record the ID:
`config.py set sanity.projectId <id> --project` (not secret). Add a deploy token
(`SANITY_AUTH_TOKEN`, role deploy-studio) and an editor token (`SANITY_DEV_API_TOKEN`). Run
`cors add https://{STUDIO_HOST}.sanity.studio --credentials`.

Tokens and secrets are created **inside a pipe straight into the secret store**, never printed.
`$S` and `$PY` are written out in full (SKILL.md §1); `<pid>` is the public project ID that
`$PY "$SKILL/scripts/config.py" get sanity.projectId` prints (not a secret). Every line works in bash
and in PowerShell:
```bash
# tokens create (older CLIs: tokens add). Check the JSON's keys, not values, if the field is missing.
pnpm --filter @{code}/studio exec sanity tokens create "deploy studio" --role deploy-studio -p <pid> --json | $PY -c "import json,sys;j=json.load(sys.stdin);v=j.get('token') or j.get('key');sys.stdout.write(v) if v else sys.exit('no token field; keys: %s' % sorted(j))" | $S put SANITY_AUTH_TOKEN
# same for SANITY_DEV_API_TOKEN with --role editor
$PY "$SKILL/scripts/fsutil.py" random-hex 32 | $S put SANITY_REVALIDATE_SECRET
$S list    # names only
```
Public values (not secret, but kept in the store so every tool reads one place), one `put` each:
`NEXT_PUBLIC_SANITY_PROJECT_ID` and `SANITY_STUDIO_PROJECT_ID` = `<pid>`, `NEXT_PUBLIC_SANITY_DATASET` and
`SANITY_STUDIO_DATASET` = `production`, `NEXT_PUBLIC_SITE_URL` = `https://{DOMAIN}`, `FORMS_SOURCE` =
`{DOMAIN}`, `NEXT_PUBLIC_DISABLE_ANALYTICS` = `1`. Pipe the value in, for example
`$PY -c "print('production',end='')" | $S put NEXT_PUBLIC_SANITY_DATASET` (any shell; bash can also use
`printf production | …`).
If a token was created but its value didn't reach the store, revoke it and create a new one.
Which destinations run comes from `wp2next.json` `forms.destinations`, generated into
`apps/web/src/lib/forms/config.ts`; don't store `FORMS_DESTINATIONS` (an env value overrides the
config; phase 11 uses that only for Preview). Each destination's variables are added when its account exists (phase 8, `references/infra.md` → Forms
destinations): `resend` → `RESEND_API_KEY`, `FORMS_FROM`, `FORMS_TO`; `hubspot` → `HUBSPOT_SK`;
`monday` → `MONDAY_API_TOKEN`; `webhook` → `FORMS_WEBHOOK_URL` (+ `FORMS_WEBHOOK_TOKEN`). HubSpot form
GUIDs and monday board/group/column IDs are public IDs: they go in `wp2next.json`, not the store. The
user pastes secret values at the hidden prompt of `secrets.py put KEY`, not in chat. The **user**
runs that command: your shell tool has no terminal, so never run `put` without a pipe. Claude desktop:
give the user the exact command with the Python command and skill path written out (e.g.
`py -3 "C:\Users\<you>\.claude\…\scripts\secrets.py" put RESEND_API_KEY` on Windows,
`python3 "/Users/<you>/…/scripts/secrets.py" put RESEND_API_KEY` on macOS), to run in the Code tab's
terminal pane (Ctrl+`); `$PY`, `$SKILL` and `${CLAUDE_SKILL_DIR}` don't exist there. On Windows use
Windows Terminal or the app's terminal pane, not the mintty "Git Bash" window (or prefix `winpty`).
Rules for user-run commands: SKILL.md §1b, `references/secrets.md`.
Local files for tools that need them: `$S env-file apps/web/.env.local` and
`$S env-file apps/studio/.env` (gitignored; mode 600 on macOS/Linux). Or skip files: `$S run -- pnpm dev`.
1Password Environments with mounted `.env` files: `references/secrets.md` → 1password.

**Schema** (`packages/sanity/src/schemaTypes`): a `siteSettings` singleton, `page` (`pageBuilder[]`, `seo`),
`post` (Portable Text `body`, `excerpt`, `categories[]`, `tags[]`, `publishedAt`, `seo`), `category`,
`tag`, and site-specific documents such as `teamMember` or `location`. Add one object type per
page-builder block, derived from the phase 1 block inventory.

**Studio**: title "{DISPLAY_NAME}". `siteSettings` is a pinned singleton (see the snippet in
`references/infra.md`). `projectId`/`dataset` come from env (`SANITY_STUDIO_*`).

**Converter** (`packages/sanity/scripts/wp-to-sanity.ts`), for DB/Gutenberg sites:
- Parse blocks with `@wordpress/block-serialization-default-parser`. Map layout blocks (cover,
  columns, group, slider, form and map blocks, posts grid) to page-builder objects.
- Convert prose with `@portabletext/block-tools` `htmlToBlocks` plus `jsdom`, using the schema's block
  content type (see `references/seed-upsert.ts`).
- Rewrite `https://{LOCAL_SLUG}.local/…` and `https://{DOMAIN}/…` links to relative paths. Image URLs
  become asset refs, resolved to the original upload with the `-WxH` suffix stripped. Alt text comes
  from the WP attachment alt, or a neutral placeholder.

**Seed** (`references/seed-upsert.ts`):
- Use deterministic IDs with `--`: `page--<slug>`, `post--<slug>`, `tag--<slug>`, `siteSettings`.
  **No dots.**
- Write with `upsert()` (createIfNotExists + `patch().set()`). **Never `createOrReplace`.**
- Upload only images that are referenced, deduped by original filename.
- Run it with the logged-in user: `pnpm --filter @{code}/studio exec sanity exec ../../packages/sanity/scripts/seed.ts --with-user-token`
  (`exec` runs in `apps/studio`, so the path is relative to it)
  (no API token needed). Or `$S run -- pnpm --filter @{code}/sanity seed` with `SANITY_DEV_API_TOKEN`.
- It must be idempotent, so run it twice and diff the document counts.

**Deploy Studio:** `$S run -- pnpm --filter @{code}/studio run deploy` (`run` is required; the CLI
does not load `.env` itself). Commit the printed `appId` into `sanity.cli.ts`.

**Checkpoint:** Studio loads at {STUDIO_HOST}.sanity.studio and an edit saves. The CORS check
(`references/infra.md`) passes. An anonymous GROQ query returns the seeded docs. The seed reruns
cleanly. `secrets.py list` shows the tokens; `git status` shows no `.env*`.

### 8. Blocks & routes

- Build each block component on `/components/` with fixture data first, then wire it into `PageBuilder`.
- **Keep WP URLs.** Use `trailingSlash: true`. WP's flat `/%postname%/` means `(site)/[slug]/page.tsx`
  resolves a page slug first, then a post slug. `generateStaticParams` covers both. Add archives at
  `/category/[slug]/`, `/tag/[slug]/` and `/<blog>/page/[n]/` (or redirect them, per the interview's blog answer).
- Put old slugs and renamed URLs in `next.config.ts` `redirects()` (permanent, one hop, never all to
  the home page). Keep anchors such as `/page/#section`.
- Policy pages (privacy, cookie, terms, accessibility statement) keep their WP URLs, including ones a
  WordPress-only CMP generated (phase 1). Footer links to them on every page.
- `generateMetadata` uses the Yoast title and description (fix typos you find, and note them).
  It awaits `params` like every page. Companion (if installed): `seo-aeo-best-practices` for
  metadata, sitemap, JSON-LD and redirect parity (ignore its `next/image`/`next/font` advice).
- `sitemap.ts` is built from Sanity slugs, so `/brand/` and `/components/` never appear in it.
  `robots.ts` uses the `INDEXABLE` gate in `lib/site.ts`, so it is noindex and disallow-all unless
  `NEXT_PUBLIC_SITE_INDEXABLE=true`, and points to `/sitemap.xml`. Once indexable it still disallows
  `/components/` and `/api/`, but **not** `/brand/`: a crawler only sees the guide's noindex on a page
  it may fetch (reasoning and template in `references/brand/brand-guide-routes.md`).
- `/api/revalidate` uses `@sanity/webhook` `isValidSignature` on the **raw** body, and `pathsFor(_type, slug)`
  calls `revalidatePath`. Set `export const revalidate = 3600` in the layout as the backstop.
- `/api/contact` (copied from `references/forms/` in phase 3; guide `references/forms.md`): one shared `<ContactForm>` configured per page
  (`formType`, `formSubject`, optional extra fields). It sends a honeypot `_trap` (plus Turnstile if
  chosen in M5), and the route passes one normalized `Submission` to `lib/forms/index.ts`, which calls
  every destination in `forms.destinations`. Delivery rules (process rules → Forms): email (`resend`)
  or `webhook` must succeed; a CRM write that is skipped or fails is logged and reported in the
  response, and the lead still arrives by email; a CRM that is the **only** destination and fails
  answers 502 so the visitor can retry. After a successful submission the form calls
  `track("generate_lead", …)`, which fans out per `tracking`: with GTM, the container fires the lead
  events (GA4 if chosen, each ad platform's conversion); without GTM, each directly loaded provider's
  event API (`references/analytics-providers.md`).
- **Set up each destination now**, with the user, following `references/infra.md` → Forms
  destinations (people's version: `docs/guides/forms-and-crm.md`). Confirm before each account, domain or key.
  - **Resend** (default): the client's own Resend account (not the Vercel Marketplace install, which
    ties it to your Vercel team), the sending subdomain `send.{DOMAIN}` added and its DNS records sent
    to whoever controls DNS (verification can finish while you keep building), a sending-only key
    restricted to that domain into `secrets.py put RESEND_API_KEY`, then `FORMS_FROM` and `FORMS_TO`
    (from `forms.recipients`).
  - **HubSpot** (if in `forms.destinations`): a **service key** (legacy private apps can no longer be
    created since 2026-10-26; checked 2026-12, [HubSpot](https://developers.hubspot.com/changelog/service-keys))
    with scopes `forms` and `crm.objects.contacts.write`, into `secrets.py put HUBSPOT_SK`. Ask per
    form type: **Forms API, marketing contact** (Recommended for newsletters) or **CRM, non-marketing
    contact** (Recommended for contact or quote forms when marketing-contact billing matters); for
    Forms API mode, the form GUID of a HubSpot form with matching field names. Record
    `config.py set forms.hubspot.forms '{"<formType>":{"guid":"…","mode":"form|crm"}}' --project`.
    The client approves the exact consent wording for marketing forms; record it in
    `forms.hubspot.forms.<formType>.consent` (`processText`, plus `subscriptionTypeId` and
    `marketingText` for a subscription).
  - **monday** (if in `forms.destinations`): a token from a member account the **client** owns (never a
    personal login) into `secrets.py put MONDAY_API_TOKEN`; board, group and column IDs read from the
    board (infra.md has the one query that lists them), recorded with
    `config.py set forms.monday.boards '{"<formType>":{"boardId":"…","groups":{"*":"…"},"columns":{…}}}' --project`.
    A form type without a board and a group is skipped, never sent to the board's top group.
  - **Webhook**: `FORMS_WEBHOOK_URL` (+ token) from the user.
  - Regenerate `apps/web/src/lib/forms/config.ts` (`config.py forms-config --project --out …`), then
    `$S env-file apps/web/.env.local` (or `$S run -- pnpm dev`).
- Test each form type locally with Resend's test inbox (`$S run -- env
  FORMS_TO=delivered@resend.dev pnpm dev`): the JSON response lists each destination as `created`, <!-- scrub-check: allow (Resend public test inbox) -->
  `skipped` or `failed`. Delete test contacts and items in the CRM afterwards.

**Checkpoint:** `pnpm lint`, `pnpm typecheck` and `pnpm build` each pass, run as separate steps.
Then `pnpm --filter @{code}/web start` (the production build) and crawl every URL in
`content/urls.txt` against `localhost:3000`: each returns 200 or the expected redirect. Every form type
reached every configured destination in the local test (or the open item, e.g. DNS verification
pending, is in CLAUDE.md). **SEO parity, first pass:** `wp2next seo parity` (`references/commands/seo.md`)
against the same local production build writes `.wp2next/seo/parity-<date>.md`; fix missing or
regressed titles, descriptions, canonicals, JSON-LD and H1s now, while the routes are fresh. It is
read-only; phase 12 repeats it as a launch gate.

### 9. Visual parity (branches on `mode`)

**Always measure a production build.** `next dev` (Turbopack) can order CSS Modules differently,
uses longer class names and injects dev tooling, so a dev-server diff is not evidence. `next dev`
writes to `.next/dev` and `next build` to `.next`, so a dev server may keep running while you build,
but only one server can own port 3000: stop dev (or move it to another port) before `parity:serve`.
`capture.ts` refuses a dev server on the Next side unless you pass `--allow-dev` (quick look only).

**`pixel`: parity loop.**
```bash
pnpm dev                 # while editing (or preview_start "web"); stop it before measuring
pnpm parity:serve        # terminal 1: next build && next start on :3000
pnpm parity              # terminal 2: capture at 1440/1920/2560 + pixel diff → apps/web/parity/report.html
$PY apps/web/scripts/compare.py 1920            # every 1920 page; or: 1920/ 1920/contact-us/
```
Fix from the top of the page down. A few px of drift high up shifts everything below it. **Target:**
document heights identical and probe boxes within 0.5px at every width. Residual diff may only be image
resampling and glyph anti-aliasing. The report lists probes that resolve on WP but not on Next: add
the missing `data-parity` attribute. Turbopack-specific drift to suspect first: values rounded to 5
decimals (`check-styles.mjs --precision`), two modules fighting over one property (order now
follows imports), and smooth scrolling (`data-scroll-behavior`). See `references/gotchas.md` →
Next.js 16.

**`faithful`:** run `pnpm parity` as a visual review and skip the 0.5px target. Same content,
structure and brand; note visible differences and get them approved.

**`facelift`:** skip pixel parity. Follow `references/commands/facelift.md` (impeccable init →
document → baseline critique/audit → redesign keeping content and IA → build via `tokens.css`, CSS
Modules and shared components; process rules still apply). Parity tooling switches to
**content parity** (facelift.md step 7, `apps/web/scripts/content-parity.py`): every URL in `content/urls.txt` returns 200, with the same headings, copy, links
and forms as `content/rendered/<slug>.html`.

Record in CLAUDE.md (and `departures` in `wp2next.json`):
- **Intentional departures**, each with its reason and approval.
- **WP quirks reproduced on purpose** (`pixel`), e.g. whitespace between inline-blocks, rounding in
  offsets, empty plugin `<p>` gaps, UA link colors. This stops a later session from "fixing" them.

**Content voice (optional, any mode):** if the client wants copy refreshed later, offer
`wp2next content voice` (`references/commands/content.md`) once parity is signed off (`faithful` and
`facelift` may run it earlier). It reads the best existing copy and writes `docs/content/voice.md`; it
changes no page. `content refresh`, `alt`, `meta` and `faq` write Sanity **drafts** only and, in
`pixel` mode, every visible copy change is a departure after sign-off. Skip it if the client is
keeping the copy as is.

**Lighthouse on the production build:** with `parity:serve` still running,
`node "$SKILL/scripts/lighthouse.mjs" --base http://localhost:3000 --label next`, then compare with the
phase 4 WP file. Report Performance, Accessibility, Best Practices and SEO side by side. A drop in
Accessibility or SEO is a defect to fix now (it blocks the phase 12 gate). Set `lighthouse.lastRun`.

**Checkpoint:** `pixel`: the target above on every page in `pages.ts`, measured on a production
build (`parity/report-meta.json` → `next.server` is `production`, `autoChecksPass` true, and
`compare.py` shows no probe over 0.5px). `faithful`: the user approved the parity review.
`facelift`: the facelift.md build checkpoint and content parity pass. The Lighthouse comparison exists.

**Parity sign-off** (`pixel` and `faithful`; facelift has no parity gate). Show the user the report
(`apps/web/parity/report.html`), the residuals and the departures, and ask, one question: **Sign off
parity (Recommended when the checkpoint passed)** · **Not yet** (say what is left). Only on an explicit
yes, record who and when:
```bash
$PY "$SKILL/scripts/config.py" set parity.signedOff '{"date":"<YYYY-MM-DD>","by":"<name or role the user gives>"}' --project
```
Commit it with the phase. Until this is set, `optimize` only reports or applies changes with no
visual effect, and phase 10 must not change desktop rendering without approval. A later change that
moves desktop pixels (a dependency bump, a refactor) means re-running parity; if it no longer
passes, set `parity.signedOff` back to `null` and say so.

Then **offer `optimize`** (`references/commands/optimize.md`), one question: **Run optimize now as a
side process (Recommended)** · **Later** (`wp2next optimize` any time). It runs the post-parity
companions (`web-design-guidelines`, `vercel-optimize`, `next-bundle-optimizer`, `next-dev-loop`,
the SEO audit) in the background, splits findings into safe (no visual change: applied and verified
with a parity re-run) and design-changing (each one a proposed departure for approval), and records
a Lighthouse before/after. Phase 10 can go on while it runs. In `facelift` mode offer it after the
facelift build checkpoint (no gate).

### 10. Mobile, quality review (critique + audit)

- `pixel` / `faithful`: below `{BP}` the layout is redesigned for phones and tablets rather than
  shrunk. Check 390 and 768 in the browser, including the nav drawer, forms, tables and embeds.
- `facelift`: finish per `references/commands/facelift.md` steps 6–7 (polish, harden, adapt, optimize; verify).
- **Critique and audit as side processes** (skip only if `quality.useImpeccable` is false; the
  commands then use their fallback checklists): start `references/commands/critique.md` and
  `references/commands/audit.md` for the site. They run in the background (Claude Code subagent) or a
  second session (Codex, Cursor), never edit code, and write
  `.impeccable/reports/<YYYY-MM-DD>-<cmd>-<target>.md`. Keep working while they run (e.g. phase 11
  prep that needs no approval). Quick deterministic check: `pnpm dlx impeccable detect apps/web/src`
  (exit 2 = findings).
- Triage the reports with the user as those files describe. In `pixel` mode, ask the user to approve
  any change that touches desktop parity (contrast fixes, labels, focus states). Record approved ones
  in CLAUDE.md → Intentional departures and in `departures`.
- Fixes: in the normal build, or `references/commands/polish.md` (isolated worktree/branch, returns a
  diff for review). In `pixel` mode, a fix that moves desktop pixels after sign-off means re-running
  `pnpm parity` on a production build; approved changes become departures.
- If `optimize` is running from phase 9, triage its findings the same way when they arrive.
- If `docs/content/voice.md` exists and the user wants it, `wp2next content audit` (read-only) can run
  as a side process now; its rewrite steps stay drafts for the client to publish in Studio.

**Checkpoint:** `pnpm lint` and `pnpm typecheck` pass. Both reports exist and were triaged; no open
WCAG 2.2 AA failure (or each one is recorded with the user's decision); lab Core Web Vitals on a
production build (the phase 9 Lighthouse run, re-run if phase 10 changed much) are in the "good"
range for LCP and CLS (field INP is checked after launch); approved departures are recorded.

### 11. Infrastructure

Confirm with the user before creating each external resource. Recipes: `references/infra.md`.

- **Secrets:** add any new variable with `$S put KEY`. Read only through `$S run -- …`.
  `.env.example` lists names with blank values.
- **GitHub:** `gh repo create {GITHUB_OWNER}/{REPO_NAME} --private --source=. --push` over HTTPS
  (`--public` only if `github.visibility` says so). For an org, the Vercel GitHub App must be
  installed on the org; a non-Owner's install request goes to the org Owners for approval.
- **Vercel:** check `vercel.plan`: Hobby is non-commercial only, so a business site needs Pro. Create
  `{VERCEL_PROJECT}` in `{VERCEL_TEAM}` and link it. Run `project update --framework nextjs` and set
  Root Directory `apps/web`. There is **no `vercel.json`** and no Install Command override (Vercel
  takes pnpm from `packageManager` and Node from `apps/web/package.json` `engines.node`; an override can fall back to an old pnpm).
  - Push env for production, preview and development: `$S push-vercel` (all project secrets; values
    never printed). It covers `NEXT_PUBLIC_SANITY_*`, `SANITY_REVALIDATE_SECRET`,
    `FORMS_SOURCE={DOMAIN}`, each destination's vars (`RESEND_API_KEY`,
    `FORMS_FROM`, `FORMS_TO`, `HUBSPOT_SK`, `MONDAY_API_TOKEN`, `FORMS_WEBHOOK_URL`/`_TOKEN`) and
    `NEXT_PUBLIC_DISABLE_ANALYTICS=1`. Studio-only tokens and `VERCEL_AUTOMATION_BYPASS_SECRET` don't
    belong there: pass explicit keys (list in `references/infra.md` → Vercel). With
    `secrets.backend = vercel` the values are already there.
  - Leave `NEXT_PUBLIC_SITE_INDEXABLE` unset, so the site stays noindex.
  - **Preview forms (optional):** `FORMS_DESTINATIONS=resend` in the **Preview** environment only
    (`references/infra.md` → Forms destinations) keeps test submissions on previews out of the CRM;
    production uses `forms.destinations`.
  - **Route switches:** leave `WP2NEXT_BRAND_ROUTE` and `WP2NEXT_COMPONENTS_ROUTE` unset for the
    defaults (on in preview, off in production), which match `routes` `auto`. Ask once: **Keep the
    brand guide off in production (Recommended until `docs/brand-signoff.md` allows sharing it)** ·
    **Turn it on in production** (`vercel env add WP2NEXT_BRAND_ROUTE production` with value `on`; if it already exists, `vercel env update WP2NEXT_BRAND_ROUTE production`; then redeploy and
    `config.py set routes.brand on --project`). The component library stays off in production unless
    the user asks. Either way both stay noindex.
  - **Resend DNS:** if the sending subdomain's records weren't added in phase 8, add them now (same
    DNS owner, confirm first) and click Verify in Resend. They sit under the sending
    subdomain (for `send.{DOMAIN}`: `send.send.{DOMAIN}` and `resend._domainkey.send.{DOMAIN}`; copy
    the exact names from the Resend dashboard), so the root's mail records are untouched, and they must
    survive the cutover: note them in CLAUDE.md → Cutover.
  - Then run `vercel git connect`.
  - Pro teams: consider turning off "Automatically add private repository committers as Developers"
    so pushes don't add billed seats (checked 2026-12).
  - **Deployment Protection and the scan bypass.** With Standard Protection (Settings → Deployment
    Protection), every preview URL and the generated production URL (`{VERCEL_PROJECT}.vercel.app`)
    sit behind a Vercel login until the domain moves; only the production domain is public. The
    compliance scan and `capture.ts` would then measure the login page. Keep protection
    on and create a **Protection Bypass for Automation** secret instead (same settings page; all
    plans; checked 2026-12, [Vercel](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)).
    Confirm first, then the user copies it from the dashboard into the hidden prompt of
    `secrets.py put VERCEL_AUTOMATION_BYPASS_SECRET`, run by the user with the Python command and
    script path written out (phase 7: Claude desktop → the Code tab's terminal pane; Windows → not
    the mintty Git Bash window). Never paste it in chat or push it to Vercel env (Vercel
    sets it on its own builds). Tools read it only under `$S run --` and send it as the
    `x-vercel-protection-bypass` header to the deployment's own host, never to third parties:
    `compliance-scan.mjs` and `capture.ts` do this on their own when `VERCEL_AUTOMATION_BYPASS_SECRET`
    is in their environment (`--no-vercel-bypass` turns it off). `lighthouse.mjs` has no bypass
    support (checked against its `--help`), so it measures local production builds before launch.
    `seo-scan.mjs` sends the bypass the same way (to the Next base's own host only). Regenerating the secret invalidates older deployments' copy; `handoff`
    rotates it.
- **Sanity webhook:** POST `/api/revalidate/` on the content types, with projection `{_type, slug}`
  and `SANITY_REVALIDATE_SECRET` read in-process under `$S run`.
- **Google Search Console** (skip if `tracking.searchConsole.google` is false, or if
  `tracking.gscProperty` is already set, i.e. a verified Domain property): the user signs
  in to search.google.com/search-console → Add property → **Domain** → `{DOMAIN}` and copies the
  `google-site-verification=…` TXT value. Add it at the DNS host (confirm first):
  - Vercel nameservers: `vercel dns add {DOMAIN} '@' TXT "google-site-verification=…"`.
  - Anywhere else: the user (or whoever controls DNS, from M3) adds a TXT record on the apex.
  - Then Verify. Propagation can take up to 24 hours. Keep the TXT record forever.
  - `config.py set tracking.gscProperty "sc-domain:{DOMAIN}" --project`.
  - Verification works before cutover; the domain needs no site behind it.
- **Bing Webmaster Tools** (skip if `tracking.searchConsole.bing` is false): bing.com/webmasters →
  Import from Google Search Console. It verifies the site and imports sitemaps; data appears within
  about 48 hours (checked 2026-12, [Bing](https://blogs.bing.com/webmaster/2019/9/Import-sites-from-Search-Console-to-Bing-Webmaster-Tools/)).
  Without Google Search Console, verify in Bing by DNS record or meta tag instead.
- Optional, in `docs/analytics/README.md` (GA4 only): GA4 ↔ Search Console link, GA4 data retention
  14 months, internal-traffic filter. Privacy-first tools: link Search Console in the tool if it
  supports it (Plausible, Fathom, Matomo do, per their docs).
- **CMP:** add the Vercel preview and production hosts in the CMP's dashboard if it restricts domains.
  Its own cookie scanner crawls a public URL and can't pass Deployment Protection, and the site has
  analytics off until the phase 12 gate, so don't run it now: run it on `https://{DOMAIN}` right
  after DNS moves (cutover step 5). Until then, carry the cookie list over from the WP scan or the
  CMP's existing configuration.

**Checkpoint:** a push to `main` deploys, and routes return 200 (not 404, see Gotchas). An edit
published in Studio shows on the deployment within seconds. One **real** submission per form subject
arrives at **every** destination (the inbox, the HubSpot contact, the monday item), and the Resend
domain shows Verified. On the production deployment `/components/` answers 404 (and `/brand/` too,
unless switched on), and a preview shows both with `X-Robots-Tag: noindex, nofollow`
(the secret stays in the process environment, never on a command line:
`$S run -- node "$SKILL/scripts/check-noindex.mjs" https://<preview host>/brand/ https://<preview host>/components/`
should print `200 noindex, nofollow` for each; the script keeps quotes and `||` off the command line,
which matters when the `vercel` backend starts `vercel.cmd` on Windows). `robots.txt` disallows everything. GSC shows the Domain property verified (or the TXT record
is in place and pending, noted in CLAUDE.md), and Bing is imported or queued for after cutover
(each only if chosen in `tracking.searchConsole`).

### 12. CLAUDE.md + cutover

Finish the client `CLAUDE.md` from `references/CLAUDE.template.md`. Fill in every section: Brief,
Layout, Process rules (the marked block from `references/process-rules.md`, verbatim), styling rules,
Parity workflow and current state, Content, Brand (edition, sign-off count, where originals are),
Forms (destinations, WP recipients from `forms.recipients`, key owners), Deployment (including the
route switches), Secrets (backend, namespace, where local files live), Gotchas, and Cutover.

Its cutover checklist covers form destinations (Resend domain verified, CRM keys and IDs, a real
submission at every destination), the URL crawl and SEO parity, `INDEXABLE` on and analytics on,
domain and DNS (keeping the Resend records), CORS and the webhook for the production host, the
consent banner, the route switches, and the search engines chosen in `tracking.searchConsole`. With GTM, the GTM steps
(import, publish, template switches, GA4 dimensions and key events if GA4, Ads check, consent) live
in `docs/analytics/README.md`.

Run cutover with the user, confirming each external change. Steps 1–2 turn tracking on while the
domain still points at WordPress, so the three launch gates (A compliance, B Lighthouse, C SEO
parity) test the site as visitors will get it: with its CMP and trackers loaded.

1. **Tracking on the production deployment, still noindex.**
   - With GTM: import `docs/analytics/gtm-container.json` (Merge → Rename conflicting), preview,
     publish. If the live WordPress site loads **the same** container, publishing changes WordPress's
     tags too: check the merged workspace in GTM Preview against WordPress first, and tell the user
     before publishing.
   - Without GTM: check the tools' production env vars are in Vercel (`secrets.py push-vercel`).
   - Vercel **Production** env: remove `NEXT_PUBLIC_DISABLE_ANALYTICS`; leave
     `NEXT_PUBLIC_SITE_INDEXABLE` unset; redeploy production. The domain still serves WordPress, so
     only the generated `{VERCEL_PROJECT}.vercel.app` URL (behind Deployment Protection) runs the new
     tracking. Expect a few test hits in the analytics tools; GA4's internal-traffic filter or a
     hostname filter hides them.

   **Gate A: compliance** (`references/commands/compliance.md`). Scan that production deployment
   with tracking on, through the bypass header (phase 11):
   ```bash
   $S run -- node "$SKILL/scripts/compliance-scan.mjs" --modules apps/web \
     --base https://{VERCEL_PROJECT}.vercel.app --label prelaunch     # under $S run, VERCEL_AUTOMATION_BYPASS_SECRET is sent to that host only
   ```
   (`wp2next compliance <url>` runs the same.) Check the report is about the
   real site before reading it: its tracker list matches what `tracking` configured and the pages
   are the site's, not a Vercel login page. A report with no trackers on a site that has them, or
   one page titled like a login wall, is not a pass: fix the bypass or the env var and rescan.
   Compare with the phase 1 baseline. The gate passes when no `high` finding is open, or the user
   accepts each remaining one in writing (record it in CLAUDE.md → Cutover with the date). Typical
   highs: a tracker that fires before consent for an EEA/UK visitor, GPC ignored where it applies, a
   phone field used for marketing without consent text, a critical accessibility failure. Fix, re-run,
   keep the latest `.compliance/reports/<date>-prelaunch.md`. The report is not legal advice;
   "needs a human" items go to the client.

   **Gate B: Lighthouse.** `lighthouse.mjs` can't pass Deployment Protection (checked against its
   `--help`; if a later version adds Vercel bypass support, use the deployment instead), so measure
   the same commit as a local production build:
   ```bash
   pnpm parity:serve     # terminal 1: next build && next start
   node "$SKILL/scripts/lighthouse.mjs" --base http://localhost:3000 --label next-prelaunch
   ```
   Compare each page with the phase 4 WP baseline (`.wp2next/lighthouse/wp-<date>.json`). The
   gate passes when no page's **Accessibility** or **SEO** score is lower than WordPress's, or the
   user accepts each regression in writing. Before launch the site is noindex on purpose: ignore the
   "Page is blocked from indexing" (`is-crawlable`) audit when comparing SEO. Performance and Best
   Practices are reported, not gating. Set `lighthouse.lastRun`.

   **Gate C: SEO parity** (`references/commands/seo.md`). Run `wp2next seo parity all` against the
   production deployment under `$S run --`, so `seo-scan.mjs` gets through Deployment Protection. It compares every URL in `content/urls.txt`
   with WordPress: title, meta description, canonical, robots meta, Open Graph/Twitter, hreflang,
   JSON-LD types and key fields, H1, image alt coverage, status code, and the sitemap URL set and
   `robots.txt`. Ignore the pre-launch noindex/disallow-all difference (it is on purpose until step 2).
   It also checks the internal routes (`--internal-routes`, default `/brand/,/components/`; the
   same check by hand is in `references/commands/compliance.md` §7): `/brand/` and `/components/` absent from
   `sitemap.xml`, `/components/` disallowed in `robots.txt` (`/brand/` deliberately not), and both
   answering 404 or `X-Robots-Tag: noindex, nofollow`. The
   gate passes when `.wp2next/seo/parity-<date>.md` has no open blocker, or each difference is an
   approved departure (CLAUDE.md and `departures`). Set `seo.lastParity`.

   **Brand release check.** If `WP2NEXT_BRAND_ROUTE` is `on` in production, or a revised mark or
   brand color is used on the site, the rows it depends on in `docs/brand-signoff.md` are approved.
   Otherwise keep the guide off in production and say so in CLAUDE.md → Brand.

2. Vercel Production: set `NEXT_PUBLIC_SITE_INDEXABLE=true`, add the domain, redeploy. Add the
   production host to Sanity CORS and point the webhook at it.
3. DNS: point `{DOMAIN}` at Vercel (whoever controls DNS). Before switching nameservers, copy the
   existing MX, TXT (incl. the GSC record), SPF and DMARC records, and the Resend records under
   the sending subdomain (for `send.{DOMAIN}`: `send.send.{DOMAIN}` MX + SPF TXT and
   `resend._domainkey.send.{DOMAIN}` DKIM). Copy their names and values from the Resend dashboard
   (Domains → the domain), not from these docs. After the switch, Resend still shows the domain Verified
   and a test submission arrives.
4. **Redirect check** on production, for every path in `content/urls.txt` plus the `redirects()` sources:
   ```bash
   node "$SKILL/scripts/redirect-audit.mjs" --base https://{DOMAIN} --urls content/urls.txt --label live
   ```
   (Any shell. Add `--redirects <csv>` with the `redirects()` sources and targets, `from,to` per line.)
   It follows every hop and writes its report to `.wp2next/optimize/`. Pass = no chain, loop, 404/5xx
   or old page sent to the home page in the report.
   Next.js `permanent: true` answers 308; Google treats 301 and 308 the same.
   Single hop only; no 302/307 for moved pages; no mass redirects to the home page.
5. **Post-launch re-scan** on the public domain (no bypass needed): `wp2next compliance
   https://{DOMAIN}/ --label postlaunch` and `node "$SKILL/scripts/lighthouse.mjs" --base
   https://{DOMAIN} --label next-live --psi` (now the SEO crawlability audit counts). Anything new and
   `high` is fixed now or accepted in writing. Run the CMP's own cookie scan on `{DOMAIN}` now.
6. **Search Console** (if chosen): submit `https://{DOMAIN}/sitemap.xml` (Sitemaps). URL-inspect the
   home page and one post. Same domain, same URLs: no Change of Address. A new domain: use Change of
   Address. Bing (if chosen): check the import picked up the sitemap.
7. **Analytics check:** open the live site in a normal browser window (no ad blocker). Accept the
   banner if there is one. GA4: Reports → Realtime shows the visit. Other tools: their realtime or
   live view. Submit one real test lead and click a `tel:` link; check `generate_lead` and
   `contact_click` appear (GA4: Realtime or DebugView via Tag Assistant). For each ad platform, check
   its own test tool (e.g. Google Ads conversion status, Meta Test Events). Then reject consent in a
   fresh EU-locale window (if `consent-mode-v2`) and check no ad or analytics cookie is set.
8. GA4 only: mark `generate_lead` as a key event if not done.
9. After 48 hours: Search Console Pages and Sitemaps reports, Bing data, Core Web Vitals field data
   (`lighthouse.mjs` with the optional PageSpeed Insights key, or PageSpeed Insights in a browser).

**Checkpoint:** gate A passed (no open `high` compliance finding, or each accepted in writing), gate
B passed (no Accessibility or SEO regression against WordPress, or each accepted in writing) and gate
C passed (no open SEO parity blocker, or each an approved departure), all measured with tracking on; the post-launch re-scan is done; every item above is ticked in
CLAUDE.md → Cutover, or recorded as open with an owner. `phases.12` = `done`.

**Then offer `handoff`** (`references/commands/handoff.md`), one question: **Start the handoff now
(Recommended when the client will own the accounts)** · **Later** (run `wp2next handoff` any time).
It is the client transfer runbook (GitHub, Vercel, Sanity, analytics and Search Console, domain and
DNS, the CMP account, form destinations (Resend account, domain and key; HubSpot service key; monday
token owner), brand originals and sign-off, route switch defaults, secrets share and rotation
including the Vercel bypass secret, removing your access) and writes `HANDOFF.md` at the repo root;
it confirms each external action.
With `ownership = maker-owned` it is optional: offer it as "write HANDOFF.md only".

If optimize was not run after parity sign-off, mention it once: `wp2next optimize` (post-launch is a
fine time; `vercel-optimize` needs real traffic data). `wp2next status --dashboard` shows the whole
build on one page.

**Then offer the completion count, once** (`references/commands/report.md`), only when
`report.status` is `not-asked` (`config.py get report.status --scope project`; missing counts as
`not-asked`) and `$PY "$SKILL/scripts/report.py" check` passes. One question: **Count
anonymously (Recommended)** · **Count and list in the showcase (needs the client's permission)** ·
**No**. "No" → `report.py record --status declined`; it is never asked again. Either yes → follow
`report.md` §4–5: draft, show the exact draft, and send only after a second yes. Never send it
without that, never from CI. If the check fails, don't ask now; `wp2next report` works any time.

---

## Finalize

When a build reaches cutover, **fold new lessons back**:
- Into the project: CLAUDE.md (gotchas, departures) and `.wp2next/notes/<builder>.md` if phase 1
  opened one.
- Into wp2next itself, without naming the client: `wp2next contribute` turns the notes into a new or
  updated playbook under `references/playbooks/` (scrubbed with `scripts/scrub-check.py`, shown as a
  diff, PR only after an explicit yes). Smaller lessons (a gotcha, a command that needed other flags, a
  reference script that had to change): `wp2next feedback lesson` drafts an issue.
- Note whether the new build would make a better `{REFERENCE_REPO}` for the next port.

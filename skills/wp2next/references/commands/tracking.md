# wp2next tracking

Set up or change a site's analytics, tag manager, consent platform (CMP) and Search Console, from `wp2next.json` → `tracking`.
- `tagManager: gtm` → (re)build `docs/analytics/gtm-container.json` and `docs/analytics/README.md`.
- `tagManager: none` → write `docs/analytics/README.md` by hand from `references/analytics-providers.md` (no container).

Edits `docs/analytics/` and `wp2next.json` → `tracking` only. Never touch site code from this command; report code changes for the user (or `migrate` phase 5) to apply.

Usage: `wp2next tracking [--ask] [--consent us-only|consent-mode-v2] [--cmp <provider>] [<key>=<ID> ...]`
- no args: regenerate from `wp2next.json`.
- `--ask`: re-run the tracking questions (interview group D), then collect IDs.
- `<key>=<ID>` / `<key>.<field>=<value>`: set or change one tag or provider ID, then regenerate.

Read first: `references/analytics.md` (pattern, code, consent load order, import rules), `references/analytics-providers.md` (per-provider install, events, consent, Search Console, Ads without GA4), `references/tracking.md` (GTM tag keys, ID formats, CMP rules), `references/interview.md` group D (questions).

## Steps

1. Find the project root (the folder with `wp2next.json`). None → stop; tell the user to run `wp2next migrate` first, or pass `--gtm/--ga4/--domain` to the generator directly for a one-off.
2. Read `wp2next.json` → `domain`, `displayName`, `tracking`. Show a short table: analytics, tag manager, Search Console, consent mode, CMP (provider, id, how it loads), tags with/without IDs.
   - Old projects without `tracking.analytics` / `tracking.tagManager` are read as `["ga4"]` / `gtm`. Say so, and offer to write the keys.
3. If `--ask`, or `tracking.analytics` or `tracking.tagManager` is missing: ask interview group D. Use AskUserQuestion when available, else a numbered list; recommendation first, marked "(Recommended)". The stack is **proposed, not assumed**:
   - Analytics: "Google stack: GA4 + Tag Manager + Search Console (Recommended)", or HubSpot, Plausible, Fathom, Matomo, PostHog, Vercel Analytics, none. Several are allowed (hybrid). Use the "How to recommend" list in `analytics-providers.md`.
   - Tag manager: `gtm` (Recommended when GA4 or any ad tag is chosen) or `none`. Ad pixels other than the Google Ads tag need `gtm`; if the user picks `none` with pixels, say so and recommend `gtm`.
   - Search Console: Google (Recommended, free, independent of analytics) and Bing.
   - Ad tags and other tags (`gtm` only).
   - Visitors' region → `consent`.
   - CMP: "Does the site use (or need) a consent banner?" Keep existing (show `tracking.cmp.detectedFromWp`), Termly, CookieYes, Cookiebot, other (OneTrust, Osano, iubenda, Usercentrics, Enzuzo), none (US-only, no banner). A WordPress-only CMP (Complianz and similar) must be replaced; say why. `consent-mode-v2` with `none` → it must be chosen before launch. Never pick or invent a CMP for the user.
   - If Google Ads is chosen and `ga4` is not: explain that the Google Ads tag is then the only conversion signal for bidding, and keep it.
4. For every missing required ID, ask once, quoting "where to find it" from `tracking.md` or `analytics-providers.md`:
   - `gtm`: `tracking.gtm`. `ga4` in analytics: `tracking.ga4`. Each chosen tag or provider: `tracking.tags.<key>.id` (plus provider fields, e.g. Matomo `url`). CMP: `tracking.cmp.id` (website key, CBID, …).
   - Optional fields (`leadLabel`, `contactLabel`, `leadConversionId`, `leadEventId`): ask once; if the user does not have them yet, leave the field out.
   - IDs the user does not have yet may stay as `{}`: the generator skips them and lists them under "Still to do". Old WP IDs from the phase-1 inventory are suggestions; confirm each.
   - A tag typed as "Other" with no key in `tracking.md`: it may be written under its own key (the generator warns, skips it and lists it under "Set up by hand"); also note it in CLAUDE.md.
   - Store IDs as strings. Never store API keys, personal tokens or secrets here: tracking IDs are public, keys are not.
5. Write the answers into `wp2next.json` → `tracking` (preserve every other key and the formatting), e.g. `$PY <skill dir>/scripts/config.py set tracking.cmp '{"provider":"cookieyes","id":"…","googleCertified":true}' --project`. Then run `$PY <skill dir>/scripts/config.py validate --project wp2next.json` and fix what it reports.
6. Generate, by tag manager:
   - **`gtm`:**
     ```bash
     $PY <skill dir>/references/gtm-container.py --config wp2next.json
     ```
     Non-zero exit → show the error, fix the input (usually an ID format), rerun. Do not edit the output by hand. Warnings are not failures: pass on every `PENDING`, `MANUAL` and `TODO` line.
   - **`none`:** do not run the generator (it refuses). Write `docs/analytics/README.md` with: providers and IDs; events (`generate_lead`, `contact_click`, route changes) and how each provider receives them; the consent setup (defaults → CMP script → providers); goals to create in each tool; Search Console and Bing steps; post-launch checks. Take each step and its source link from `analytics-providers.md`, keeping UNVERIFIED marks.
7. CMP setup (both tag managers). The generated README already holds these steps for `gtm`; check they match what the user chose:
   - **CMP via GTM template** (Termly, CookieYes, Cookiebot, Usercentrics, Osano or iubenda, `tagManager: gtm`, no provider loaded by site code): the user adds the template on **Consent Initialization – All Pages** and sets region defaults there. Code: `CMP_VIA_GTM = true`, `CMP_SCRIPT = null`; `ConsentHead` sets nothing. The container must not have a Custom HTML consent-default tag.
   - **CMP via script** (OneTrust, Enzuzo, other, any CMP with direct providers, or `tagManager: none`): code `CMP_VIA_GTM = false`, `CMP_SCRIPT` = the CMP's script URL and ID attributes from its dashboard; `ConsentHead` in the root layout renders defaults, then the CMP script, then GTM loads. The CMP's Consent Mode v2 integration must be on, so it calls `gtag('consent','update', …)`.
   - **Replacing a WP-only CMP:** policy text moves into Sanity; consent records exported if the client needs proof; visitors see the banner again after cutover.
   - Point to `wp2next compliance` for checking the banner against the trackers that actually fire.
8. Check the code still matches `wp2next.json` (read only):
   - `apps/web/src/lib/analytics.ts`: `TAG_MANAGER`, `PROVIDERS` (with `gtm`: `"gtm"` plus the direct providers; with `none`: every chosen provider, plus `google-ads` if set), `IDS`, `CONSENT_MODE` (`cmp` counts as `consent-mode-v2`), `CMP_VIA_GTM`, `CMP_SCRIPT`.
   - `ConsentHead` rendered in the root layout; `Analytics` in the `(site)` layout; `AnalyticsListener` pushes route changes.
   - The `generate_lead` call sites push exactly the params in `tracking.leadParams` (default `form_type,form_location`).
   - HubSpot as analytics and as a form destination go together: if `tracking.analytics` includes `hubspot` and `forms.destinations` doesn't, say leads won't be tied to visits and suggest adding the `hubspot` destination (`references/infra.md` → Forms destinations; a `forms` change is made in `migrate` phase 8 or by hand, not here). The reverse case (destination without the tracking code) gets the same note. The `hubspotutk` cookie the form adapter forwards exists only after analytics consent, so a missing cookie under `consent-mode-v2` is normal, not a bug.
   - Mismatch → report the file, line and one-line fix. Do not edit it here.
9. Report:
   - files written and the generator's summary line (or "README written by hand" for `none`);
   - every `PENDING` item (what to fill in, where to find it) and `MANUAL` tag;
   - every `TODO: verify Custom HTML snippets` vendor, with the source link from `tracking.md`;
   - every UNVERIFIED snippet the site uses from `analytics-providers.md`;
   - next steps: open `docs/analytics/README.md` and work through it (import, CMP, consent check, key events or goals, Ads labels, template switches, Search Console, Bing). For titles, descriptions, structured data and sitemaps, point to `wp2next seo` (not this command).

## Rules

- With `gtm`, never load a container tag (GA4, Ads, pixels, HubSpot, Clarity) in site code as well; with `none`, never load GTM. One loader per tool.
- Never write a Custom HTML consent-default tag, and never set consent defaults in both code and a CMP template.
- Never print or store secrets here; tag and provider IDs are public, API keys are not (and none are needed).
- Do not import, publish or change settings in GTM, GA4, the CMP or any vendor on the user's behalf; those are the user's steps in the README.
- Commit only if the user asks: `docs/analytics/*` and `wp2next.json`.

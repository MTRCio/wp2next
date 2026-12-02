# Tag catalog

One entry per tag `gtm-container.py` knows. The key is what goes in `wp2next.json` → `tracking.tags.<key>` and in `--tags key=ID`. The script's `VENDORS` table holds the same data; change both together. This catalog applies when `tracking.tagManager` is `gtm`; analytics tools loaded by the site code (Plausible, Fathom, Matomo, PostHog, Vercel Analytics, and everything when `tagManager` is `none`) are in `references/analytics-providers.md`.

Facts checked 2026-12 against the linked sources. **Unverified** marks anything not confirmed on an official page: tell the user, don't present it as fact.

Shared rules:
- **Events.** Every site pushes three events: `generate_lead` (form success, confirmed by the server), `contact_click` (`tel:`/`mailto:` click) and `virtual_page_view` (each client-side route change after the first page, from `AnalyticsListener`). Vendors map onto these.
- **Route changes.** Next.js changes pages without a reload, so a base tag on All Pages sees only the landing page. Vendors without their own history tracking get a `- Page View` tag on `virtual_page_view`. GA4 never uses it (enhanced measurement counts history changes), so nothing doubles. After publishing, check each vendor's debugger shows exactly one page view per page; if one doubles, pause its `- Page View` tag.
- **Consent.** Google tags have built-in consent checks. Every other tag gets "Require additional consent" (`consentSettings` NEEDED) with the types below. Ad pixels that build audiences require `ad_storage`, `ad_user_data` and `ad_personalization`, which is stricter than some vendors' minimum. Analytics/session tools require `analytics_storage`.
- **Templates.** The script emits non-Google vendors as Custom HTML with the vendor's standard base code. The generated README tells the user which Community Template Gallery template to switch to. Hand-built gallery template blocks are not generated: whether they import cleanly is unverified.
- **Snippets.** Only the HubSpot loader URL is verified against vendor docs. Every other snippet carries a TODO in the tag note and README until someone compares it with the vendor's current base code.
- **IDs are not secrets.** They ship in the page. They can go in `wp2next.json` and the README. Numbers are accepted and turned into strings.
- **Missing or unknown.** A chosen tag with no ID yet (`{}` or `{"id": ""}`) is skipped with a warning and listed under "Still to do" in the README. A key not in this file is skipped with a warning and listed under "Set up by hand". A badly formatted ID is an error.

## Google stack (proposed, confirmed in the interview)

### GA4 (`tracking.ga4`), when `tracking.analytics` includes `ga4`
- **For:** site analytics; the source of lead counts.
- **ID:** `G-` + letters/digits. GA4 → Admin → Data streams → the web stream → Measurement ID.
- **Template:** built-in Google tag (`googtag`) + GA4 Event (`gaawe`).
- **Events:** `page_view` (automatic, includes client-side navigation), `generate_lead` (mark as key event), `contact_click`.
- **Consent:** built in.
- **Route changes:** enhanced measurement history events; no `- Page View` tag.
- Without GA4, the container has no GA4 tags; Google Ads (below) still works on its own.
- Source: https://support.google.com/analytics/answer/9267735

### Google Tag Manager (`tracking.gtm`), when `tracking.tagManager` is `gtm`
- **For:** the only tag-loading script in the site code; loads every Google and vendor tag.
- **ID:** `GTM-` + letters/digits. tagmanager.google.com → the container (type Web) → ID at top.
- Source: https://support.google.com/tagmanager/answer/6106997

### Google Search Console (`tracking.gscProperty`, `tracking.searchConsole.google`)
- **For:** indexing, search queries, sitemap. No tag in the container. Independent of the analytics choice; recommend it always.
- **ID:** `sc-domain:<domain>` for a domain property (recommended; DNS TXT is the only way to verify it). Keep the TXT record forever.
- **Also:** submit `/sitemap.xml`; import the site into Bing Webmaster Tools from GSC (My Sites → Import).
- Source: https://support.google.com/webmasters/answer/9008080

## Ads platforms

### Google Ads — key `google-ads` (aliases `ads`, `adwords`)
- **For:** measuring leads from Google ads; remarketing.
- **ID:** `AW-` + digits (the Conversion ID). Fields: `leadLabel`, `contactLabel` (conversion labels), `remarketing` (default true).
- **Where:** Google Ads → Goals → Conversions → a **website** action set up "manually with Google Tag Manager" → Tag setup shows Conversion ID and Label. Auto-created actions have no label.
- **Template:** built-in: Google tag (`googtag`), Conversion Linker (`gclidw`), Conversion Tracking (`awct`), Remarketing (`sp`).
- **Events:** `generate_lead` → lead conversion; `contact_click` → contact conversion (if `contactLabel`).
- **Consent:** built in. Conversions need `ad_storage`; remarketing needs `ad_user_data` and `ad_personalization`.
- Count each lead once: the `awct` tag **or** a GA4 key event imported into Ads as primary, not both.
- **Without GA4** this tag is the only conversion signal for Ads bidding; keep it whenever the site runs Google Ads.
- Source: https://support.google.com/tagmanager/answer/6105160

### Meta Pixel — key `meta` (aliases `facebook`, `fb`)
- **For:** measuring and retargeting Facebook/Instagram ads.
- **ID:** numeric Pixel (dataset) ID; length unverified (usually 15–16 digits).
- **Where:** Meta Events Manager → Data sources → the pixel → Settings.
- **Prefer template:** Meta's official "Facebook Pixel" GTM template (gallery owner unverified); older community version by facebookarchive.
- **Events:** `PageView` (All Pages and `virtual_page_view`), `Lead` on `generate_lead`, `Contact` on `contact_click` (`Contact` name unverified).
- **Route changes:** the base code sets `fbq.disablePushState = true` so the pixel's own history tracking does not double the Page View tag (unverified on an official page; check Pixel Helper).
- **Consent:** `ad_storage`, `ad_user_data`, `ad_personalization`.
- Server-side Conversions API is out of scope for the generated container.
- Source: https://developers.facebook.com/documentation/ads-commerce/gateway-products/signals-gateway/pixel-setup-google-tag-manager

### LinkedIn Insight Tag — key `linkedin`
- **For:** LinkedIn ad conversions, retargeting, visitor demographics.
- **ID:** numeric Partner ID (not the snippet). Field `leadConversionId`: numeric conversion ID for the lead event.
- **Where:** Campaign Manager → Signals manager / Insight Tag. Conversion IDs: Campaign Manager → Conversions → the conversion (event-specific).
- **Prefer template:** "LinkedIn InsightTag 2.0" by linkedin.
- **Events:** base on All Pages; lead via `lintrk('track', {conversion_id})` on `generate_lead`, only when `leadConversionId` is set.
- **Route changes:** no documented page-view call found (unverified); URL-based audiences may see only the landing page.
- **Consent:** `ad_storage`.
- Source: https://www.linkedin.com/help/lms/answer/65628

### Microsoft Advertising UET — key `microsoft-ads` (aliases `uet`, `bing`)
- **For:** Microsoft (Bing) ads conversions and remarketing.
- **ID:** numeric UET tag ID.
- **Where:** Microsoft Advertising → Tools → UET tag.
- **Prefer template:** not confirmed. If the gallery has a "Microsoft Advertising Universal Event Tracking" template from Microsoft, use it; otherwise keep the Custom HTML tag (checked 2026-12).
- **Events:** `pageLoad` (All Pages; `enableAutoSpaTracking: true` covers route changes, so no `- Page View` tag); `submit_lead_form` on `generate_lead`, `contact` on `contact_click` (event names unverified; must match the goal set up in Microsoft Ads).
- **Consent:** `ad_storage` (UET Consent Mode uses only this; required for EEA/UK/CH since 2025-05-05).
- Source: https://about.ads.microsoft.com/en/blog/post/march-2025/providing-user-consent-signals-on-your-microsoft-campaigns-by-may-5-2025

### TikTok Pixel — key `tiktok`
- **For:** TikTok ad conversions.
- **ID:** alphanumeric Pixel ID (format unverified).
- **Where:** TikTok Events Manager → Data sources → the pixel.
- **Prefer:** TikTok's GTM partner integration (Events Manager → pixel → Settings → Partner Platform → Google Tag Manager), or the gallery "TikTok Pixel" template (owner unverified).
- **Events:** `page` (All Pages and `virtual_page_view`), `SubmitForm` on `generate_lead`, `Contact` on `contact_click` (names unverified).
- **Consent:** `ad_storage`, `ad_user_data`, `ad_personalization`.
- Source: https://ads.tiktok.com/help/article/get-started-google-tag-manager

### Pinterest Tag — key `pinterest`
- **For:** Pinterest ad conversions.
- **ID:** numeric Tag ID (13 digits per a secondary source).
- **Where:** Pinterest Ads → Conversions.
- **Prefer template:** "Pinterest Tag" (search "Pinterest" in Tag Configuration).
- **Events:** `page` (All Pages and `virtual_page_view`), `lead` on `generate_lead` (lead event unverified).
- **Consent:** `ad_storage`, `ad_user_data`, `ad_personalization`.
- Source: https://help.pinterest.com/en/node/1261

### Reddit Pixel — key `reddit`
- **For:** Reddit ad conversions.
- **ID:** Pixel ID (format unverified).
- **Where:** Reddit Ads → Events Manager.
- **Prefer template:** "Reddit Pixel" (official, github.com/reddit/reddit-gtm-template). Do not also use Reddit's Events Manager GTM flow; events would double.
- **Events:** `PageVisit` (All Pages and `virtual_page_view`), `Lead` on `generate_lead`.
- **Consent:** `ad_storage`, `ad_user_data`, `ad_personalization`.
- Source: https://github.com/reddit/reddit-gtm-template

### X (Twitter) Pixel — key `x` (alias `twitter`)
- **For:** X ad conversions.
- **ID:** Pixel ID (format unverified). Field `leadEventId`: the event ID, `tw-<pixel>-<event>` (format unverified).
- **Where:** X Ads Manager → Tools → Events Manager.
- **Prefer template:** "Twitter Base Pixel" + one "Twitter Event Pixel" per conversion (owner unverified).
- **Events:** base config on All Pages; lead event on `generate_lead`, only when `leadEventId` is set. No route-change call found (unverified).
- **Consent:** `ad_storage`, `ad_user_data`, `ad_personalization`.
- Source (secondary): https://docs.getelevar.com/docs/how-to-implement-twitter-pixelweb-tracking-via-google-tag-manager

### Snap Pixel — key `snap` (alias `snapchat`)
- **For:** Snapchat ad conversions.
- **ID:** Pixel ID (UUID-like, unverified).
- **Where:** Snap Ads Manager → Events Manager.
- **Prefer template:** "Snap Pixel" (publisher unverified).
- **Events:** `PAGE_VIEW` (All Pages and `virtual_page_view`), `SIGN_UP` on `generate_lead` (lead mapping unverified).
- **Consent:** `ad_storage`, `ad_user_data`, `ad_personalization`.

## Analytics and other

### Microsoft Clarity — key `clarity`
- **For:** free session recordings and heatmaps.
- **ID:** Project ID, from the URL `clarity.microsoft.com/projects/view/<id>/`.
- **Prefer template:** "Microsoft Clarity - Official", or Clarity → Settings → Setup → Google Tag Manager (publishes into the container). One tag per Clarity project.
- **Events:** All Pages. Records route changes itself.
- **Consent:** `analytics_storage`. Since 31 Oct 2025 Clarity enforces a consent signal for EEA/UK/CH visits ([Consent Mode](https://learn.microsoft.com/en-us/clarity/setup-and-installation/consent-mode), checked 2026-12).
- Source: https://learn.microsoft.com/en-us/clarity/third-party-integrations/google-tag-manager

### Hotjar — key `hotjar`
- **For:** session recordings, heatmaps, surveys.
- **ID:** numeric Site ID.
- **Where:** Hotjar → Settings → Sites & Organizations.
- **Prefer template:** the "Hotjar Tracking Code" tag type, or Hotjar's own GTM integration.
- **Events:** All Pages. Said to follow URL changes itself (unverified; check a recording).
- **Consent:** `analytics_storage`. Hotjar does not collect consent itself.
- Source: https://help.hotjar.com/hc/en-us/articles/36820058585873-Install-the-Tracking-Code-with-Google-Tag-Manager

### CallRail — key `callrail`
- **For:** call tracking; swaps phone numbers per visitor source (DNI).
- **ID:** the full company-specific `swap.js` URL (`//cdn.callrail.com/companies/<id>/<hash>/12/swap.js`). Each company has its own.
- **Where:** CallRail → Integrations → Google Tag Manager (copy the snippet's `src`).
- **Template:** none; Custom HTML is CallRail's documented method.
- **Events:** All Pages (must load on every page that shows a number). Test client-side navigation; CallRail's behavior on route changes is unverified.
- **Consent:** `analytics_storage` (unverified; may be `ad_storage` depending on use — the user's counsel decides).
- Source: https://support.callrail.com/hc/en-us/articles/5712136719757

### HubSpot tracking code — key `hubspot`
- **For:** HubSpot contact tracking and analytics.
- **ID:** numeric Hub ID. Loader `//js.hs-scripts.com/<HubID>.js` (verified).
- **Where:** HubSpot → Settings → Tracking & Analytics → Tracking code.
- **Template:** none official; Custom HTML on All Pages.
- **Events:** All Pages; `setPath` + `trackPageView` on `virtual_page_view` (HubSpot's documented single-page-app pattern). Never install two HubSpot codes. If `tracking.analytics` includes `hubspot`, this tag is required; leads go to HubSpot from the server (Forms API with `hutk`), see `analytics-providers.md`.
- **Consent:** `analytics_storage`. HubSpot has its own banner; with an external CMP, gate on the CMP.
- Source: https://knowledge.hubspot.com/reports/install-the-hubspot-tracking-code

## Not generated

- **Unknown keys** (an "Other" tag from interview D with no key above): the script warns, emits nothing, and lists it under "Set up by hand" in the README with the method (gallery template or Custom HTML, consent checks, `CE - virtual_page_view` if it needs route changes). Record it in the client's CLAUDE.md Analytics section so it is not forgotten at cutover.
- **Direct providers** (`plausible`, `fathom`, `matomo`, `posthog`, `vercel-analytics`): accepted as `tracking.tags` keys for their IDs, never put in the container, listed in the README under "Loaded by site code".
- **Consent defaults**: never a Custom HTML `gtag('consent','default')` tag (Google does not guarantee its order; templates use the consent APIs). The script refuses to write one.

## Consent modes and CMPs

| Mode | When | Defaults come from | Container |
|---|---|---|---|
| `us-only` | US audience only; no EEA/UK/CH ads or meaningful traffic | `ConsentHead.tsx`: all four types *granted* (or the CMP template, if it runs in GTM) | Non-Google tags still require consent, so a CMP can be added later without tag edits |
| `consent-mode-v2` | Any EEA/UK/CH audience | `ConsentHead.tsx`: *denied* for EEA/UK/CH, *granted* elsewhere; or the CMP's GTM template | The CMP updates consent; tags wait. Never pick or invent a CMP |

`tracking.cmp.provider` decides how the CMP loads:
- **GTM template** (Termly, CookieYes, Cookiebot, Usercentrics, Osano, iubenda), when `tagManager` is `gtm` and no provider is loaded by the site code: the CMP's gallery template on **Consent Initialization – All Pages** sets the defaults; `ConsentHead` sets none (`CMP_VIA_GTM = true`). Gallery names, from Google's CMP pages and the vendors (checked 2026-12): "Termly Consent Management Platform"; "CookieYes CMP" by cookieyeshq; "Osano Consent Manager"; "iubenda Privacy Controls and Cookie Solution". Cookiebot ("Cookiebot CMP") and Usercentrics names are unverified.
- **Script tag** in the root layout (OneTrust, Enzuzo, other; or any CMP when site code must read consent; always with `tagManager: none`): order is consent defaults → CMP script → GTM.
- **WP-only plugins** (Complianz and similar, `tracking.cmp.detectedFromWp`): stop working at cutover; replace with a SaaS CMP, move policy text into Sanity, and expect visitors to see the banner again.

Google lists CMPs with GTM integrations: https://support.google.com/tagmanager/answer/10718549. Consent Mode v2: https://support.google.com/tagmanager/answer/13695607. "Google-certified" matters for publishers serving Google ads in the EEA/UK/CH (https://support.google.com/admanager/answer/13554116); for an advertiser site it is a sensible default, not a requirement.

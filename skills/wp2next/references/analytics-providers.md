# Analytics providers

Per-provider setup for `tracking.analytics`: how each tool loads in a Next.js App Router site, how it counts client-side page changes, how `track()` maps `generate_lead` and `contact_click`, how it handles consent, whether it links to Search Console, and what Google Ads needs when GA4 is not used.

The code skeleton these blocks plug into (`lib/analytics.ts`, `ConsentHead.tsx`, `AnalyticsListener.tsx`, `Analytics.tsx`, `DirectProviders.tsx`) is in `references/analytics.md`. Facts checked 2026-12 against the linked pages. **UNVERIFIED** marks anything not confirmed on an official page: say so to the user and compare with the vendor's current docs before shipping. Nothing here is legal advice.

## Which tools go where

| `tracking.analytics` | With `tagManager: gtm` | With `tagManager: none` | Sets cookies | Search Console in the tool | Ads conversions without GA4 |
|---|---|---|---|---|---|
| `ga4` (Recommended) | GTM container (generated) | gtag.js in `DirectProviders` | Yes | Yes (GA4 → Product links) | n/a: GA4 key events import into Ads |
| `hubspot` | GTM container (Custom HTML, generated) | script in `DirectProviders` | Yes | UNVERIFIED (HubSpot SEO tools) | HubSpot ad conversion sync (paid) or the Google Ads tag |
| `plausible` | site code (`DirectProviders`) | site code | No | Yes | Google Ads tag needed |
| `fathom` | site code | site code | No | Yes | Google Ads tag needed |
| `matomo` | site code | site code | Optional (`disableCookies`) | Paid plugin on-premise; included in Cloud | Advertising Conversion Export (paid on-premise) or the Google Ads tag |
| `posthog` | site code | site code | Optional (`cookieless_mode`) | Not documented (UNVERIFIED) | Google Ads tag needed |
| `vercel-analytics` | site code | site code | No (Vercel's claim, UNVERIFIED) | No | Google Ads tag needed |
| Clarity (add-on, `tracking.tags.clarity`) | GTM container (generated) | script in `DirectProviders` | Yes, after consent | n/a | n/a |

Why Plausible, Fathom, Matomo, PostHog and Vercel Analytics stay in site code even with GTM: each has a first-party script or package, follows route changes itself or through `pageview()`, and receives events from `track()` directly. Putting them in GTM as well would count everything twice.

Source for the comparison: [Plausible pricing](https://plausible.io/#pricing), [Fathom pricing](https://usefathom.com/pricing), [Matomo pricing](https://matomo.org/pricing/), [PostHog pricing](https://posthog.com/pricing), [Vercel Analytics limits](https://vercel.com/docs/analytics/limits-and-pricing), [HubSpot ads sync](https://knowledge.hubspot.com/ads/create-and-sync-ad-conversion-events-with-your-google-ads-account) (all checked 2026-12).

**How to recommend:**
- Runs or plans Google Ads → `ga4` + `gtm` (Recommended). GA4 key events feed Ads bidding and Search Console links natively.
- CRM is the source of truth → `hubspot` (often with `ga4`). Ads sync needs Marketing Hub Starter or above.
- Mostly EU/UK visitors, no paid Google traffic, wants a simple dashboard → `plausible` or `fathom`.
- Wants GA4-like depth, data ownership or self-hosting → `matomo`.
- Also wants funnels, session replay and product analytics → `posthog`.
- Already on Vercel Pro and only needs traffic counts → `vercel-analytics` (Hobby has no custom events; UTMs need the Web Analytics Plus add-on).
- Common hybrid: `["ga4", "plausible"]` with GTM for Ads, plus HubSpot Forms API for lead attribution.

## Rules for every provider

- **Production only.** Every block below sits inside `Analytics` / `DirectProviders`, which render only when `analyticsEnabled()` (production build, `NEXT_PUBLIC_DISABLE_ANALYTICS` unset).
- **Consent first.** `ConsentHead` sets Google Consent Mode defaults before anything loads. Google tags (GA4, Ads) read Consent Mode themselves. Every other provider is rendered only after `readConsent()` reports the right category: `analytics` for analytics tools, `ads` for ad tags. Cookieless tools may load before consent only when `COOKIELESS_WITHOUT_CONSENT` is true (the client's decision: cookieless does not automatically mean consent-free in the EU; [Matomo FAQ](https://matomo.org/faq/new-to-piwik/how-do-i-use-matomo-analytics-without-consent-or-cookie-banner/), checked 2026-12).
- **IDs are public**, stored in `wp2next.json` → `tracking.tags.<provider>` and copied into `IDS` in `lib/analytics.ts`. API keys and personal tokens are secrets: never in the repo or the browser.
- **Events.** `track("generate_lead", …)` after the server confirms a form; `track("contact_click", …)` from the click listener. Never send the visitor's name, email or phone.
- **Route changes.** `AnalyticsListener` calls `pageview()` on every client-side page change after the first. Add a call there only for providers that do not follow history themselves, or page views double.
- **Search Console is separate.** Verify the domain property by DNS TXT and submit `/sitemap.xml` whatever the analytics choice; import into Bing Webmaster Tools from Search Console.

## GA4 (`ga4`)

- **IDs:** `tracking.ga4` (`G-…`).
- **With GTM:** nothing in code; the generated container holds the Google tag and events.
- **Direct install (`tagManager: none`):** the standard gtag.js loader; it also carries the Google Ads tag when one is configured.
  ```tsx
  {(has("ga4") || has("google-ads")) && (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${IDS.ga4 || IDS.googleAds}`} strategy="afterInteractive" />
      <Script id="gtag-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());` +
          (IDS.ga4 ? `gtag('config','${IDS.ga4}');` : "") +
          (IDS.googleAds ? `gtag('config','${IDS.googleAds}');` : "")}
      </Script>
    </>
  )}
  ```
  Load it regardless of `readConsent()`: Google tags honor the Consent Mode defaults set by `ConsentHead`. `@next/third-parties/google` also offers `GoogleAnalytics` / `GoogleTagManager` components; the package is marked experimental ([Next.js docs](https://nextjs.org/docs/app/guides/third-party-libraries), checked 2026-12).
- **Route changes:** keep GA4 → Data streams → Enhanced measurement → "Page changes based on browser history events" on. Do not send manual `page_view` events.
- **track():** `gtag('event', 'generate_lead', params)`, `gtag('event', 'contact_click', params)`. Mark `generate_lead` as a key event ([recommended events](https://support.google.com/analytics/answer/9267735)).
- **Consent:** Consent Mode v2 (`gtag('consent', 'default' | 'update', …)`), set by `ConsentHead` and the CMP ([Consent Mode](https://support.google.com/tagmanager/answer/13695607), checked 2026-12).
- **Search Console:** Admin → Product links → Search Console links; publish the Search Console collection in Reports → Library.
- **Ads:** link GA4 to Ads and import key events, **or** use the Ads conversion tag as primary; not both.

## Google Ads tag (`tracking.tags.google-ads`), needed whenever GA4 is absent

Not an analytics tool, but if the site runs Google Ads and `analytics` does not include `ga4`, this tag is the only conversion signal for bidding.

- **IDs:** `id` (`AW-…`), `leadLabel`, `contactLabel` from Google Ads → Goals → Conversions → a website action set up manually → Tag setup.
- **With GTM:** generated (Google tag, Conversion Linker, `awct` conversions, remarketing).
- **Direct:** loaded by the gtag block above; `track()` sends `gtag('event', 'conversion', { send_to: 'AW-…/<label>' })`. This is the standard gtag conversion call; compare with the snippet Google Ads shows under Tag setup (UNVERIFIED this pass).
- **Alternatives:** enhanced conversions for leads or offline import ([Google help](https://support.google.com/google-ads/answer/11347292), checked 2026-12); HubSpot's ad conversion sync (below).

## HubSpot (`hubspot`)

- **IDs:** `tracking.tags.hubspot.id` = Hub ID (HubSpot → Settings → Tracking & Analytics → Tracking code). The loader URL `js.hs-scripts.com/<HubID>.js` is HubSpot's ([KB](https://knowledge.hubspot.com/reports/install-the-hubspot-tracking-code), checked 2026-12).
- **With GTM:** generated as Custom HTML on All Pages, plus a `- Page View` tag on `virtual_page_view`.
- **Direct install** (the exact `next/script` form is UNVERIFIED; HubSpot documents pasting the embed before `</body>`):
  ```tsx
  {has("hubspot") && consent.analytics && (
    <Script id="hs-script-loader" src={`https://js.hs-scripts.com/${IDS.hubspot}.js`} strategy="afterInteractive" async defer />
  )}
  ```
  With an external CMP, set `window.disableHubSpotCookieBanner = true` before this loads so HubSpot does not show a second banner.
- **Route changes:** `pageview()` pushes `_hsq.push(['setPath', path]); _hsq.push(['trackPageView'])` ([tracking code API](https://developers.hubspot.com/docs/api/events/tracking-code), checked 2026-12).
- **track():**
  - `generate_lead`: post the form to HubSpot **from the server** (Forms API `submissions/v3/integration/submit/{portalId}/{formGuid}` with `context.hutk` = the `hubspotutk` cookie and `pageUri`) ([docs](https://developers.hubspot.com/docs/api-reference/legacy/marketing/forms/v3-legacy/submit-data-unauthenticated), checked 2026-12). HubSpot's automatic capture of non-HubSpot forms does not work with client-side navigation ([KB](https://knowledge.hubspot.com/forms-user-guide-v2/how-to-replace-an-existing-form-with-a-hubspot-form-on-your-external-website)). The forms adapters do this (`references/forms.md`, `apps/web/src/lib/forms/hubspot.ts`): add `hubspot` to `forms.destinations` after `resend` (`["resend","hubspot"]`: the email is the safety net, the HubSpot copy is logged and reported if it fails; HubSpot alone works too, but then a HubSpot failure returns 502 so the visitor retries). Secret: `HUBSPOT_SK` (a HubSpot service key; the portal ID is read from it). Form GUIDs are public IDs in `wp2next.json` `forms.hubspot.forms` (`{formType: "<GUID>"}`, or `{"mode": "crm"}` for a CRM upsert without a form; find a GUID under HubSpot → Marketing → Forms → the form, in its URL or embed code). Create the HubSpot form first with the same fields (`firstname`, `lastname`, `email`, `phone`, `message`; map extra fields in `HUBSPOT_FIELDS`). The form still posts to `/api/contact`; nothing loads HubSpot's form embed. `hutk` is sent only when the visitor accepted HubSpot's cookies, so leads from visitors who declined still arrive, unattributed. Account and key setup: `docs/guides/forms-and-crm.md`. EU-hosted HubSpot accounts may need a different API host (`HUBSPOT_FORMS_HOST`; UNVERIFIED).
  - `contact_click`: `_hsq.push(['trackCustomBehavioralEvent', { name: '<internal event name>', properties: {...} }])` exists, but the plan it needs (reportedly Marketing Hub Enterprise) is UNVERIFIED. Default: not sent.
- **Consent:** sets `__hstc`, `hubspotutk`, `__hssc`, `__hssrc`; not cookieless ([cookies](https://knowledge.hubspot.com/privacy-and-consent/what-cookies-does-hubspot-set-in-a-visitor-s-browser)). APIs: `_hsp.push(['addPrivacyConsentListener', cb])`, `_hsp.push(['revokeCookieConsent'])`, `_hsq.push(['doNotTrack'])` ([cookie banner API](https://developers.hubspot.com/docs/api/events/cookie-banner), checked 2026-12). Load only after `consent.analytics`.
- **Search Console:** a GSC integration in HubSpot SEO tools is UNVERIFIED.
- **Ads:** HubSpot ad conversion sync: up to 5 events on Marketing Hub Starter, 50 on Pro, 100 on Enterprise; not through MCC-managed accounts ([KB](https://knowledge.hubspot.com/ads/create-and-sync-ad-conversion-events-with-your-google-ads-account), checked 2026-12). Otherwise keep the Google Ads tag.

## Plausible (`plausible`)

- **IDs:** `tracking.tags.plausible.id` = the per-site script name `pa-XXXXXXXX` from Site settings → General → Site installation. Since October 2025 each site gets its own script plus a `plausible.init()` call ([update guide](https://plausible.io/docs/script-update-guide), checked 2026-12).
- **Install** (copy the exact snippet from Plausible's site settings; the shape below is UNVERIFIED):
  ```tsx
  {has("plausible") && cookieless && (
    <>
      <Script src={`https://plausible.io/js/${IDS.plausibleScript}.js`} strategy="afterInteractive" />
      <Script id="plausible-init" strategy="afterInteractive">
        {`window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)};plausible.init=plausible.init||function(i){plausible.o=i||{}};plausible.init();`}
      </Script>
    </>
  )}
  ```
  Form-submission, outbound-link and file-download tracking are toggles in the script settings ([extensions](https://plausible.io/docs/script-extensions)); leave automatic form tracking off, since `generate_lead` is sent on confirmed success only.
- **Route changes:** the script follows history-based navigation by itself (UNVERIFIED this pass). Check the realtime view after clicking through; do not add a `pageview()` call unless pages are missed.
- **track():** `plausible('Lead', { props })`, `plausible('Contact Click', { props })` ([custom events](https://plausible.io/docs/custom-event-goals), checked 2026-12). Create goals named `Lead` and `Contact Click` in the dashboard, or they do not show.
- **Consent:** cookieless; no consent API. Gate by not loading (`cookieless` flag).
- **Search Console:** yes, under Sources → Google, 24–36 h delay ([docs](https://plausible.io/docs/google-search-console-integration)).
- **Ads:** cannot send conversions to Google Ads. Keep the Google Ads tag.
- **Price:** Starter $9/month for 10k pageviews; Community Edition self-hosted (checked 2026-12, [pricing](https://plausible.io/#pricing)).

## Fathom (`fathom`)

- **IDs:** `tracking.tags.fathom.id` = site ID.
- **Install** ([embed docs](https://usefathom.com/docs/script/embed), checked 2026-12):
  ```tsx
  {has("fathom") && cookieless && (
    <Script src="https://cdn.usefathom.com/script.js" data-site={IDS.fathom} strategy="afterInteractive" />
  )}
  ```
- **Route changes:** the script is said to follow client-side navigation (UNVERIFIED). If pages are missed, add `window.fathom?.trackPageview?.()` in `pageview()` (method name UNVERIFIED).
- **track():** `fathom.trackEvent('lead')`, `fathom.trackEvent('contact click')`; `_value` is in cents ([events](https://usefathom.com/docs/events/overview)). `trackGoal` is deprecated for new events.
- **Consent:** cookie-free on every plan. Gate by not loading.
- **Search Console:** included on every plan ([docs](https://usefathom.com/docs/features/google-search-console)).
- **Ads:** no Google Ads export. Keep the Google Ads tag.
- **Price:** $15/month for 100k pageviews; 7-day trial needs a card (checked 2026-12, [pricing](https://usefathom.com/pricing)).

## Matomo (`matomo`)

- **IDs:** `tracking.tags.matomo` = `{ "url": "https://<name>.matomo.cloud/", "id": "<siteId>" }`.
- **Install:** the standard `_paq` snippet (copy it from Matomo → Administration → Websites → Tracking code; this shape is UNVERIFIED):
  ```tsx
  {has("matomo") && (consent.analytics || COOKIELESS_WITHOUT_CONSENT) && (
    <Script id="matomo" strategy="afterInteractive">
      {`var _paq=window._paq=window._paq||[];` +
        (consent.analytics ? "" : `_paq.push(['disableCookies']);`) +
        `_paq.push(['trackPageView']);_paq.push(['enableLinkTracking']);` +
        `(function(){var u='${IDS.matomoUrl}';_paq.push(['setTrackerUrl',u+'matomo.php']);_paq.push(['setSiteId','${IDS.matomoSiteId}']);` +
        `var d=document,g=d.createElement('script'),s=d.getElementsByTagName('script')[0];g.async=true;g.src=u+'matomo.js';s.parentNode.insertBefore(g,s);})();`}
    </Script>
  )}
  ```
  Matomo Cloud may serve `matomo.js` from a CDN host; use the URL its snippet shows.
- **Route changes:** `pageview()` pushes `setCustomUrl`, `setDocumentTitle`, `trackPageView` (pattern UNVERIFIED).
- **track():** `_paq.push(['trackEvent', 'Lead', 'generate_lead', form_type])`; or `_paq.push(['trackGoal', <goalId>])` ([JS guide](https://developer.matomo.org/guides/tracking-javascript-guide), checked 2026-12).
- **Consent:** `requireConsent` / `setConsentGiven`, or `requireCookieConsent` / `setCookieConsentGiven`; `disableCookies` for cookieless ([consent guide](https://developer.matomo.org/guides/tracking-consent)). Cookieless tracking may still need consent in strict EU regimes.
- **Search Console:** "Search Engine Keywords Performance": paid on-premise, included in Cloud.
- **Ads:** "Advertising Conversion Export": paid on-premise, included in Cloud ([pricing](https://matomo.org/pricing/), checked 2026-12). Otherwise the Google Ads tag.
- **Price:** Cloud from €29/month for 50k hits; On-Premise Community free (checked 2026-12).

## PostHog (`posthog`)

- **IDs:** project token (`phc_…`, public) and host, as `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` and `NEXT_PUBLIC_POSTHOG_HOST` in Vercel env; mirror them in `tracking.tags.posthog = { "id": "phc_…", "host": "https://us.i.posthog.com" }`. Personal API keys are secrets: never in the browser.
- **Install** ([Next.js docs](https://posthog.com/docs/libraries/next-js), checked 2026-12): `pnpm add posthog-js`, then `instrumentation-client.ts`:
  ```ts
  import posthog from "posthog-js";
  import { analyticsEnabled, CONSENT_MODE } from "@/lib/analytics";

  if (analyticsEnabled()) {
    posthog.init(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN!, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
      defaults: "<the date PostHog's Next.js docs show>",
      cookieless_mode: CONSENT_MODE === "us-only" ? undefined : "on_reject",
    });
  }
  ```
  PostHog recommends a reverse proxy to reduce ad-blocker losses.
- **Route changes:** with a current `defaults` value PostHog captures page views on history changes (UNVERIFIED this pass); check Live events after clicking through. No `pageview()` call.
- **track():** `posthog.capture('generate_lead', params)`, `posthog.capture('contact_click', params)`.
- **Consent:** `cookieless_mode: 'always'` (never stores) or `'on_reject'` (captures nothing until the visitor chooses) ([privacy docs](https://posthog.com/docs/privacy/data-collection), checked 2026-12). Connecting the CMP's choice to PostHog (`posthog.opt_in_capturing()` / `opt_out_capturing()`) is UNVERIFIED for the `on_reject` mode; test both choices.
- **Search Console:** not documented (UNVERIFIED).
- **Ads:** syncs ad cost and clicks from Google, Meta, LinkedIn and Bing for reporting, but sends no conversions to Ads ([web analytics docs](https://posthog.com/docs/web-analytics)). Keep the Google Ads tag.
- **Price:** 1M events and 5k replays free each month; on the free plan events over the limit are dropped (checked 2026-12, [pricing](https://posthog.com/pricing)).

## Vercel Web Analytics (`vercel-analytics`)

- **IDs:** none. Enable Web Analytics on the Vercel project.
- **Install:** `pnpm add @vercel/analytics`, then in `DirectProviders` (import path UNVERIFIED; compare with Vercel's quickstart):
  ```tsx
  import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
  // …
  {has("vercel-analytics") && cookieless && <VercelAnalytics />}
  ```
- **Route changes:** handled by the component.
- **track():** `track('generate_lead', { form_type, form_location })` from `@vercel/analytics`; server side, `track` from `@vercel/analytics/server`. Flat values only, 255 characters each; with Deployment Protection on, server-side `track()` needs the automation bypass secret ([custom events](https://vercel.com/docs/analytics/custom-events), checked 2026-12).
- **Plans** (checked 2026-12, [limits and pricing](https://vercel.com/docs/analytics/limits-and-pricing)): Hobby 50k events/month and **no custom events**; Pro $0.03 per 1k events, custom events with 2 properties; UTM parameters only with Web Analytics Plus ($10/month per team) or Enterprise. On Hobby, `track()` calls do nothing useful.
- **Consent:** cookieless per Vercel (UNVERIFIED this pass).
- **Search Console:** none. **Ads:** none; keep the Google Ads tag.

## Microsoft Clarity (add-on, `tracking.tags.clarity`)

Heatmaps and session recordings, never the main analytics tool.

- **IDs:** Project ID from `clarity.microsoft.com/projects/view/<id>/`.
- **With GTM:** generated (Custom HTML, `analytics_storage` consent check).
- **Direct install:** the base snippet from `references/gtm-container.py` (`VENDORS["clarity"]["html"]`) in a `<Script id="clarity" strategy="lazyOnload">`, rendered when `consent.analytics`.
- **Route changes:** records the session, including route changes.
- **Consent:** since 31 Oct 2025 Clarity enforces a consent signal for EEA, UK and CH visits and otherwise runs without cookies. Send consent with `window.clarity('consentv2', { ad_Storage: 'granted', analytics_Storage: 'granted' })` ([Consent Mode](https://learn.microsoft.com/en-us/clarity/setup-and-installation/consent-mode), [consentv2 API](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2), checked 2026-12).
- **track():** `clarity('event', 'generate_lead')` is UNVERIFIED; it only tags recordings.

## Not covered

Simple Analytics, Cloudflare Web Analytics and Adobe Analytics are not offered in the interview. If a user insists, record it as "other" in CLAUDE.md, install it by hand from the vendor's docs, and add a branch to `track()` yourself.

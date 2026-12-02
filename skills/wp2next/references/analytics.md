# Analytics pattern: tag manager, analytics providers, consent, Search Console

The tracking stack is **proposed, then confirmed** in the migrate interview (group D), never assumed. The answers live in `wp2next.json` → `tracking`:

| Key | Values | Meaning |
|---|---|---|
| `tracking.analytics` | `ga4` (Recommended), `hubspot`, `plausible`, `fathom`, `matomo`, `posthog`, `vercel-analytics`, `none`; an array for hybrids, e.g. `["ga4","plausible"]` | Which analytics tool(s) the site reports to |
| `tracking.tagManager` | `gtm` (Recommended when GA4 or any marketing tag is used), `none` | `gtm`: the code loads Google Tag Manager and the container loads Google and vendor tags. `none`: the code loads each provider directly |
| `tracking.searchConsole` | `{ "google": true, "bing": true }` | Search Console is independent of analytics; recommend it always |
| `tracking.cmp` | `{ "provider": "termly\|cookieyes\|cookiebot\|usercentrics\|onetrust\|osano\|iubenda\|enzuzo\|other\|none", "id": "", "googleCertified": false, "detectedFromWp": "" }` | Consent management platform (banner) |
| `tracking.consent` | `us-only`, `consent-mode-v2` (`cmp` is read as `consent-mode-v2`) | Consent defaults |
| `tracking.gtm`, `tracking.ga4`, `tracking.gscProperty`, `tracking.tags`, `tracking.leadParams` | IDs and options | Collected in phase 5 |

Provider-by-provider install, events, consent and Search Console: `references/analytics-providers.md`. Tag keys, ID formats and where to find each ID: `references/tracking.md`.

Rules:
- **One loader per tool.** If the site loads GTM **and** a direct gtag or pixel for the same tool, every event counts twice.
- **With `tagManager: gtm`**, GA4, Google Ads, HubSpot, Clarity and every ad pixel live inside the container. The code loads only GTM, plus any provider that is not a GTM tag here (Plausible, Fathom, Matomo, PostHog, Vercel Analytics: see `analytics-providers.md` → "Which tools go where").
- **With `tagManager: none`**, `Analytics.tsx` loads each chosen provider directly. Ad pixels other than the Google Ads tag are not supported without GTM; recommend `gtm` as soon as one is chosen.
- **The code fires three named events**: `generate_lead`, `contact_click`, and (on each client-side route change) `virtual_page_view`. `track()` and `pageview()` in `lib/analytics.ts` fan them out to every configured provider.
- **No GA4 means Google Ads still needs its own tag.** If the site runs Google Ads, keep `tracking.tags.google-ads` (through GTM or the direct gtag loader), or smart bidding loses its conversion signal.
- The GTM container and its checklist are **generated** (`wp2next tracking`, i.e. `references/commands/tracking.md`). Never hand-write either.

## Inputs

Collect IDs in phase 5 (the interview only decides *which* tools). Example of a hybrid site:

```json
"tracking": {
  "analytics": ["ga4", "plausible"],
  "tagManager": "gtm",
  "searchConsole": { "google": true, "bing": true },
  "gtm": "GTM-XXXXXXX",
  "ga4": "G-XXXXXXXXXX",
  "gscProperty": "sc-domain:example.com",
  "consent": "consent-mode-v2",
  "cmp": { "provider": "cookieyes", "id": "<website key>", "googleCertified": true, "detectedFromWp": "complianz-gdpr" },
  "leadParams": ["form_subject", "form_type", "form_location"],
  "tags": {
    "google-ads": { "id": "AW-123456789", "leadLabel": "AbCdEf123" },
    "meta": { "id": "123456789012345" },
    "plausible": { "id": "pa-XXXXXXXX" }
  }
}
```

| Input | Example | Notes |
|---|---|---|
| GTM container ID | `GTM-XXXXXXX` | When `tagManager` is `gtm`. The user creates the container (Web) first. |
| GA4 measurement ID | `G-XXXXXXXXXX` | When `analytics` includes `ga4`. GA4 → Admin → Data streams → web stream. |
| Other provider IDs | `tracking.tags.<provider>` | Fields per provider in `analytics-providers.md`. Public IDs only, never API keys. |
| Search Console | `sc-domain:example.com` | Domain property, verified by DNS TXT. Set up at launch (phase 11). |
| Consent + CMP | `consent-mode-v2`, `cookieyes` | From interview D. Detected WP plugins are suggestions; WP-only CMPs (Complianz and similar) must be replaced. |
| Google Ads tag + labels | `AW-…`, label | Optional. Take them from the phase-1 inventory if WP loaded them (`gtag_report_conversion`, `send_to`). |

A tag or provider chosen but with no ID yet may stay as `{}` or `{"id": ""}`: the generator skips it and lists it under "Still to do". Old WP tracking (UA-…, pixels, Hotjar, call tracking) is carried over **only** if the user chose it in interview D. Record every dropped tag as a departure in the client's CLAUDE.md, e.g. "Hotjar not carried over (decision YYYY-MM-DD)".

## Code (apps/web)

Five files (`lib/analytics.ts` and four in `components/chrome/`), created in `migrate` phase 5. Copy them, fill the constants from `wp2next.json`, and **delete every provider branch and import the site does not use** (an import of an uninstalled package breaks the build).

### `src/lib/analytics.ts`: config, consent, fan-out

```ts
import { track as vercelTrack } from "@vercel/analytics"; // only if "vercel-analytics" is used
import posthog from "posthog-js"; // only if "posthog" is used

type Params = Record<string, string | number | boolean>;
export type Provider =
  | "gtm" | "ga4" | "google-ads" | "hubspot" | "plausible" | "fathom"
  | "matomo" | "posthog" | "vercel-analytics" | "clarity";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    _hsq?: unknown[][];
    _paq?: unknown[][];
    plausible?: (event: string, opts?: { props?: Params }) => void;
    fathom?: { trackEvent: (name: string, opts?: { _value?: number }) => void };
    clarity?: (...args: unknown[]) => void;
  }
}

// ---- Mirrors wp2next.json → tracking. `wp2next tracking` (step 7) checks these. ----
export const TAG_MANAGER: "gtm" | "none" = "gtm";
/** What the code itself talks to. gtm: ["gtm", ...providers loaded directly]. none: every chosen provider. */
export const PROVIDERS: Provider[] = ["gtm"];
export const IDS = {
  gtm: "GTM-XXXXXXX",
  ga4: "",            // only used when TAG_MANAGER is "none"; with gtm, GA4 lives in the container
  googleAds: "",      // "AW-…", same rule
  adsLeadLabel: "",
  adsContactLabel: "",
  hubspot: "",        // Hub ID
  plausibleScript: "",// "pa-XXXXXXXX" from Plausible site settings
  fathom: "",         // site ID
  matomoUrl: "",      // "https://example.matomo.cloud/"
  matomoSiteId: "",
  clarity: "",
};
/** "us-only": defaults granted. "consent-mode-v2": denied for EEA/UK/CH until the CMP updates. */
export const CONSENT_MODE: "us-only" | "consent-mode-v2" = "us-only";
/** true only when the CMP runs as its GTM gallery template (then the code sets no consent defaults). */
export const CMP_VIA_GTM = false;
/** CMP loaded by script tag in the root layout (null when none, or when CMP_VIA_GTM). */
export const CMP_SCRIPT: { src: string; attrs?: Record<string, string> } | null = null;
/** Load cookieless tools (Plausible, Fathom, Vercel Analytics) before consent. Vendors say this needs no
 *  banner; that is their claim, not a legal ruling. Leave false unless the client's counsel agrees. */
export const COOKIELESS_WITHOUT_CONSENT = false;

export const analyticsEnabled = () =>
  process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_DISABLE_ANALYTICS;

// ---- Consent, as the code sees it (Google tags read Consent Mode themselves) ----
export type Consent = { analytics: boolean; ads: boolean };
/** Reads gtag('consent', 'update', …) calls the CMP made on the page. Region-scoped defaults are
 *  invisible in the browser, so consent-mode-v2 starts "denied" here until the CMP sends an update. */
export function readConsent(): Consent {
  const granted = CONSENT_MODE === "us-only";
  const s: Record<string, unknown> = {
    analytics_storage: granted ? "granted" : "denied",
    ad_storage: granted ? "granted" : "denied",
  };
  if (typeof window !== "undefined") {
    for (const e of window.dataLayer ?? []) {
      const a = e as { 0?: unknown; 1?: unknown; 2?: unknown };
      if (a && a[0] === "consent" && a[1] === "update" && typeof a[2] === "object") Object.assign(s, a[2]);
    }
  }
  return { analytics: s.analytics_storage === "granted", ads: s.ad_storage === "granted" };
}

const NAMES: Record<string, { label: string; category: string }> = {
  generate_lead: { label: "Lead", category: "Lead" },
  contact_click: { label: "Contact Click", category: "Contact" },
};

/** Send a named event to every configured provider. Safe in dev and before consent: a provider that
 *  is not loaded has no global, so its branch does nothing. Never throws. */
export function track(event: string, params: Params = {}) {
  if (typeof window === "undefined") return;
  const w = window;
  const n = NAMES[event] ?? { label: event, category: "Event" };
  for (const p of PROVIDERS) {
    try {
      switch (p) {
        case "gtm":
          (w.dataLayer ??= []).push({ event, ...params });
          break;
        case "ga4":
          w.gtag?.("event", event, params);
          break;
        case "google-ads": {
          const label = event === "generate_lead" ? IDS.adsLeadLabel : event === "contact_click" ? IDS.adsContactLabel : "";
          if (label) w.gtag?.("event", "conversion", { send_to: `${IDS.googleAds}/${label}` });
          break;
        }
        case "hubspot":
          // Leads reach HubSpot from the server: forms.destinations includes "hubspot" (lib/forms/hubspot.ts,
          // Forms API v3 + hubspotutk cookie, or CRM upsert). See analytics-providers.md → HubSpot.
          break;
        case "plausible":
          w.plausible?.(n.label, { props: params });
          break;
        case "fathom":
          w.fathom?.trackEvent(n.label.toLowerCase());
          break;
        case "matomo":
          w._paq?.push(["trackEvent", n.category, event, String(params.form_type ?? params.method ?? "")]);
          break;
        case "posthog":
          if (posthog.__loaded) posthog.capture(event, params);
          break;
        case "vercel-analytics": {
          const [k1, k2] = Object.keys(params); // Pro allows 2 properties per event
          vercelTrack(event, Object.fromEntries([k1, k2].filter(Boolean).map((k) => [k, params[k]])));
          break;
        }
        case "clarity":
          w.clarity?.("event", event); // UNVERIFIED call; harmless if Clarity ignores it
          break;
      }
    } catch {
      /* analytics must never break the page */
    }
  }
}

/** Client-side route change (not the first page). Only providers that do not follow history themselves. */
export function pageview(path: string) {
  if (typeof window === "undefined") return;
  const w = window;
  for (const p of PROVIDERS) {
    try {
      if (p === "gtm") (w.dataLayer ??= []).push({ event: "virtual_page_view", page_path: path });
      if (p === "hubspot" && w._hsq) w._hsq.push(["setPath", path], ["trackPageView"]);
      if (p === "matomo" && w._paq) w._paq.push(["setCustomUrl", path], ["setDocumentTitle", document.title], ["trackPageView"]);
      // ga4 (enhanced measurement history events), plausible, fathom, posthog, vercel-analytics and
      // clarity follow route changes themselves; see analytics-providers.md before adding calls here.
    } catch {
      /* ignore */
    }
  }
}
```

Never put the visitor's name, email or phone in a param. `posthog.__loaded` is an internal flag; if your PostHog version lacks it, guard with your own "initialized" boolean.

### `src/components/chrome/ConsentHead.tsx`: consent defaults and CMP, first

Render it in the **root** layout (`app/layout.tsx`); Next.js runs `beforeInteractive` scripts only from there. Load order (from Google's Consent Mode guidance and the CMP vendors' GTM docs): **consent defaults → CMP script → GTM**. Tag Assistant flags any cookie written before the default.

```tsx
import Script from "next/script";
import { analyticsEnabled, CMP_SCRIPT, CMP_VIA_GTM, CONSENT_MODE } from "@/lib/analytics";

// EEA + UK + Switzerland (ISO 3166-1 alpha-2)
const REGION = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU",
  "MT","NL","PL","PT","RO","SK","SI","ES","SE","IS","LI","NO","GB","CH"];
const ALL = (v: string) => `{ad_storage:'${v}',analytics_storage:'${v}',ad_user_data:'${v}',ad_personalization:'${v}'`;

export function ConsentHead() {
  if (!analyticsEnabled() || CMP_VIA_GTM) return null; // a CMP template in GTM sets the defaults instead
  const defaults =
    CONSENT_MODE === "us-only"
      ? `gtag('consent','default',${ALL("granted")}});`
      : `gtag('consent','default',${ALL("denied")},wait_for_update:500,region:${JSON.stringify(REGION)}});` +
        `gtag('consent','default',${ALL("granted")}});`;
  return (
    <>
      <Script id="consent-default" strategy="beforeInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}${defaults}`}
      </Script>
      {CMP_SCRIPT && <Script id="cmp" src={CMP_SCRIPT.src} strategy="beforeInteractive" {...CMP_SCRIPT.attrs} />}
    </>
  );
}
```

- `consent-mode-v2` sets *denied* only for the EEA, UK and CH and *granted* elsewhere (Google recommends region-scoped defaults). For "denied everywhere until the banner is answered", replace the second call with `ALL("denied")`.
- With `CMP_VIA_GTM` the CMP's gallery template on **Consent Initialization – All Pages** sets the defaults; two sets of defaults conflict, so this component renders nothing and the container has no Custom HTML consent tag. `CMP_VIA_GTM` is true only when `tagManager` is `gtm`, the CMP has a gallery template, and no provider is loaded by the site code (that code must see the CMP's `gtag('consent','update')` calls, which a sandboxed template may not make). The generated README states which case applies.
- CMP script URLs and IDs: copy them from the CMP's dashboard (detection signatures in the phase-1 inventory are hints, not facts).

### `src/components/chrome/AnalyticsListener.tsx`: clicks and route changes

```tsx
"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { pageview, track } from "@/lib/analytics";

/** tel:/mailto: clicks → contact_click; client-side route changes → pageview(). */
export function AnalyticsListener() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false; // the first page is counted by each tool's own page load
      return;
    }
    pageview(pathname + window.location.search);
  }, [pathname]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      const href = a.getAttribute("href") ?? "";
      const method = href.startsWith("tel:") ? "phone" : href.startsWith("mailto:") ? "email" : null;
      if (!method) return;
      track("contact_click", {
        method,
        contact_value: href.replace(/^(tel|mailto):/, "").split("?")[0],
        link_location: a.closest("header") ? "header" : a.closest("footer") ? "footer" : "body",
      });
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}
```

Why a dataLayer event and not GTM's History Change trigger: the import rules allow custom-event triggers only, and one code path serves GTM and direct providers alike. In the container, `CE - virtual_page_view` fires the vendor `- Page View` tags (Meta, TikTok, Pinterest, Reddit, Snap, HubSpot). GA4 does **not** use it: GA4 counts route changes through enhanced measurement's history events, so nothing counts twice. Query-string-only changes are not reported (pathname is the dependency); add `useSearchParams` inside a `<Suspense>` boundary if a site needs them.

### `src/components/chrome/Analytics.tsx`: loaders

Render once in the `(site)` layout. Loads only in production, never while `NEXT_PUBLIC_DISABLE_ANALYTICS` is set. The listener always mounts so `window.dataLayer` can be checked locally. It also renders `<meta name="wp2next-analytics" content="on|off">`; the `compliance` scan reads it and raises a high finding when it scans a build with tracking off (the pre-launch gate must run with tracking on).

```tsx
import Script from "next/script";
import { analyticsEnabled, IDS, TAG_MANAGER } from "@/lib/analytics";
import { AnalyticsListener } from "./AnalyticsListener";
import { DirectProviders } from "./DirectProviders";

export function Analytics() {
  const enabled = analyticsEnabled();
  return (
    <>
      <AnalyticsListener />
      {/* Read by scripts/compliance-scan.mjs: "off" means this build loads no trackers, so a consent
          scan of it proves nothing. Public, harmless; React hoists it into <head>. */}
      <meta name="wp2next-analytics" content={enabled ? "on" : "off"} />
      {enabled && TAG_MANAGER === "gtm" && (
        <Script id="gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${IDS.gtm}');`}
        </Script>
      )}
      {enabled && <DirectProviders />}
    </>
  );
}
```

`src/components/chrome/DirectProviders.tsx` (`"use client"`) loads every provider in `PROVIDERS` other than `gtm`, each behind its consent check. `Analytics.tsx` always imports it, so create it even when GTM is the only tool (the empty shell lints clean). Start from this shell and paste each provider's block from `analytics-providers.md`:

```tsx
"use client";

// With the first pasted block, add `import Script from "next/script";` and `IDS` to the import below.
import { useEffect, useState } from "react";
import { COOKIELESS_WITHOUT_CONSENT, PROVIDERS, readConsent, type Consent } from "@/lib/analytics";

/** Re-reads consent once a second until everything is granted (CMP-agnostic; cheap). */
function useConsent(): Consent {
  const [c, setC] = useState<Consent>({ analytics: false, ads: false });
  useEffect(() => {
    const tick = () => setC((prev) => {
      const next = readConsent();
      return prev.analytics === next.analytics && prev.ads === next.ads ? prev : next;
    });
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return c;
}

export function DirectProviders() {
  const consent = useConsent();
  const has = (p: string) => PROVIDERS.includes(p as never);
  const cookieless = consent.analytics || COOKIELESS_WITHOUT_CONSENT;
  void has; void cookieless; // keeps the empty shell lint-clean; delete this line with the first block
  return (
    <>
      {/* paste blocks here, e.g. {has("plausible") && cookieless && (<>…</>)} */}
    </>
  );
}
```

Once loaded, a script stays loaded if consent is later withdrawn; use the provider's own opt-out call (listed per provider) for that case.

### Leads

`ContactForm` fires the lead **after** `/api/contact` returns OK, never on submit:
```ts
track("generate_lead", { form_subject: subject, form_type: payload.formType, form_location: window.location.pathname });
```
Choose lead params that identify the form, e.g. `form_subject`, `form_type` and `form_location`, plus any field that routes the lead (a department or office select). Use lower_snake_case, and use the same names in `tracking.leadParams`.

Search Console verification is DNS TXT (domain property) whatever the analytics choice. Only if DNS is out of reach, add `verification: { google: "…" }` to the static `metadata` export in the root layout.

## Container and checklist: `docs/analytics/` (tagManager `gtm` only)

Generate both from `wp2next.json`; don't hand-write them:
```bash
$PY <skill dir>/references/gtm-container.py --config wp2next.json
# or with flags (override the config):
$PY <skill dir>/references/gtm-container.py --gtm GTM-… --ga4 G-… --domain {DOMAIN} \
  [--analytics ga4,plausible] [--ads AW-… --ads-label …] [--tags meta=…,linkedin=…] \
  [--consent us-only|consent-mode-v2] [--cmp cookieyes] [--lead-params form_subject,form_location]
```
`--list-tags` prints the tag, provider and CMP keys. With `tagManager: none` the script refuses and says so. Output:
- `docs/analytics/gtm-container.json`:
  - GA4 Google tag and GA4 events `generate_lead`, `contact_click`, only when `analytics` includes `ga4` and the ID is set.
  - With Google Ads: the Ads Google tag, Conversion Linker, `awct` conversions for each label given, remarketing (`sp`; turn off with `google-ads.remarketing=false`). Generated whether or not GA4 is used.
  - Each other vendor: a Custom HTML base tag on All Pages, a `- Page View` tag on `virtual_page_view` where the vendor needs one, and lead/contact tags where the vendor has a standard event. Every one carries `consentSettings` NEEDED and a note naming the gallery template to switch to.
  - Three custom-event triggers; one data-layer variable per param. Never a consent-default tag.
- `docs/analytics/README.md`: the human checklist (still-to-do IDs, IDs, events, import, consent/CMP, GA4, Ads, per-vendor template switches and route-change notes, Search Console and Bing, post-launch checks).

The script is lenient about missing data and strict about wrong data. It exits 0 and warns when a chosen tag has no ID yet (skipped, listed under "Still to do") or a tag key is unknown (skipped, listed under "Set up by hand"), and turns numeric IDs into strings. It exits non-zero on a badly formatted ID or a rule break. It prints `PENDING`, `MANUAL` and `TODO` lines; pass them on to the user, don't hide them.

**GTM import format rules.** The script enforces these, and GTM rejects the file otherwise:
- `accountId`, `containerId` and `containerVersionId` are `"0"`. Don't use real-looking placeholders, fingerprints, `tagManagerUrl` or empty strings. An import with those got "Service unavailable".
- Names may only contain letters, digits, spaces, `-` and `_`. A `:` gives "The name contains invalid character" (e.g. a trigger named "Link Click - tel:").
- Use custom-event triggers only. Don't use `LINK_CLICK` or `HISTORY_CHANGE` triggers; push clicks and route changes from code instead.
- Put IDs in tag parameters as literal strings, not as constant variables or numbers.

With `tagManager: none` there is no container: the checklist lives in `analytics-providers.md` (per provider) and the cutover list below. Write a short `docs/analytics/README.md` by hand in that case, listing providers, IDs, events and the consent setup.

Link `docs/analytics/README.md` from the client's CLAUDE.md Analytics section.

## Cutover

The generated README holds the full checklist. The launch-critical steps:
1. GTM sites: import the container (GTM → Admin → Import Container → `gtm-container.json`, **Merge** → **Rename conflicting**).
2. Consent: `us-only` → Tag Assistant's Consent tab shows granted defaults. `consent-mode-v2` → the chosen CMP is live (template on Consent Initialization, or script in the root layout) and defaults show denied in the EEA/UK/CH. Never pick or invent a CMP for the user.
3. Preview with Tag Assistant (or each provider's realtime view) against a production build, then **Submit/Publish**.
4. Remove `NEXT_PUBLIC_DISABLE_ANALYTICS` from Vercel Production and redeploy.
5. GA4 (if used): mark `generate_lead` as a key event; register the lead params, `method` and `link_location` as event-scoped dimensions. Other providers: create the matching goals (`analytics-providers.md`).
6. Search Console domain property (DNS TXT), submit `/sitemap.xml`, import into Bing Webmaster Tools.
7. If Ads is set up, confirm a real test lead records on the Ads lead conversion.

## Verify locally

Build with `NEXT_PUBLIC_DISABLE_ANALYTICS` empty (bash: prefix the build with `NEXT_PUBLIC_DISABLE_ANALYTICS=`;
PowerShell: `$env:NEXT_PUBLIC_DISABLE_ANALYTICS=''` first): `pnpm --filter @{code}/web exec next build`, then
`pnpm --filter @{code}/web exec next start -p 3011`. Then, in the browser:
1. Stub `window.fetch` for `/api/contact`, so no real email goes to the client.
2. Submit a form; click a `tel:` link; click a menu link to another page.
3. Read `window.dataLayer`. With GTM it should hold, in order: the consent default (unless `CMP_VIA_GTM`), `gtm.js`, `generate_lead` with the params, `contact_click`, then `virtual_page_view` with `page_path`.
4. Direct providers: check the Network tab for each provider's request after the matching consent, and none before it.

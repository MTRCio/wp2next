# Analytics for wp2next.mtrc.io

Google Analytics 4 through Google Tag Manager, behind the site's own consent banner. Summary in `apps/web/PRODUCT.md`.

| What | Value |
|---|---|
| GTM container | `GTM-NFXLGCRL` (Web) |
| GA4 measurement ID | `G-3VM8YNX50P` <!-- scrub-check: allow (the site's own public GA4 ID) --> |
| Search Console | Domain property, verified (DNS TXT) |
| Consent | Built-in banner, Consent Mode v2 in basic form (no third-party CMP) |
| Import file | [`gtm-container.json`](gtm-container.json), written by [`build-container.py`](build-container.py) |

This follows `skills/wp2next/references/analytics.md`, `tracking.md`, `analytics-providers.md` and `compliance-checklist.md`, with the differences listed under [Where this site differs from the skill](#where-this-site-differs-from-the-skill).

## How it behaves

| Visitor | What happens |
|---|---|
| EU/EEA, UK, Switzerland, or country unknown | The banner opens at the bottom. Nothing from Google loads until **Accept analytics**. **Reject** (or no answer) loads nothing. |
| Everywhere else | Analytics is on by default. **Cookie settings** in the footer turns it off. |
| Browser sends Global Privacy Control | Treated as **Reject**, no banner. Analytics comes on only if the visitor accepts in Cookie settings while GPC is on. |
| Stored choice | Followed on every visit (except: an Accept stored while GPC was off yields to GPC that is on now). |

- **Region:** `GET /api/region/` reads Vercel's `x-vercel-ip-country` header and answers `{ "consentRequired": true | false }` with `Cache-Control: private, no-store`. It never returns or stores the country. The pages stay static; the browser asks once per page load, and only when no choice is stored and GPC is off.
- **Stored choice:** `localStorage` key `wp2next.analytics` = `{ choice: "granted" | "denied", version: 1, date: "YYYY-MM-DD", gpc: boolean }`. No cookie. Written only when the visitor presses a button. Bump `VERSION` in `src/lib/consent.ts` to ask everyone again.
- **Consent Mode:** right before GTM loads, `gtag('consent','default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', wait_for_update: 500 })`. The three ad types are always denied (no ads on this site). A later change sends `gtag('consent','update', …)`. Because the default is pushed only once a yes exists (basic mode), an Accept produces **no** `update` event: tests and Tag Assistant should expect the default as granted, and an `update` only after a later Reject. `wait_for_update` is inert in basic mode; it stays to match the skill's snippet.
- **Cookie domain:** the Google tag sets `cookie_domain: wp2next.mtrc.io` (in `build-container.py`). GA4's default, `auto`, would write `_ga` on `.mtrc.io` and share one client ID with MTRC's other sites; the privacy policy says the identifier is this site's own.
- **Reject after GTM loaded:** consent update to denied, `window['ga-disable-<measurement ID>'] = true` (Google's opt-out switch), the site deletes the `_ga` and `_ga_<ID>` cookies on its own host (never on `.mtrc.io`), and it stops pushing events. The loaded scripts stay in the page until a reload; a reload loads nothing. Any denied decision (stored, GPC) also clears those cookies.
- **Banner and layout:** while the bar is open, `ConsentBanner` measures it (ResizeObserver) and sets `data-consent-bar` and `--consent-bar-height` on `<html>`; `src/styles/base.css` turns that into a bottom `scroll-padding` and a bottom body padding, so a focused link never scrolls in behind the bar (WCAG 2.2 2.4.11) and the footer can scroll out from under it.
- **Global Privacy Control status:** when the browser sends GPC, the footer's fine print says whether it was honored (`GpcStatus`), without the visitor opening anything. California requires showing this (`compliance-checklist.md`, section 2).
- **Where it runs:** production only. `analyticsEnabled()` in `src/lib/analytics.ts` is true when `VERCEL_ENV` is `production` at build time and `NEXT_PUBLIC_DISABLE_ANALYTICS` is unset. Every page then has `<meta name="wp2next-analytics" content="on">` (else `off`), which the skill's compliance scan reads. Outside production the banner never opens by itself and nothing loads; Cookie settings still opens it (saying this copy has no analytics) and stores the choice.

Code: `src/lib/analytics.ts` (IDs, switch, regions), `src/app/api/region/route.ts`, `src/lib/consent.ts` (decision, Consent Mode, `track()`), `src/components/analytics/` (`Analytics`, `ConsentManager`, `ConsentBanner`, `CookieSettingsButton`).

## Events

Pushed to `window.dataLayer` from site code, only while analytics is granted.

| Event | When | Params | Sent from |
|---|---|---|---|
| `copy_install_command` | The home page's install command is copied | `copy_location`: `intro-install` (first view) or `closing-install` | `CopyField` (`event` prop), `src/components/home/StartingPoints.tsx` |
| `github_click` | Any link to `github.com` is clicked | `link_url` (no query or fragment), `link_location`: `header`, `footer` or `body` | `ConsentManager.tsx` click listener |
| `start_step` | First view of `/start/1-pick-your-ai-tool/` in a page session (an in-memory flag; nothing extra stored) | `step`: `1` | `ConsentManager.tsx` |

GitHub clicks are pushed from code rather than built as a GTM Link Click trigger: the skill's import rules allow custom-event triggers only, and one code path is easier to test. GA4's own enhanced-measurement "outbound clicks" (`click` events) will also record these clicks under a generic name; that is expected, not double counting of `github_click`.

Page views: the Google tag sends the first one; GA4's enhanced measurement ("Page changes based on browser history events") counts client-side route changes. The site sends no manual page views and no `virtual_page_view` (no other vendor needs it).

## Import the container

1. GTM → the `GTM-NFXLGCRL` container → **Admin** → **Import Container**.
2. Choose `apps/web/analytics/gtm-container.json`.
3. **Choose workspace:** Existing → Default Workspace (or a new one named "wp2next import").
4. **Import option:** **Merge** → **Rename conflicting tags, triggers, and variables**. Never Overwrite.
5. Confirm. You get 4 tags (`GA4 - Google Tag` on Initialization - All Pages, `GA4 Event - copy_install_command`, `GA4 Event - github_click`, `GA4 Event - start_step`), 3 custom-event triggers (`CE - …`) and 4 data-layer variables (`DLV - …`).
6. **Admin → Container Settings → Additional Settings → Enable consent overview** (check it, save). The consent overview (shield icon on the Tags page) should then list every tag with built-in consent checks plus "Require additional consent: analytics_storage". The file does not set this option, because its export key is not documented.
7. If the workspace already had a Google tag for the same measurement ID (for example from GA4's setup wizard), delete the older one: two Google tags count every page view twice.
8. Test (below), then **Submit** → **Publish** with a version name like "wp2next analytics v1".

To change the events, edit `EVENTS` in `build-container.py`, run `python3 apps/web/analytics/build-container.py` from the repo root, and import again (Merge, Rename conflicting). `--check` exits 1 when the committed JSON is stale.

## Before the first production deploy

The privacy policy (`content/legal/privacy.md`) states these as facts, so they must be true on the day analytics goes live:

- [x] The GA4 settings below marked **(policy)** are done: Google signals off, ads personalization off, retention 14 months.
- [x] The container is imported and published (2026-12-02).
- [x] Confirm the Google tag shows the configuration parameter `cookie_domain` = `wp2next.mtrc.io` (Tag Assistant: the `_ga` cookie's domain is `.wp2next.mtrc.io`, not `.mtrc.io`).
- [x] The policy's effective date is December 1, 2026, and analytics is treated as on from that date.
- [x] Section 13's "notice before the change" promise does not apply to launch: the first published policy already describes analytics as active (on the counsel list).

## GA4 settings checklist

In the GA4 property (the measurement ID above):

- [x] **(policy)** **Admin → Data collection → Google signals:** off.
- [x] **(policy)** **Admin → Data collection → Data collection for ads personalization:** off for all regions (the "granular location and device data" and "ads personalization" switches).
- [x] **(policy)** **Admin → Data retention:** event data **14 months**; "Reset user data on new activity" as you prefer. (The policy says Google Analytics keeps user-level and event-level data for 14 months; the setting covers explorations, not aggregated reports.)
- [x] **Admin → Data streams → web stream → Enhanced measurement:** on, with "Page changes based on browser history events" on; **Form interactions off** (the site has no forms that matter); outbound clicks may stay on.
- [x] **Admin → Data streams → web stream → Configure tag settings → Define internal traffic:** add your office or home IP as `internal`; then **Admin → Data filters → Internal Traffic** → **Active**. (Test it in "Testing" state first.)
- [x] **Admin → Events → Create/Key events:** mark **`copy_install_command`** as a key event (recommended: it is the clearest sign someone is about to use the skill). `start_step` can be a second key event if you also want owners who start the guide.
- [x] **Admin → Custom definitions:** event-scoped dimensions for `copy_location`, `link_url`, `link_location` and `step`, so they show up in reports.
- [x] **Admin → Product links → Search Console links:** link the verified domain property.
- [ ] Do not link Google Ads (no ads, and the site denies `ad_storage`, `ad_user_data`, `ad_personalization`).

## Test

Locally, against a production build with analytics forced on (the dev server on port 3000 stays as is):

```bash
cd apps/web
NEXT_PUBLIC_ANALYTICS_FORCE=1 npx --yes pnpm@11.10.0 exec next build
NEXT_PUBLIC_ANALYTICS_FORCE=1 npx --yes pnpm@11.10.0 exec next start -p 3011
```

- Locally there is no country header, so `/api/region/` answers `consentRequired: true` and the banner opens: no request to `googletagmanager.com` until **Accept analytics** (Network tab). `curl -s -H 'x-vercel-ip-country: US' localhost:3011/api/region/` → `{"consentRequired":false}`; `GB`, `DE`, `CH` → `true`.
- After Accept: `window.dataLayer` holds the consent default (analytics granted, ads denied), then `gtm.js`; copying the install command pushes `copy_install_command`; a GitHub link pushes `github_click`; opening step 1 pushes `start_step`.
- Cookie settings → Reject: a `consent` `update` with `analytics_storage: 'denied'`, and no more events.
- GPC: in a browser with Global Privacy Control on (Brave, Firefox with the setting, or the DuckDuckGo extension), a fresh visit loads nothing and shows no banner.
- Reset between runs: `localStorage.removeItem('wp2next.analytics')`.

After publishing, on the live site:

1. **Tag Assistant** (tagassistant.google.com) → Add domain `https://wp2next.mtrc.io` → accept in the banner. Check the **Consent** tab: the default shows `analytics_storage` granted and the three ad types denied, before any tag fired. Check that `GA4 - Google Tag` fired once on Initialization and each `GA4 Event - …` fires on its event.
2. For the consent-region path, use a VPN exit in the EU or UK: the banner opens and Tag Assistant sees no container until you accept.
3. GA4 → **Admin → DebugView** (Tag Assistant sessions appear there) and **Reports → Realtime**: page views and the three events arrive.
4. Run the skill's compliance scan against production, with tracking on (the `wp2next-analytics` meta must say `on`).

## Where this site differs from the skill

| Skill default | This site | Why |
|---|---|---|
| A SaaS CMP (`tracking.cmp`), never an invented one | Built-in banner (`src/components/analytics/`) | One tag (GA4), no ad pixels, so a small banner covers it. |
| `consent-mode-v2`: region-scoped `denied` defaults set by `ConsentHead` before GTM, GTM always loaded (advanced mode) | Basic mode: GTM is not loaded at all until analytics is granted; defaults pushed right before it loads | No Google request before consent in the EU/EEA, UK and CH, and none at all after a Reject or with GPC. |
| Region from Consent Mode's `region` parameter | Region from `/api/region/` (Vercel's country header) | The banner itself must know whether to open; pages stay static. |
| Events `generate_lead`, `contact_click`, `virtual_page_view` | `copy_install_command`, `github_click`, `start_step` | The site has no forms or phone links; these are its real conversions. |
| Container from `gtm-container.py` directly | `build-container.py` reuses the generator's building blocks and `validate()` | The generator's events are fixed to client sites. |
| `docs/analytics/` | `apps/web/analytics/` | The repo's `docs/` folder is the published user manual. |
| GTM `<noscript>` iframe | Not used | Without JavaScript the site cannot ask, so nothing loads. |
| Google tag with GA4's default cookie domain (`auto`) | `cookie_domain` = `wp2next.mtrc.io` | The site is a subdomain of mtrc.io; `auto` would share `_ga` with MTRC's other sites. |
| Only the scan's GPC check (ad pixels stop) | Also a visible GPC status line in the footer | California requires showing whether the signal was honored. |

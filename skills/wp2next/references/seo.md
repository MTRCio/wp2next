# SEO and AEO reference (used by `wp2next seo`)

What to carry over from WordPress, how to build it in Next 16 + Sanity, what `scripts/seo-scan.mjs`
checks, and what stays a manual check. The sub-command flow is in `references/commands/seo.md`; the
plain-language guide is `docs/guides/seo.md`. Facts were checked 2026-12 against the sources linked in each
section. Evidence tags: **[Google]** = Google's own docs, **[vendor]** = a vendor about its own product,
**[3P]** = third-party coverage, **[unverified]** = not confirmed from a primary source.

Contents: 1. Scanner · 2. Parity checklist · 3. WordPress sources · 4. Next 16 metadata · 5. JSON-LD
component · 6. LocalBusiness and Organization · 7. Review-schema rule · 8. sitemap and robots (presets
A/B/C) · 9. Internal routes · 10. IndexNow · 11. llms.txt · 12. Audit checks · 13. AEO checks ·
14. Manual checks and limits.

---

## 1. `scripts/seo-scan.mjs`

Node 24 (the toolchain baseline), no dependencies, read-only. It fetches each page with redirects followed by hand (every
hop recorded), parses the **whole document** with a small built-in HTML tokenizer, and records where
each tag sat (`head` or `body`). Next 16 streams `generateMetadata` output into `<body>` for bots that
run JavaScript; bots in `htmlLimitedBots` (e.g. `facebookexternalhit`) still get it in `<head>`
([Next docs](https://nextjs.org/docs/app/api-reference/functions/generate-metadata), checked 2026-12).
So every Next page is fetched twice: once with a normal user agent (whole DOM), once as
`facebookexternalhit/1.1` (tags must be in `<head>`).

```bash
# Parity: WordPress vs the Next production build (the launch gate)
node "$SKILL/scripts/seo-scan.mjs" --compare --wp-base https://{LOCAL_SLUG}.local --insecure \
  --next-base http://localhost:3000 [--prelaunch] [--allow .wp2next/seo/allow.txt]
# One site only (audit of the Next site, or a look at WordPress)
node "$SKILL/scripts/seo-scan.mjs" --extract --base https://{DOMAIN} --site-url https://{DOMAIN}
# Protected Vercel deployment: run under the secret store, the bypass goes to the Next base only
$S run -- node "$SKILL/scripts/seo-scan.mjs" --compare ... --next-base https://{VERCEL_PROJECT}.vercel.app
```

| Option | Meaning |
|---|---|
| `--urls <file\|sitemap URL>` | One path or URL per line (`#` comments; absolute URLs are re-based), or a sitemap / sitemap index URL. Default: `content/urls.txt`, else the WordPress sitemap (`--compare`) or the site's sitemap (`--extract`). `/` is always added. `--max` caps it (500) |
| `--site-url` | Production origin that Next canonicals, `og:url`, sitemap `<loc>`s and the robots `Sitemap:` line must use. `--compare` defaults to `https://<domain>` from `wp2next.json`; `--extract` checks hosts only when given (so it can be pointed at WordPress) |
| `--prelaunch` | Next is deliberately noindex + disallow-all (`NEXT_PUBLIC_SITE_INDEXABLE` unset). Reported as info; per-page robots comparison skipped. Without the flag a site-wide noindex on Next is a blocker |
| `--allow <file>` | Approved departures, one per line: `<path or *> <field>` (fields as printed in the report, e.g. `/about/ description`, `* og:locale`, `/blog/x/ jsonld`). Matching blockers and warnings become `approved` |
| `--internal-routes` | Default `/brand/,/components/`: must be absent from the sitemap and noindex (meta + `X-Robots-Tag`) or 404; `/components/` must be disallowed in robots.txt, `/brand/` must not be (Google only sees a noindex on a page it may fetch). |
| `--ai-policy` | Expected AI crawler policy; default `wp2next.json` `seo.aiCrawlers`. Mismatch with robots.txt = warning |
| `--insecure` | Accept Local's self-signed certificate |
| `--header 'Name: env:VAR'` / `--wp-header` | Extra header for the Next base / WordPress base only. Write values as `env:VAR`; values are never printed or written. `VERCEL_AUTOMATION_BYPASS_SECRET` in the environment is sent automatically as `x-vercel-protection-bypass` to the Next base only (`--no-vercel-bypass` turns that off). A Vercel login wall stops the scan with instructions |
| `--no-bot-fetch` | Skip the `facebookexternalhit/1.1` fetch |
| `--out`, `--label` | Reports go to `.wp2next/seo/parity-<date>[-label].{md,json}` (`--compare`) or `extract-<date>[-label].{md,json}` |

Severities: **blocker** (launch stops until fixed or approved), **warning** (fix or explain),
**approved** (matched `--allow`), **info**. The same finding on 3+ pages collapses into one row.
Exit 0 = no blockers, 2 = blockers, 1 = scan failed. JSON: `{tool, version, mode, wpBase, nextBase,
siteUrl, prelaunch, urlSource, pagesScanned, counts, findings[{severity, path, field, msg, wp?, next?}],
sitemaps, robots, internal, pages}`; each page record has `status, redirects, finalPath, title,
description, canonical, robots{meta, googlebot, header, noindex, nofollow, directives}, og, twitter,
hreflang, feeds, verification, h1[], images{total, missingAlt, emptyAlt}, jsonld{types, parseErrors,
issues}, metadataInBody, bot{titleInHead, ...}`.

What it does **not** do: render JavaScript (content that only exists after client-side rendering is
invisible to it, as it is to many crawlers), run Google's Rich Results Test (no public API found [3P]),
or read Search Console. Those are in §14.

---

## 2. Parity checklist

Rule: everything WordPress told search engines, the Next site tells them too, unless the user approves
a change (a departure). "Scan" says how `seo-scan.mjs --compare` grades a difference.

| Item | WordPress source (Yoast / Rank Math) | Next 16 + Sanity | Scan |
|---|---|---|---|
| Status | Every sitemap URL and `content/urls.txt` path answers 200 | Same URL answers 200, or one permanent hop (308) to its new home | WP 200 → Next 404/5xx: blocker. 2+ hops or 302/307: warning |
| Title | `_yoast_wpseo_title` (templates in `wpseo_titles`, `%%title%% %%sep%% %%sitename%%` expanded); Rank Math `rank_math_title` [unverified key] | Sanity `seo.title`; root `title: { template, default }`, `title.absolute` for overrides | Exact after decoding entities and collapsing spaces. Missing or changed: blocker. Only dashes/quotes differ (WordPress `wptexturize`): info |
| Meta description | `_yoast_wpseo_metadesc` / `rank_math_description` | `description` | Missing or changed: blocker |
| Canonical | `_yoast_wpseo_canonical` (blank = self) / `rank_math_canonical_url` [3P] | `metadataBase` in the root layout + `alternates.canonical` per page; `trailingSlash: true` like WP | Compared as paths (hosts differ). Missing or different: blocker; a page Next moved on purpose must be self-canonical at its new URL. Wrong host vs `--site-url`: blocker |
| Robots per page | `_yoast_wpseo_meta-robots-noindex` (1 = noindex, 2 = index), `-nofollow`, `-adv`; archive defaults in `wpseo_titles`; Rank Math `rank_math_robots` (serialized) [3P] | `robots: { index, follow, googleBot: {...} }` | Index ↔ noindex flip: blocker. nofollow change: warning. Lost `max-image-preview:large` / `max-snippet` / `max-video-preview` (Yoast's defaults): warning |
| Open Graph | `_yoast_wpseo_opengraph-*`; Rank Math `rank_math_facebook_*` [unverified] | `openGraph` or file-based `opengraph-image`. Page-level `openGraph` **replaces** the parent object (shallow merge): spread shared defaults back in | `og:title/description/image` missing: blocker; changed: warning. `og:type/site_name/locale/url` missing or changed: warning. `og:image` compared by presence, absolute URL and dimensions (the file moves to the Sanity CDN) |
| Twitter | `_yoast_wpseo_twitter-*` | `twitter` | `twitter:card/site/creator` missing or changed: warning |
| hreflang (WPML, Polylang) | Rendered `<link rel=alternate hreflang>` | `alternates.languages` in metadata and sitemap; reciprocal; with `x-default` | Missing language: blocker. Not reciprocated (within the scanned set): warning |
| JSON-LD graph | Yoast `@graph`: WebPage, WebSite, Organization or Person, BreadcrumbList, Article + Person, ImageObject ([spec](https://developer.yoast.com/features/schema/functional-specification/)) | `<JsonLd>` (§5) in layout/page | Important type missing (Article, BreadcrumbList, Product, Event, LocalBusiness, …): blocker. Site entities (Organization, WebSite, LocalBusiness) only need to be on the home page: info on inner pages. A LocalBusiness subtype satisfies Organization. Self-serving `AggregateRating` dropped: info (correct, §7). Parse error: blocker |
| Key JSON-LD fields | Organization/LocalBusiness name, telephone, address, `sameAs`; breadcrumb names; Article `datePublished` | From `siteSettings` / location documents; never hard-coded | Differences: warning (NAP must match the footer and Google Business Profile) |
| SearchAction | `WebSite.potentialAction` | Drop unless the site has search (sitelinks search box retired Nov 2024 [Google]) | Dropped: info |
| Breadcrumbs | Yoast breadcrumbs (primary category) | Component + `BreadcrumbList` | Trail differs: warning |
| H1 | Rendered | Rendered | WP has one, Next none: blocker. Text differs: warning |
| Image alt | Media library `_wp_attachment_image_alt` | Sanity image `alt` (required for non-decorative images) | More images without `alt` than WP: warning |
| Verification metas | `google-site-verification`, `msvalidate.01`, … | `verification` in root metadata, or DNS verification | Missing: warning (fine with DNS verification) |
| RSS | `/feed/` | Route handler + `alternates.types`, or a redirect | WP advertises a feed, Next none: warning |
| `html lang` | Rendered | Root layout | Different language: warning; region only (`en-US` vs `en`): info |
| XML sitemap | Yoast `/sitemap_index.xml` (with `<image:image>`, excludes noindex) or core `/wp-sitemap.xml` | `app/sitemap.ts` from Sanity slugs, with `images`; redirect `/sitemap_index.xml` and `/wp-sitemap.xml` to `/sitemap.xml` | WP URL indexable on WP, 200 on Next, absent from the Next sitemap: blocker. Absent because it redirects: info. Noindex/redirecting URL listed: warning. Image entries lost: info |
| robots.txt | WP virtual file | `app/robots.ts` (§8) | Blocks Googlebot/Bingbot or `/_next/`: blocker. No `Sitemap:` line: warning. WP disallowed a path Next allows: warning |
| Redirects | Yoast Premium `wpseo-premium-redirects-base` [3P]; Rank Math `wp_rank_math_redirections` [unverified]; Redirection plugin tables | `next.config.ts` `redirects()` (`permanent: true` → 308); `optimize redirects` for the full audit | Status rows above; chains and legacy patterns: `scripts/redirect-audit.mjs` |

Old WordPress URL patterns (`/?p=ID`, `/feed/`, `/category/…`, attachment pages, date archives) are
covered by `redirect-audit.mjs --wp-patterns` (see `references/commands/optimize.md`).

---

## 3. WordPress sources

Read the **rendered** head first; use the database only to learn intent (a manual override vs a
template default).

- **Rendered pages**: `content/rendered/*.html` (phase 2) and the live Local site. `seo-scan.mjs
  --compare --wp-base https://{LOCAL_SLUG}.local --insecure` reads them directly.
- **Yoast REST**: `GET /wp-json/yoast/v1/get_head?url=<full URL>` returns `html`, `json` and `status`;
  `json` needs Yoast 16.7+ ([Yoast](https://developer.yoast.com/customization/apis/rest-api/), checked
  2026-12). Useful to read the resolved values for a URL without parsing HTML.
- **Rank Math REST**: `GET /wp-json/rankmath/v1/getHead?url=<full URL>` only after enabling
  "Headless CMS Support"; needs a full URL ([Rank Math](https://rankmath.com/kb/headless-cms-support/),
  checked 2026-12). That is a setting change, so on the client's live site ask first; on the Local
  copy it is fine.
- **Postmeta**: `export-wp.py` exports `_yoast_wpseo_*` keys per post (`posts[].meta`) and the options
  `wpseo`, `wpseo_titles`, `wpseo_social`. It does **not** export Rank Math keys: on a Rank Math site,
  read them in phase 1 with a read-only query (`SELECT post_id, meta_key, meta_value FROM wp_postmeta
  WHERE meta_key LIKE 'rank\_math\_%'`) and save the result next to `export.json`.
- `wp_yoast_indexable` holds resolved per-object data; its columns weren't confirmed, so inspect the
  live table before relying on it [unverified]. Postmeta stays authoritative.
- **Local copies are often noindex.** WordPress → Settings → Reading → "Discourage search engines" is
  frequently on in Local. The scanner then warns and skips per-page robots comparison; use the live
  site as `--wp-base` (read-only GETs) to compare robots, after the user agrees.

---

## 4. Next 16 metadata recipe

```ts
// apps/web/src/app/(site)/layout.tsx
import type { Metadata } from "next";
import { INDEXABLE, SITE_URL } from "@/lib/site";
// lib/site.ts (references/scaffold.md): SITE_URL = NEXT_PUBLIC_SITE_URL (localhost fallback for local builds),
//              INDEXABLE = process.env.NEXT_PUBLIC_SITE_INDEXABLE === "true";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { template: "%s – {DISPLAY_NAME}", default: "{DISPLAY_NAME}" }, // separator as on WP
  robots: INDEXABLE
    ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } }
    : { index: false, follow: false },
  openGraph: { siteName: "{DISPLAY_NAME}", locale: "en_US", type: "website" },
  twitter: { card: "summary_large_image" },
  verification: { google: "<token if WP used the meta tag>" },
};
```

```ts
// apps/web/src/app/(site)/[slug]/page.tsx
import type { Metadata } from "next";
import { sharedOpenGraph } from "@/lib/seo"; // the same object the layout uses

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;                 // params is a Promise in Next 16
  const doc = await getPage(slug);               // GROQ; seo{title, description, noindex, ogImage}
  if (!doc) return {};
  return {
    title: doc.seo?.title ? { absolute: doc.seo.title } : doc.title, // Yoast titles are usually full strings
    description: doc.seo?.description,
    alternates: { canonical: `/${slug}/` },      // resolved against metadataBase
    robots: doc.seo?.noindex ? { index: false, follow: true } : undefined,
    openGraph: { ...sharedOpenGraph, title: doc.seo?.title ?? doc.title, url: `/${slug}/`, images: doc.seo?.ogImage ? [doc.seo.ogImage] : undefined },
  };
}
```

- Store the **expanded** WP values in Sanity (`seo.title`, `seo.description`, `seo.noindex`,
  `seo.canonical` only when it is not self, `seo.ogImage`); never store `%%var%%` templates.
- Keep `trailingSlash: true` (WP style) so canonicals, sitemap `<loc>`s and links all end in `/`.
- Leave `htmlLimitedBots` at its default unless a social or SEO tool shows missing previews; the scan's
  bot fetch catches that.
- `INDEXABLE` comes from `NEXT_PUBLIC_SITE_INDEXABLE` (inlined at build time). To check per-page robots
  before launch, build locally with `NEXT_PUBLIC_SITE_INDEXABLE=true` and scan that build; never set it
  on a Vercel environment before cutover.

---

## 5. JSON-LD component (Next 16)

Next's guidance: render a native `<script type="application/ld+json">` in a layout or page (not
`next/script`) and escape `<` to stop the JSON closing the script tag
([Next JSON-LD guide](https://nextjs.org/docs/app/guides/json-ld), checked 2026-12).

```tsx
// apps/web/src/components/seo/JsonLd.tsx (server component; no styles, so no CSS Module)
import type { Thing, WithContext, Graph } from "schema-dts"; // devDependency, types only

type Props = { data: WithContext<Thing> | Graph };

export function JsonLd({ data }: Props) {
  return (
    <script
      type="application/ld+json"
      // Escaping "<" keeps "</script>" inside strings from ending the tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
```

- One `@graph` per page, like Yoast: `WebPage` + `BreadcrumbList` on every page; `Organization` (or the
  LocalBusiness subtype) and `WebSite` at least on the home page; `Article`/`BlogPosting` + author
  `Person` on posts. Use stable `@id`s (`https://{DOMAIN}/#organization`, `…/#website`,
  `https://{DOMAIN}/<path>/#webpage`) and reference them (`{"@id": …}`) instead of repeating objects.
- Build every value from Sanity (`siteSettings`, the document, location/person documents); nothing
  client-specific is typed into the component.
- `dangerouslySetInnerHTML` is the documented pattern here; `pnpm lint` may need a one-line disable on
  that line only. It is not an inline style, so the process rules don't apply.
- Never add FAQPage or HowTo markup "for rich results": FAQ rich results stopped on 2026-05-07 and
  HowTo in 2023 [Google] ([updates](https://developers.google.com/search/updates)). FAQPage is harmless
  when the Q&A is visible on the page.

---

## 6. LocalBusiness and Organization

From Google's LocalBusiness and Organization docs (checked 2026-12,
[LocalBusiness](https://developers.google.com/search/docs/appearance/structured-data/local-business),
[Organization](https://developers.google.com/search/docs/appearance/structured-data/organization)):

- Required: `name`, `address` (`PostalAddress`). Recommended: `geo` (5+ decimals),
  `openingHoursSpecification`, `telephone` with country code, `url`, `priceRange` (< 100 chars),
  `menu` / `servesCuisine` for food, `department` for sub-units.
- Use the most specific subtype (`Dentist`, `Plumber`, `LegalService`, …). One node per location; a
  multi-location business gets a location document type in Sanity (`optimize structure`).
- Add `sameAs` (Google Business Profile/Maps URL, social profiles) and `logo`.
- **NAP consistency**: name, address and phone must be identical in the footer, the schema and the
  Google Business Profile. The GBP name must be the real-world name; keyword stuffing can get the
  profile suspended [Google] ([guidelines](https://support.google.com/business/answer/3038177)). GBP data
  comes from the user (or the Business Profile API if they connect it).

```ts
// lib/seo/organization.ts: built from siteSettings, rendered on the home page via <JsonLd>
export const organizationLd = (s: SiteSettings) => ({
  "@type": s.businessType || "LocalBusiness",
  "@id": `${SITE_URL}/#organization`,
  name: s.legalName || s.name,
  url: `${SITE_URL}/`,
  logo: s.logoUrl,
  telephone: s.phoneE164,
  address: { "@type": "PostalAddress", streetAddress: s.street, addressLocality: s.city, addressRegion: s.region, postalCode: s.postalCode, addressCountry: s.country },
  geo: s.lat ? { "@type": "GeoCoordinates", latitude: s.lat, longitude: s.lng } : undefined,
  openingHoursSpecification: s.hours?.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: h.days, opens: h.opens, closes: h.closes })),
  sameAs: s.profiles,
});
```

A service-area business that hides its address on GBP leaves `streetAddress` out of the schema too.

---

## 7. Review-schema rule

A business that controls the reviews about itself is **not eligible** for star snippets on
`LocalBusiness` / `Organization`; `aggregateRating` and `review` there are only for sites reviewing
*other* businesses [Google] ([review snippet](https://developers.google.com/search/docs/appearance/structured-data/review-snippet)).
WordPress review plugins often add self-serving `AggregateRating` to the business node.

- The scan flags it (`jsonld:self-serving-review`) on whichever side has it, and grades dropping it as
  info (correct), not a regression.
- `seo fix` removes it from the Next JSON-LD. Visible testimonials on the page stay; only the markup goes.
- Never invent ratings or review counts. Product pages reviewing products the site sells are a
  different case (Product review snippets) and keep their markup if it reflects real, visible reviews.

---

## 8. sitemap.ts and robots.ts

```ts
// apps/web/src/app/sitemap.ts: CMS content only, so /brand/ and /components/ never appear
import type { MetadataRoute } from "next";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const docs = await getIndexableDocs(); // GROQ: page/post where seo.noindex != true, with slug, _updatedAt, image url
  return docs.map((d) => ({
    url: `${SITE_URL}${d.path}`,           // trailing slash, production host
    lastModified: d._updatedAt,
    images: d.imageUrl ? [d.imageUrl] : undefined,
  }));
}
```

`generateSitemaps` is only needed past 50,000 URLs; in Next 16 its `id` is a Promise
(`Number(await id)`) [Next]. Redirect `/sitemap_index.xml` and `/wp-sitemap.xml` to `/sitemap.xml` in
`redirects()` so old Search Console submissions keep working.

**robots.ts** keeps the pre-launch gate and the internal routes, and applies the user's AI crawler
choice (`wp2next.json` `seo.aiCrawlers`). Never pick the policy for the user; while it is `undecided`
use preset A and say so.

`@/lib/seo` is the folder `apps/web/src/lib/seo/`; its `index.ts` holds the shared SEO constants
(other helpers, such as `organization.ts`, sit beside it and are imported by path). `migrate` phase 3
creates it with `allow-all`, so `robots.ts` and the root layout import it from the start:
```ts
// apps/web/src/lib/seo/index.ts
import type { Metadata } from "next";

// AI crawler policy, mirrored from wp2next.json seo.aiCrawlers ("undecided" → "allow-all").
// `seo fix` changes only this value: read `config.py get seo.aiCrawlers`, map undecided to
// allow-all, edit this one line, rebuild.
export type AiCrawlerPolicy = "allow-all" | "search-only" | "block-all";
export const AI_CRAWLERS: AiCrawlerPolicy = "allow-all";

// Shared Open Graph fields; the root layout and each page's generateMetadata spread this.
export const sharedOpenGraph: NonNullable<Metadata["openGraph"]> = {
  siteName: "{DISPLAY_NAME}", locale: "en_US", type: "website",
};
```

```ts
// apps/web/src/app/robots.ts
import type { MetadataRoute } from "next";
import { INDEXABLE, SITE_URL } from "@/lib/site";
import { AI_CRAWLERS } from "@/lib/seo"; // "allow-all" | "search-only" | "block-all", written from wp2next.json by `seo fix`

const TRAINING = ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot", "Meta-ExternalAgent", "Bytespider"];
const RETRIEVAL = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Amazonbot"];
// /brand/ is deliberately not disallowed: Google only sees its noindex if it may fetch the page
// (references/brand/brand-guide-routes.md). /components/ 404s in production anyway.
const INTERNAL = ["/api/", "/components/"];

export default function robots(): MetadataRoute.Robots {
  if (!INDEXABLE) return { rules: [{ userAgent: "*", disallow: "/" }] };
  const blocked = AI_CRAWLERS === "block-all" ? [...TRAINING, ...RETRIEVAL] : AI_CRAWLERS === "search-only" ? TRAINING : [];
  return {
    rules: [
      ...(blocked.length ? [{ userAgent: blocked, disallow: "/" }] : []),
      { userAgent: "*", allow: "/", disallow: INTERNAL },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
```

The three presets (from the research brief; grouping several user agents over one rule set is valid
under RFC 9309):

| Preset | `seo.aiCrawlers` | Effect | Tell the user |
|---|---|---|---|
| **A. Allow all** (the default suggestion for small businesses that want visibility) | `allow-all` | Every crawler may fetch public pages | AI assistants can read, cite and (depending on the vendor) train on the content |
| **B. Search and retrieval yes, training no** | `search-only` | Disallows GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot, Meta-ExternalAgent, Bytespider. Googlebot, Bingbot, OAI-SearchBot, Claude-SearchBot, PerplexityBot and Applebot stay allowed | Google-Extended is a control token: blocking it does **not** remove the site from AI Overviews or AI Mode [Google] ([crawlers](https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers)). Bytespider is widely reported to ignore robots.txt [3P] |
| **C. Block all AI** | `block-all` | B's list plus OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, Amazonbot | Removes the site from ChatGPT, Claude and Perplexity answers. User-triggered fetchers may ignore robots.txt anyway (pair with Vercel's AI bot firewall rules [vendor], [docs](https://vercel.com/docs/vercel-waf/managed-rulesets)). It does **not** remove the site from Google AI Overviews short of blocking Googlebot, which ends SEO: use `nosnippet` / `max-snippet` for that |

Crawler facts (checked 2026-12): [OpenAI](https://developers.openai.com/api/docs/bots),
[Anthropic](https://support.claude.com/en/articles/8896518), [Perplexity](https://docs.perplexity.ai/guides/bots),
[Apple](https://support.apple.com/en-us/119829), [Common Crawl](https://commoncrawl.org/ccbot),
[Meta](https://developers.facebook.com/docs/sharing/webmasters/web-crawlers). Never block Googlebot or
Bingbot.

---

## 9. Internal routes (`/brand/`, `/components/`)

Rules (process rules, `references/process-rules.md`): never in the sitemap, never linked,
`X-Robots-Tag: noindex, nofollow` from `next.config.ts` `headers()` plus `robots` metadata in the route
layout, and 404 when `routeEnabled()` says off (`WP2NEXT_BRAND_ROUTE` / `WP2NEXT_COMPONENTS_ROUTE`).
robots.txt disallows `/components/` but deliberately not `/brand/`.

The scan checks each route: in the sitemap = blocker; 200 with no noindex at all = blocker; noindex meta
without the header = warning (the header also covers PDFs and images); `/components/` not disallowed in
robots.txt = warning; `/brand/` disallowed in robots.txt = warning; 404 = info (switched off).

Why the difference: a robots.txt `Disallow` stops compliant crawlers from fetching the page, so they
never see its `noindex`, and a disallowed URL that is linked from elsewhere can still appear in results
as a bare URL ([Google: block indexing with noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing),
checked 2026-12). The brand guide may be shared outside, so it stays crawlable and relies on the
noindex. The component library is a 404 in production and never shared, so disallowing it costs
nothing and keeps it out of crawl budgets.

---

## 10. IndexNow (Bing, Yandex, Naver, Seznam, Yep; not Google)

Only when `seo.indexNow` is true and the user agrees. Facts: key 8–128 characters `[a-zA-Z0-9-]`,
served as `/{key}.txt`; `POST https://api.indexnow.org/indexnow` with `{host, key, keyLocation,
urlList}`, up to 10,000 URLs per request ([IndexNow FAQ](https://www.indexnow.org/faq), checked 2026-12).
Google does not take part. The key is public by design (anyone can read the key file; it proves you
control the host), so it is not a secret. Generate it once (`$PY "$SKILL/scripts/fsutil.py" random-hex 16`), put it in Vercel
env as `INDEXNOW_KEY` (production only), and serve it from a fixed path passed as `keyLocation`:

```ts
// apps/web/src/app/indexnow-key.txt/route.ts → served at /indexnow-key.txt
export const dynamic = "force-static";
export function GET() {
  return new Response(process.env.INDEXNOW_KEY ?? "", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
```

```ts
// apps/web/src/app/api/indexnow/route.ts: called by a Sanity publish webhook (production only)
import { isValidSignature, SIGNATURE_HEADER_NAME } from "@sanity/webhook";
import { pathsFor } from "@/lib/revalidate"; // same mapping /api/revalidate uses

export async function POST(req: Request) {
  const body = await req.text(); // raw body for the signature check
  const sig = req.headers.get(SIGNATURE_HEADER_NAME) ?? "";
  if (!(await isValidSignature(body, sig, process.env.SANITY_REVALIDATE_SECRET!))) return new Response("bad signature", { status: 401 });
  if (process.env.VERCEL_ENV !== "production" || process.env.NEXT_PUBLIC_SITE_INDEXABLE !== "true") return Response.json({ skipped: "not production" });
  const { _type, slug, previousSlug } = JSON.parse(body);
  const site = new URL(process.env.NEXT_PUBLIC_SITE_URL!);
  const urlList = [...pathsFor(_type, slug), ...(previousSlug ? pathsFor(_type, previousSlug) : [])].map((p) => new URL(p, site).href);
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: site.host, key: process.env.INDEXNOW_KEY, keyLocation: `${site.origin}/indexnow-key.txt`, urlList }),
  });
  return Response.json({ submitted: urlList.length, status: res.status });
}
```

- Webhook: a second Sanity webhook (or the existing revalidate webhook calling both handlers) on
  publish of page/post types, production dataset, with projection `{_type, "slug": slug.current}`.
  Creating it is an external action: confirm first (`references/infra.md`).
- Ping only from the production deployment after cutover, never from previews.
- Bing Webmaster Tools: verify the site and submit the sitemap; its AI Performance report (public
  preview Feb 2026 [vendor], [Bing blog](https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview))
  shows Copilot citations.

---

## 11. llms.txt (optional, off by default)

The proposal ([llmstxt.org](https://llmstxt.org/), checked 2026-12) is a Markdown file at `/llms.txt`:
an H1, a blockquote summary, then H2 sections of `[name](url): notes` links. Adoption, stated honestly:

- Google Search does not use it [Google] ([AI optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)).
- No major AI provider has said its crawlers use it [3P]; log studies show most files get no AI
  requests ([Ahrefs](https://ahrefs.com/blog/llmstxt-study/)) [3P].

So: only when the user asks (`seo.llmsTxt: true`). Generate it from Sanity in a route handler
(`app/llms.txt/route.ts`, `force-static`, revalidated by the webhook) listing the main pages with their
meta descriptions. Never present it as a ranking or citation lever.

---

## 12. Audit checks (`seo audit`)

| # | Check | How |
|---|---|---|
| 1 | Status codes; every legacy URL reaches a 200 in one permanent hop | `seo-scan.mjs --extract` + `redirect-audit.mjs` (with `--wp-patterns`, `--gsc` when available) |
| 2 | Canonical self-referential, 200, indexable, on the production host | scan |
| 3 | No noindex on pages that get clicks | scan + Search Console top pages (if connected) |
| 4 | Sitemap: every URL 200, canonical, indexable; every indexable page listed; images listed | scan |
| 5 | robots.txt doesn't block Googlebot, Bingbot or `/_next/` | scan |
| 6 | Titles and descriptions present, unique; long ones noted (titles over ~60 characters, descriptions over ~155–160 are usually cut) | scan |
| 7 | Exactly one H1 | scan |
| 8 | JSON-LD parses, `@id` references resolve, Google-required properties present, no FAQ/HowTo relied on for features | scan (local rules); Rich Results Test by hand on one page per template |
| 9 | No self-serving review markup (§7) | scan |
| 10 | LocalBusiness NAP = footer = Google Business Profile | scan (schema vs WP) + manual (footer text, GBP) |
| 11 | hreflang reciprocal with `x-default` | scan |
| 12 | `og:image` absolute and at least 1200 px wide (convention, not a Google rule) | scan (absolute) + manual (size) |
| 13 | Core Web Vitals: LCP ≤ 2.5 s, INP < 200 ms, CLS < 0.1 [Google] ([CWV](https://developers.google.com/search/docs/appearance/core-web-vitals)) | `.wp2next/lighthouse/*.json` (`lighthouse.mjs --psi` for field data) |
| 14 | Image alt present; no content only visible after client-side JS | scan (alt); spot-check with JS disabled |
| 15 | Search Console "Search generative AI features" inclusion on (§14) | manual |
| 16 | Bing verified; IndexNow key reachable when enabled | manual + `curl -sI https://{DOMAIN}/indexnow-key.txt` |
| 17 | Internal links and orphans | shared crawl with `optimize ia` |

---

## 13. AEO checks (`seo aeo`), with evidence levels

"AEO/GEO" means being found and cited by AI search and assistants. Google's position: optimizing for
generative AI search "is still SEO"; no new files, markup or Markdown are needed, and there are "no
additional requirements" for AI Overviews or AI Mode [Google] ([AI features](https://developers.google.com/search/docs/appearance/ai-features),
[guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), checked 2026-12).
Label every recommendation with its evidence level in the report.

| Check | Evidence | What to report |
|---|---|---|
| Indexable, snippet-eligible, text in HTML (not JS-only) | **Strong** [Google] | Scan results; `nosnippet`/`max-snippet` only where intended |
| Search Console "Search generative AI features" inclusion on | **Strong** [Google] (new requirement in the 2026-05 guide) | Manual: link the user to the Search Console setting |
| Unique, first-hand content; no mass-produced pages | **Strong** [Google] (spam policies apply to AI answers) | Thin/duplicate pages from `content audit` |
| Splitting content into tiny chunks "for AI" | **Debunked** [Google: "no requirement to break your content into tiny pieces"] | Never recommend it |
| Clear question-shaped headings, concise answers near the top, answers not hidden in tabs/accordions | **Moderate** [vendor: Microsoft, Bing/Copilot] ([post](https://about.ads.microsoft.com/en/blog/post/october-2025/optimizing-your-content-for-inclusion-in-ai-search-answers)) | Pages where the answer sits in a collapsed accordion; FAQ sections only where natural (`content faq`), no rich-result promise |
| Organization/LocalBusiness schema with `sameAs`, `logo`, address, phone on home/about | **Moderate** [Google: helps disambiguation; schema not required for AI features]; direct citation effect [speculative] | Scan + §6 |
| NAP identical across site, schema, GBP, directories | **Strong for local** [Google GBP]; AI effect [speculative] | Scan + manual GBP comparison |
| Google Business Profile and Merchant Center kept current | **Strong** [Google AI guide names them] | Manual |
| Author bylines, Person schema, visible dates and updates | **Moderate** (people-first guidance); AI effect [3P/speculative] | Posts without author/date |
| Statistics and cited sources in copy | **Weak** [3P, academic GEO results] | Optional suggestion only |
| Bing Webmaster Tools + sitemap + IndexNow | **Moderate** [vendor]; ChatGPT's use of Bing's index [unverified] | Setup status (§10) |
| AI crawler policy in robots.txt | User's choice (§8) | Detected policy vs `seo.aiCrawlers`; ask when `undecided` |
| llms.txt | **No evidence of use** [Google: not used; 3P: rarely fetched] | Optional, off by default (§11) |
| Paid "AI SEO" link schemes, fake mentions | **Discouraged** [Google] | Never recommend |

---

## 14. Manual checks and limits

- **Rich Results Test** (https://search.google.com/test/rich-results): one URL per template (home,
  page, post, location) after launch, or with the code-paste mode before. No public API was found [3P];
  avoid third-party scrapers of it. Schema.org validator: https://validator.schema.org/ (no documented
  API [unverified]).
- **Search Console**: "Search generative AI features" setting (per the 2026-05 AI optimization guide);
  Pages and Sitemaps reports 48 hours after launch; URL Inspection on the home page and one post.
  API limits if connected: Search Analytics 1,200 queries/min per site; URL Inspection 2,000/day and
  600/min per site ([limits](https://developers.google.com/webmaster-tools/limits), checked 2026-12),
  so inspect at most ~2,000 URLs a day, highest-clicks first, and cache results. Before cutover, export
  16 months of page-level clicks as the post-migration baseline.
- **Edge bot controls** (Vercel AI bot rules, Cloudflare bot settings) are dashboard settings the user
  changes; wp2next only explains them.
- **Social previews**: paste one URL per template into the platforms' own debuggers after launch.

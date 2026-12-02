# Brand guide and component library routes (Next 16)

Templates for the two unlinked, never-indexed internal routes every wp2next site gets. The pattern
and the brand package are in `references/brand.md`; this file is the code. Copy into `apps/web/`,
then replace `{code}` (the project code), `{slug}` (the brand slug) and `{prefix}` (its `tokenPrefix`).

When: `migrate` phase 3 copies "Shared pieces" and "Component library". "Brand guide" waits for
phase 5, when the first `packages/brand/brands/{slug}.json` exists: `lib/brand.ts` imports it and
`Guide.module.css` needs its `tokenPrefix`, so on the empty scaffold those files fail typecheck.
Until then `/brand/` is a plain 404.

Tested on Next 16.4.6 with Turbopack, cacheComponents off, `trailingSlash: true`, TypeScript 6,
`eslint-config-next` 16.4.6 and `check-styles.mjs`. The test covered `next build` + `next start` and
`next dev`, with the switches off, on and auto (checked 2026-12).

| Route | Folder | Built as | Off (the production default) |
|---|---|---|---|
| `/brand/` | `src/app/brand/page.tsx` | static; `redirect()` to the default brand | 404 |
| `/brand/{slug}/` plus `logos/`, `typography/`, `color/`, `applications/`, `downloads/` | `src/app/brand/[brand]/` | SSG: `generateStaticParams` from the brands list, `dynamicParams = false` | 404 (no params are built) |
| `/brand/files/**` | `public/brand/files/` (exports from the pipeline) | static files | 404 (a `beforeFiles` rewrite) |
| `/components/` | `src/app/components/` (the ROUTE folder) | static | 404 |

Don't mix these up: `src/app/components/` is the component-library **route**. The site's shared
components live in `src/components/` (`ui/`, `layout/`, `blocks/`, `chrome/`, `brand/`).
`check-styles.mjs` allows raw colors only in the route folder.

## How the switch works

`WP2NEXT_BRAND_ROUTE` and `WP2NEXT_COMPONENTS_ROUTE` take `on` or `off`. When unset, they're on
in `next dev` and on Vercel preview deployments, and off in production. Production here means
Vercel production and also a local `next build && next start`, which is what parity runs; set the
variable to `on` locally to see a route in a production build. Any other value counts as unset.

These variables are server-only (never `NEXT_PUBLIC_`). Every route here is static, so the value is
read **at build time**, and a change in Vercel needs a redeploy. Vercel sets `VERCEL_ENV` to
`production`, `preview` or `development` at build and run time
([system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables),
checked 2026-12). UNVERIFIED: what a Vercel custom environment (e.g. "staging") reports. Set the
switches explicitly there.

Three layers make "off" a real 404, even though the pages are prebuilt:
1. `generateStaticParams` returns `[]` and `dynamicParams = false`, so no `/brand/{slug}/` page
   exists. An empty list is fine with cacheComponents off. With it on, it is a build error, which
   is one more reason wp2next keeps cacheComponents off.
2. Each layout calls `notFound()`, and so do the `/brand/` and `/components/` pages themselves. A
   page renders alongside its layout, so the page has to check as well.
3. A `beforeFiles` rewrite in `next.config.ts` sends `/brand/files/**` to a slug that can't exist.
   Public files are served before any layout runs, so the layouts can't hide them.

Noindex holds whether the routes are on or off, and whatever `NEXT_PUBLIC_SITE_INDEXABLE` says:
- layout metadata sets `noindex, nofollow, nocache`;
- an `X-Robots-Tag: noindex, nofollow` header goes on `/brand/:path*` and `/components/:path*` (it
  also covers the files and the 404s);
- neither route is ever in the sitemap;
- neither route is ever linked from the nav or the content.

`robots.ts` disallows `/components/` and `/api/`, but deliberately **not** `/brand/`. Google only
sees a noindex on a page it is allowed to fetch. If robots.txt blocks a guide link that was shared
outside, the bare URL can still end up indexed. Source:
[Block indexing with noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
(checked 2026-12). `/components/` is a 404 in production, so blocking it costs nothing.

**Slug collisions.** A static folder beats a dynamic one. If WordPress had a page at `/brand/` or
`/components/`, that CMS page becomes unreachable, and nothing reports an error (the test build
showed this). In phase 1, run `grep -E '^/(brand|components)(/|$)' content/urls.txt`. If it finds
one, rename the internal folder (e.g. `app/brand-guide/`, `app/ui-library/`). Change the same path
in `INTERNAL_PATH`, the `headers()` sources, the rewrite, `robots.ts` and the `redirect()`, and
record it in CLAUDE.md. Never redirect the client's page away to make room.

**Site chrome.** If the root layout renders `SiteHeader`/`SiteFooter`, the guide shows them too.
That is acceptable. To drop them, move the site chrome into a `src/app/(site)/layout.tsx` route group
that holds the content routes. `/brand` and `/components` then get only `<html><body>`.

## Shared pieces

`apps/web/src/lib/site.ts` (add):
```ts
// ...existing exports (SITE_URL, INDEXABLE, ...) stay as they are. Add:

/** The two unlinked internal routes. */
export type InternalRoute = "brand" | "components";

/** Paths that never go in the sitemap, the nav or internal links. */
export const INTERNAL_PATH = /^\/(brand|components)(\/|$)/;

/**
 * Is an internal route switched on?
 * WP2NEXT_BRAND_ROUTE / WP2NEXT_COMPONENTS_ROUTE = "on" | "off" (server-only, never NEXT_PUBLIC_).
 * Unset = auto: on in `next dev` and on Vercel preview deployments, off in production
 * (Vercel production, and a local `next build && next start`).
 * Static routes read this at build time, so a change needs a redeploy.
 * Keep in sync with the copy in next.config.ts.
 */
export function routeEnabled(route: InternalRoute): boolean {
  const raw = route === "brand" ? process.env.WP2NEXT_BRAND_ROUTE : process.env.WP2NEXT_COMPONENTS_ROUTE;
  const value = raw?.trim().toLowerCase();
  if (value === "on") return true;
  if (value === "off") return false;
  if (process.env.VERCEL_ENV) return process.env.VERCEL_ENV !== "production";
  return process.env.NODE_ENV !== "production";
}
```

`apps/web/next.config.ts` (the phase 3 template in `commands/migrate.md` already contains `routeOn`, `headers()` and `rewrites()`; shown here so the pieces are in one place, and for projects scaffolded before it did):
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
const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

const nextConfig: NextConfig = {
  // ...the rest of the phase 3 template (trailingSlash, transpilePackages, images, redirects) stays.
  async headers() {
    return [
      // Pages and files: /brand/:path* also covers public/brand/files/**, and the bare /brand.
      { source: "/brand/:path*", headers: NOINDEX },
      { source: "/components/:path*", headers: NOINDEX },
    ];
  },
  async rewrites() {
    // Exported files are plain public files, which layouts cannot switch off. While the guide is
    // off, send them to a brand slug that cannot exist (dynamicParams = false), so they 404 too.
    return {
      beforeFiles: routeOn(process.env.WP2NEXT_BRAND_ROUTE) ? [] : [{ source: "/brand/files/:path*", destination: "/brand/_off/" }],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
```

`apps/web/src/app/robots.ts`:
```ts
import type { MetadataRoute } from "next";
import { INDEXABLE, SITE_URL } from "@/lib/site";
import { AI_CRAWLERS } from "@/lib/seo"; // apps/web/src/lib/seo/index.ts, "allow-all" until `seo fix` (references/seo.md)

const TRAINING = ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot", "Meta-ExternalAgent", "Bytespider"];
const RETRIEVAL = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Amazonbot"];

export default function robots(): MetadataRoute.Robots {
  if (!INDEXABLE) return { rules: [{ userAgent: "*", disallow: "/" }] };
  const blocked = AI_CRAWLERS === "block-all" ? [...TRAINING, ...RETRIEVAL] : AI_CRAWLERS === "search-only" ? TRAINING : [];
  return {
    // /brand/ is deliberately NOT disallowed: a crawler must be able to fetch a page to see its
    // noindex (metadata + X-Robots-Tag). A guide link shared outside could otherwise still be
    // indexed as a bare URL. /components/ 404s in production, so blocking it costs nothing.
    rules: [
      ...(blocked.length ? [{ userAgent: blocked, disallow: "/" }] : []),
      { userAgent: "*", allow: "/", disallow: ["/api/", "/components/"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
```
This is the same file as references/seo.md §8; create `apps/web/src/lib/seo/index.ts` from there
at the same time (it exports `AI_CRAWLERS = "allow-all"`).

`apps/web/src/app/sitemap.ts`: keep the Sanity-driven list (phase 8; the empty scaffold lists `/`
only, `references/scaffold.md`) and filter it, because an editor can create a page with the slug
`brand`:
```ts
import { INTERNAL_PATH, SITE_URL } from "@/lib/site";
// ...
return paths
  .filter((p) => !INTERNAL_PATH.test(p)) // never list /brand/ or /components/
  .map((p) => ({ url: `${SITE_URL}${p}` /* , lastModified, images... */ }));
```

`apps/web/package.json`: add `"@{code}/brand": "workspace:*"` to `dependencies`. The guide imports
the JSON from the package, and JSON needs no build step. (The test resolved the package through a
`tsconfig` path instead of a pnpm workspace link. Run `pnpm --filter @{code}/web build` once after
adding it.)

## Brand guide

`apps/web/src/lib/brand.ts`:
```ts
// Typed guide model. The JSON is the source; this file only adds what the pages need.
import mainBrand from "@{code}/brand/brands/{slug}.json";
// import second from "@{code}/brand/brands/second.json";   // one import per brand file

export type BrandColor = { key: string; name: string; role: string; hex: string; rgb: number[]; cmyk?: number[] | null; pantone?: string; notes?: string[] };
export type BrandType = { name: string; role: string; license: "unconfirmed" | "confirmed" | "open-source" | "system"; source?: string; fallback?: string; notes?: string[] };
export type BrandMark = { key: string; name: string; role: string; inks: string[]; use: string; secondLine?: string; minSize?: { px?: number; in?: number }; clearSpace?: string; status?: "current" | "proposed"; notes?: string[] };
export type Brand = {
  slug: string; name: string; short?: string; relation?: string; default?: boolean; tokenPrefix: string;
  edition: { version: string; date: string; status: "proposed" | "approved" | "released" };
  colors: BrandColor[]; type: BrandType[]; marks: BrandMark[];
  retired?: { key: string; name: string; reason: string; date?: string }[];
  signOff?: { item: string; kind: string; detail?: string; status: "open" | "approved" | "declined" | "withdrawn" }[];
};

export const brands = [mainBrand] as Brand[];  // add each brand import here
export const defaultBrand = brands.find((b) => b.default) ?? [...brands].sort((a, b) => a.slug.localeCompare(b.slug))[0];
export const getBrand = (slug: string) => brands.find((b) => b.slug === slug);

/** Guide sub-pages, in rail order. "" is the overview. */
export const GUIDE_PAGES = [
  { path: "", title: "Overview" },
  { path: "logos", title: "Logos" },
  { path: "typography", title: "Typography" },
  { path: "color", title: "Color" },
  { path: "applications", title: "Applications" },
  { path: "downloads", title: "Downloads" },
] as const;

/** Exported files are published to public/brand/files/ by the brand pipeline. */
export const markUrl = (b: Brand, m: BrandMark, ink: string, ext: "svg" | "png" = "svg") =>
  `/brand/files/logo/${b.slug}-${m.key}-${ink}.${ext}`;
```

`apps/web/src/app/brand/layout.tsx`:
```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routeEnabled } from "@/lib/site";

// Never indexed, whatever NEXT_PUBLIC_SITE_INDEXABLE says. next.config.ts adds the same rule as
// an X-Robots-Tag header, which also covers the files under /brand/files/.
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
};

export default function BrandRootLayout({ children }: LayoutProps<"/brand">) {
  if (!routeEnabled("brand")) notFound();
  return children;
}
```

`apps/web/src/app/brand/page.tsx`:
```tsx
import { notFound, redirect } from "next/navigation";
import { defaultBrand } from "@/lib/brand";
import { routeEnabled } from "@/lib/site";

export default function BrandIndex() {
  if (!routeEnabled("brand")) notFound(); // checked here too: a page renders alongside its layout
  redirect(`/brand/${defaultBrand.slug}/`);
}
```

`apps/web/src/app/brand/[brand]/layout.tsx`:
```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideShell } from "@/components/brand/GuideShell";
import { brands, getBrand } from "@/lib/brand";
import { routeEnabled } from "@/lib/site";

export const dynamicParams = false; // unknown slugs 404
export function generateStaticParams() {
  // Switched off: build nothing, so every /brand/{slug}/ is a 404 (fine with cacheComponents off).
  return routeEnabled("brand") ? brands.map((b) => ({ brand: b.slug })) : [];
}

export async function generateMetadata({ params }: LayoutProps<"/brand/[brand]">): Promise<Metadata> {
  const b = getBrand((await params).brand);
  if (!b) return {};
  return { title: { template: `%s | ${b.name} Brand Guide`, default: `${b.name} Brand Guide` } };
}

export default async function BrandGuideLayout({ children, params }: LayoutProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!routeEnabled("brand") || !b) notFound();
  return <GuideShell brand={b}>{children}</GuideShell>;
}
```

`apps/web/src/app/brand/[brand]/page.tsx`:
```tsx
import { notFound } from "next/navigation";
import { getBrand } from "@/lib/brand";
import styles from "@/components/brand/Guide.module.css";

// No title here: the layout's default ("{Brand} Brand Guide") applies, because a title template
// only reaches child segments, not the page beside the layout.

const STATUS = { proposed: "Proposed", approved: "Approved", released: "Released" } as const;

export default async function Overview({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  const open = (b.signOff ?? []).filter((s) => s.status === "open");
  return (
    <>
      <h1>{b.name}</h1>
      <p className={styles.edition} data-status={b.edition.status}>
        Edition {b.edition.version}, {b.edition.date}: {STATUS[b.edition.status]}
      </p>
      {open.length > 0 && (
        <section aria-labelledby="before-release">
          <h2 id="before-release">Before release</h2>
          <ul>{open.map((s) => <li key={s.item}>{s.item}{s.detail ? `: ${s.detail}` : ""}</li>)}</ul>
        </section>
      )}
    </>
  );
}
```

`apps/web/src/app/brand/[brand]/color/page.tsx`:
```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyValue } from "@/components/brand/CopyValue";
import { getBrand } from "@/lib/brand";
import styles from "@/components/brand/Guide.module.css";

export const metadata: Metadata = { title: "Color" };

export default async function Color({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  return (
    <>
      <h1>Color</h1>
      <ul className={styles.swatches}>
        {b.colors.map((c) => (
          <li key={c.key} className={styles.swatch}>
            {/* An SVG fill attribute, not a style: the value comes straight from the JSON. */}
            <svg className={styles.chip} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <rect width="1" height="1" fill={c.hex} />
            </svg>
            <h2>{c.name}</h2>
            <p>{c.role}</p>
            <dl className={styles.values}>
              <dt>HEX</dt><dd><CopyValue value={c.hex.toUpperCase()} /></dd>
              <dt>RGB</dt><dd><CopyValue value={c.rgb.join(" ")} /></dd>
              <dt>CMYK</dt><dd>{c.cmyk ? <CopyValue value={c.cmyk.join(" ")} /> : "not supplied"}</dd>
              {c.pantone && (<><dt>Pantone</dt><dd><CopyValue value={c.pantone} /></dd></>)}
            </dl>
            {c.notes?.map((n) => <p key={n} className={styles.note}>{n}</p>)}
          </li>
        ))}
      </ul>
    </>
  );
}
```

Swatches are SVG `fill` attributes, not `style`. The value comes straight from the JSON, so no
inline style or raw color reaches a CSS Module.

`apps/web/src/app/brand/[brand]/logos/page.tsx`:
```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBrand, markUrl } from "@/lib/brand";
import styles from "@/components/brand/Guide.module.css";

export const metadata: Metadata = { title: "Logos" };

export default async function Logos({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  return (
    <>
      <h1>Logos</h1>
      {b.marks.map((m) => (
        <section key={m.key} aria-labelledby={`mark-${m.key}`}>
          <h2 id={`mark-${m.key}`}>{m.name}{m.status === "proposed" ? " (Proposed)" : ""}</h2>
          <p>{m.use}</p>
          <ul className={styles.marks}>
            {m.inks.map((ink) => (
              <li key={ink} className={styles.mark} data-ink={ink}>
                <img src={markUrl(b, m, ink)} alt={`${b.name} ${m.name}, ${ink}`} width={240} height={80} />
                <p><a href={markUrl(b, m, ink)} download>SVG</a> · <a href={markUrl(b, m, ink, "png")} download>PNG</a></p>
              </li>
            ))}
          </ul>
          {m.minSize && <p>Minimum size: {[m.minSize.px && `${m.minSize.px}px`, m.minSize.in && `${m.minSize.in}in`].filter(Boolean).join(" / ")}</p>}
          {m.clearSpace && <p>Clear space: {m.clearSpace}</p>}
        </section>
      ))}
    </>
  );
}
```

When the brand has them, add sections here for the revision before/after and studies (from
`assets/logo/studies/`), clear space and misuse examples.

`apps/web/src/app/brand/[brand]/typography/page.tsx`:
```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBrand } from "@/lib/brand";

export const metadata: Metadata = { title: "Typography" };

const LICENSE = { unconfirmed: "License unconfirmed", confirmed: "Licensed (confirmed in writing)", "open-source": "Open source", system: "System font" } as const;

export default async function Typography({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  return (
    <>
      <h1>Typography</h1>
      <ul>
        {b.type.map((t) => (
          <li key={t.name}>
            <h2>{t.name}</h2>
            <p>{t.role}. {LICENSE[t.license]}.{t.fallback ? ` Fallback: ${t.fallback}.` : ""}</p>
            {t.notes?.map((n) => <p key={n}>{n}</p>)}
          </li>
        ))}
      </ul>
    </>
  );
}
```

Specimens: show a face live in the guide only when the site already loads it (the same source WP
used). For any other face, use a specimen image rendered by the pipeline, never a font file under
`public/`.

`apps/web/src/app/brand/[brand]/applications/page.tsx`:
```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SignatureBuilder } from "@/components/brand/SignatureBuilder";
import { getBrand } from "@/lib/brand";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { title: "Applications" };

export default async function Applications({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  const ink = b.colors[0];
  return (
    <>
      <h1>Applications</h1>
      <h2>Email signature</h2>
      {/* Email images live in public/email/, outside /brand/: old emails must keep loading them
          after the guide is switched off. */}
      <SignatureBuilder
        brandName={b.name}
        logoUrl={`${SITE_URL}/email/${b.slug}-signature.png`}
        inkHex={ink.hex}
      />
    </>
  );
}
```

Social images go here too (from `assets/social/`, published under `public/brand/files/social/`).
Email-signature images are the one exception to "everything under `/brand/files/`". They live in
`public/email/`, because old emails keep loading them after the guide is switched off.

`apps/web/src/app/brand/[brand]/downloads/page.tsx`:
```tsx
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBrand } from "@/lib/brand";

export const metadata: Metadata = { title: "Downloads" };

const FILES = join(process.cwd(), "public", "brand", "files");
const ALLOWED = /\.(svg|png|jpe?g|webp|pdf)$/i; // exports only: never fonts or layered sources

function listExports(dir: string, base = ""): string[] {
  let names: string[] = [];
  try { names = readdirSync(dir).sort(); } catch { return []; }
  return names.flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return listExports(p, `${base}${n}/`);
    return ALLOWED.test(n) ? [`${base}${n}`] : [];
  });
}

export default async function Downloads({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  // Read at build time (the page is static). Only this brand's files and shared folders.
  const files = listExports(FILES).filter((f) => !f.startsWith("logo/") || f.startsWith(`logo/${b.slug}-`));
  return (
    <>
      <h1>Downloads</h1>
      <p>Exported files only. Original artwork and font files are not offered here.</p>
      <ul>{files.map((f) => <li key={f}><a href={`/brand/files/${f}`} download>{f}</a></li>)}</ul>
    </>
  );
}
```

`apps/web/src/components/brand/GuideShell.tsx`:
```tsx
import type { ReactNode } from "react";
import { GuideNav } from "./GuideNav";
import { brands, markUrl, type Brand } from "@/lib/brand";
import styles from "./Guide.module.css";

/** The guide is drawn in the brand's own identity: data-brand selects its --guide-* variables. */
export function GuideShell({ brand, children }: { brand: Brand; children: ReactNode }) {
  const mark = brand.marks[0];
  return (
    <div className={styles.shell} data-brand={brand.slug}>
      <header className={styles.rail}>
        {mark && <img className={styles.logo} src={markUrl(brand, mark, mark.inks[0])} alt={brand.name} width={160} height={48} />}
        <GuideNav current={brand.slug} brands={brands.map((b) => ({ slug: b.slug, label: b.short ?? b.name }))} />
      </header>
      <main id="main" className={styles.main}>{children}</main>
    </div>
  );
}
```

`apps/web/src/components/brand/GuideNav.tsx`:
```tsx
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GUIDE_PAGES } from "@/lib/brand";
import styles from "./Guide.module.css";

/** Page index plus a brand switcher that keeps the current sub-page. */
export function GuideNav({ current, brands }: { current: string; brands: { slug: string; label: string }[] }) {
  const pathname = usePathname(); // e.g. /brand/{slug}/color/
  const sub = pathname.split("/").filter(Boolean).slice(2).join("/");
  const href = (slug: string, path: string) => `/brand/${slug}/${path ? `${path}/` : ""}`;
  return (
    <>
      {brands.length > 1 && (
        <nav aria-label="Brands">
          <ul className={styles.switcher}>
            {brands.map((b) => (
              <li key={b.slug}>
                <Link href={href(b.slug, sub)} aria-current={b.slug === current ? "true" : undefined}>{b.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <nav aria-label="Guide">
        <ul className={styles.pages}>
          {GUIDE_PAGES.map((p) => (
            <li key={p.path}>
              <Link href={href(current, p.path)} aria-current={p.path === sub ? "page" : undefined}>{p.title}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
```

`apps/web/src/components/brand/CopyValue.tsx`:
```tsx
"use client";
import { useState } from "react";
import styles from "./Guide.module.css";

export function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={styles.copy}
      data-copied={copied ? "" : undefined}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard blocked: the value is still visible to select */ }
      }}
    >
      <code>{value}</code>
      <span aria-live="polite">{copied ? " Copied" : ""}</span>
    </button>
  );
}
```

`apps/web/src/lib/signature.ts`:
```ts
// Email-signature HTML. Email clients need tables and inline styles, so this is a string builder
// in a .ts file (check-styles only reads markup in .tsx/.jsx). Never use this pattern on the site.
export type SignatureInput = { name: string; title?: string; phone?: string; email?: string; brandName: string; logoUrl: string; inkHex: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function signatureHtml(i: SignatureInput): string {
  const line = (s?: string) => (s ? `<br>${esc(s)}` : "");
  return [
    `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.4;color:${esc(i.inkHex)}">`,
    `<tr><td style="padding:0 12px 0 0;vertical-align:top"><img src="${esc(i.logoUrl)}" alt="${esc(i.brandName)}" width="120" style="display:block;border:0"></td>`,
    `<td style="vertical-align:top"><strong>${esc(i.name)}</strong>${line(i.title)}${line(i.phone)}${i.email ? `<br><a href="mailto:${esc(i.email)}" style="color:${esc(i.inkHex)}">${esc(i.email)}</a>` : ""}</td></tr>`,
    `</table>`,
  ].join("");
}
```

`apps/web/src/components/brand/SignatureBuilder.tsx`:
```tsx
"use client";
import { useState } from "react";
import { signatureHtml } from "@/lib/signature";
import styles from "./Guide.module.css";

export function SignatureBuilder({ brandName, logoUrl, inkHex }: { brandName: string; logoUrl: string; inkHex: string }) {
  const [f, setF] = useState({ name: "", title: "", phone: "", email: "" });
  const html = signatureHtml({ ...f, brandName, logoUrl, inkHex });
  const field = (k: keyof typeof f, label: string, type = "text") => (
    <label className={styles.field}>
      {label}
      <input type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  const copyRich = async () => {
    const blob = (t: string, s: string) => new Blob([s], { type: t });
    await navigator.clipboard.write([new ClipboardItem({ "text/html": blob("text/html", html), "text/plain": blob("text/plain", f.name) })]);
  };
  return (
    <div className={styles.signature}>
      <form className={styles.fields} onSubmit={(e) => e.preventDefault()}>
        {field("name", "Name")}{field("title", "Job title")}{field("phone", "Phone", "tel")}{field("email", "Email", "email")}
      </form>
      {/* Sandboxed preview: the email HTML never mixes with the page's own markup. */}
      <iframe className={styles.preview} title="Signature preview" sandbox="" srcDoc={html} />
      <p>
        <button type="button" onClick={copyRich}>Copy signature</button>{" "}
        <button type="button" onClick={() => navigator.clipboard.writeText(html)}>Copy HTML</button>
      </p>
    </div>
  );
}
```

`apps/web/src/components/brand/Guide.module.css`:
```css
/* One rule per brand maps its token inks to the guide's variables (tokens.css holds the values;
   `pnpm lint` checks them against packages/brand/brands/*.json). */
.shell[data-brand="{slug}"] {
  --guide-ink: var(--color-{prefix}-ink);
  --guide-paper: var(--color-{prefix}-paper);
}

.shell { display: grid; min-height: 100vh; color: var(--guide-ink); background: var(--guide-paper); }
.rail { padding: 1rem; border-bottom: 1px solid var(--guide-ink); }
.main { padding: 1rem; }
.logo { display: block; width: auto; height: 3rem; }
.switcher, .pages { display: flex; flex-wrap: wrap; gap: 0.75rem; padding: 0; list-style: none; }
.pages a[aria-current="page"], .switcher a[aria-current="true"] { font-weight: 700; }
.edition[data-status="proposed"] { font-style: italic; }
.swatches { display: grid; gap: 1.5rem; padding: 0; list-style: none; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); }
.swatch { display: grid; gap: 0.25rem; }
.chip { display: block; width: 100%; height: 6rem; border: 1px solid var(--guide-ink); }
.values { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 0.75rem; }
.note { font-size: 0.875rem; }
.marks { display: grid; gap: 1rem; padding: 0; list-style: none; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); }
.mark { padding: 1.5rem; border: 1px solid var(--guide-ink); }
.mark[data-ink="white"] { background: var(--guide-ink); color: var(--guide-paper); }
.copy { all: unset; cursor: pointer; }
.copy:focus-visible { outline: 2px solid currentcolor; outline-offset: 2px; }
.signature, .fields { display: grid; gap: 0.75rem; max-width: 36rem; }
.field { display: grid; gap: 0.25rem; }
.preview { width: 100%; height: 10rem; border: 1px solid var(--guide-ink); background: var(--guide-paper); }

@media (width >= 992px) {
  .shell { grid-template-columns: 16rem 1fr; }
  .rail { position: sticky; top: 0; height: 100vh; border-right: 1px solid var(--guide-ink); border-bottom: 0; }
  .pages { flex-direction: column; }
}
```

Add one `.shell[data-brand="…"]` rule per brand. The guide is drawn in the brand's identity, not
the site's. The `--color-{prefix}-*` values it reads are checked against the JSON by `pnpm lint`.

## Component library

`apps/web/src/app/components/layout.tsx`:
```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routeEnabled } from "@/lib/site";

// The ROUTE folder is src/app/components/; the shared components it shows live in src/components/.
export const metadata: Metadata = {
  title: "Component library",
  robots: { index: false, follow: false, nocache: true },
};

export default function ComponentsLayout({ children }: LayoutProps<"/components">) {
  if (!routeEnabled("components")) notFound();
  return children;
}
```

`apps/web/src/app/components/page.tsx`:
```tsx
import { notFound } from "next/navigation";
import { routeEnabled } from "@/lib/site";
import styles from "./Library.module.css";

export default function ComponentLibrary() {
  if (!routeEnabled("components")) notFound();
  return (
    <main className={styles.library}>
      <h1>Component library</h1>
      {/* token swatches, type scale, icons, every Button variant and state, blocks with fixture data */}
    </main>
  );
}
```

The page shows token swatches with role notes, the type scale, icons, every `Button` variant and
state, and each block with fixture data (`packages/sanity/src/fixtures`). Its own demo chrome may
use raw colors in `src/app/components/*.module.css`. Everything it *shows* comes from
`src/components/`.

## Vercel (phase 11)

`wp2next.json` → `routes` holds `{"brand": "auto|on|off", "components": "auto|on|off"}`. `auto`
needs no variable. For `on` or `off`, set the variable in each environment that should differ from
auto, then redeploy:
```bash
printf 'on' | vercel env add WP2NEXT_BRAND_ROUTE production      # the client wants the guide shared
printf 'off' | vercel env add WP2NEXT_COMPONENTS_ROUTE preview    # e.g. hide the library on previews
vercel env ls | grep WP2NEXT_                                    # names only; these are not secrets
```
`vercel env add` refuses a name that already exists in that environment. To change an existing
switch, use `vercel env update WP2NEXT_BRAND_ROUTE production` (or `vercel env rm` it and add it
again), then redeploy.

## Conformance check (phase 12, `compliance`, `seo parity`)

```bash
B=https://{host}   # production, or a preview (with Deployment Protection on, use the bypass or check production)
for p in /brand/ /brand/{slug}/ /brand/{slug}/color/ /brand/files/logo/{slug}-primary-color.svg /components/; do
  printf '%-48s ' "$p"; curl -sI "$B$p" | grep -i -E '^HTTP/|^x-robots-tag' | tr -d '\r' | paste -sd' ' -
done
# Expect "x-robots-tag: noindex, nofollow" on every line; 404 where the switch is off.
curl -s "$B/sitemap.xml" | grep -E '/(brand|components)/' && echo "FAIL: internal route in sitemap"
curl -s "$B/robots.txt" | awk '/^User-agent: \*/{g=1;next} /^User-agent:/{g=0} g && /^Disallow: \/components\/$/{f=1} END{exit !f}' \
  || echo "FAIL: robots.txt (User-agent: *) does not disallow /components/"
# A site-wide "Disallow: /" under User-agent: * means INDEXABLE is off (pre-launch): that FAIL is
# expected then. Rerun this check after launch.
# Nothing under public/ is an original, a layered source or a font:
find apps/web/public \( -iname '*.ai' -o -iname '*.psd' -o -iname '*.eps' -o -iname '*.indd' -o -iname '*.sketch' \
  -o -iname '*.fig' -o -iname '*.afdesign' -o -iname '*.xd' -o -path '*/_originals/*' \) -print
find apps/web/public/brand apps/web/public/email \( -iname '*.woff' -o -iname '*.woff2' -o -iname '*.ttf' -o -iname '*.otf' \) -print 2>/dev/null
# Mark files follow {slug}-{mark}-{ink}.{svg|png} (prints offenders):
ls packages/brand/logo apps/web/public/brand/files/logo 2>/dev/null | grep -v -E '^$|:$' \
  | grep -v -E '^[a-z0-9]+(-[a-z0-9]+)*-[a-z0-9]+(-[a-z0-9]+)*-[a-z][a-z0-9]*\.(svg|png)$'
```
Apart from the curl loop, every command above should print nothing. Then open `/` and check that
neither the site nav nor the footer links to either route.

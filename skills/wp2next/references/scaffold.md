# Scaffold files (phase 3)

The small files `migrate` phase 3 lists that have no other home. Copy each into `{REPO_DIR}`, then
replace `{code}` and `{DISPLAY_NAME}`. Package manifests, `next.config.ts`, the ESLint and PostCSS
configs, Studio and `packages/sanity` are in `references/commands/migrate.md` → phase 3; the forms
code is `references/forms/`; the `/components/` route and `routeEnabled()` come from
`references/brand/brand-guide-routes.md` (its `site.ts` is repeated in full below).

Every file here is a starting point for the **empty** scaffold: it passes `pnpm lint`,
`pnpm typecheck` and `pnpm build` with no brand file, no Sanity project and no env vars (checked
2026-12 with Next 16.4.6, pnpm 11.10.0, Node 24). Later phases replace or fill them; the comment at
the top of each says which.

Not in phase 3, on purpose:
- The brand guide (`src/app/brand/**`, `src/components/brand/**`, `src/lib/brand.ts`,
  `src/lib/signature.ts`): `lib/brand.ts` imports `brands/{slug}.json` and `Guide.module.css` needs
  the brand's `tokenPrefix`, and neither exists before phase 5. Phase 5 adds them with the first
  brand file. Until then `/brand/` is a plain 404.
- Tracking (`src/lib/analytics.ts`, `src/components/chrome/{ConsentHead,Analytics,AnalyticsListener,DirectProviders}.tsx`):
  phase 5, from `references/analytics.md`, once `tracking.*` is settled.

## Repo root

`.vercelignore` (Vercel builds `apps/web` only; the migration material never uploads):
```
content/
assets/
.wp2next/
parity/
.impeccable/
```

`.gitattributes` (written before the first commit; same line endings on macOS, Linux and Windows
whatever each person's `core.autocrlf` is, so shell scripts and the CLAUDE.md rules check don't break
on a Windows checkout):
```
* text=auto eol=lf
*.sh text eol=lf
*.mjs text eol=lf
*.py text eol=lf
*.ps1 text eol=crlf
*.cmd text eol=crlf
*.bat text eol=crlf
*.png binary
*.jpg binary
*.jpeg binary
*.gif binary
*.webp binary
*.avif binary
*.ico binary
*.pdf binary
*.woff binary
*.woff2 binary
*.ttf binary
*.otf binary
*.mp4 binary
*.webm binary
*.zip binary
*.gz binary
*.tar.gz binary
```
Added to an existing repo (`upgrade`, or a checkout that already has CRLF files): commit it, then run
`git add --renormalize .` and commit again.

`.claude/launch.json` (dev servers for agents that preview the site; ports are the Next and Sanity
defaults):
```json
{
  "version": "0.0.1",
  "configurations": [
    { "name": "web", "runtimeExecutable": "pnpm", "runtimeArgs": ["--filter", "@{code}/web", "dev"], "port": 3000 },
    { "name": "studio", "runtimeExecutable": "pnpm", "runtimeArgs": ["--filter", "@{code}/studio", "dev"], "port": 3333 }
  ]
}
```

## `apps/web`

`apps/web/DESIGN.md` (the site's hand-written design system, `references/brand.md` §8; headings only
until phase 5):
```markdown
# {DISPLAY_NAME} design system

## Tokens

## Typography

## Color

## Layout and spacing

## Motion

## Components
```

### Styles

`src/styles/globals.css` (layering from `references/process-rules.md` → Layering):
```css
@layer theme, base, components;
@import "./tokens.css" layer(theme);
@import "./base.css";
```

`src/styles/tokens.css` (phase 5 transcribes WP's tokens into it, each with its WP source):
```css
@theme static {
  --*: initial;
}
```

`src/styles/base.css` (phase 5 ports WP's own reset here, not Tailwind preflight):
```css
/* WP's own reset, ported in phase 5. */
```

### Root layout

`create-next-app` writes `src/app/layout.tsx` with the title "Create Next App" and no stylesheet.
Replace it (phase 8 moves the site's metadata into `src/app/(site)/layout.tsx`, `references/seo.md` §4):
```tsx
// apps/web/src/app/layout.tsx
import type { Metadata } from "next";
import { SkipLink } from "@/components/chrome/SkipLink";
import { sharedOpenGraph } from "@/lib/seo";
import { INDEXABLE, SITE_URL } from "@/lib/site";
import "../styles/globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { template: "%s | {DISPLAY_NAME}", default: "{DISPLAY_NAME}" }, // separator as on WP (phase 8)
  robots: INDEXABLE ? undefined : { index: false, follow: false },
  openGraph: sharedOpenGraph,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">{/* WP's <html lang>, e.g. en-US */}
      <body>
        <SkipLink />
        {children}
      </body>
    </html>
  );
}
```
Give `create-next-app`'s `src/app/page.tsx` a `<main id="main">` (the skip link's target) until
phase 8 replaces it. Delete `src/app/page.module.css` and `src/app/globals.css` if they exist.

### `src/lib`

`src/lib/site.ts` (complete; `references/brand/brand-guide-routes.md` → Shared pieces explains the
switch):
```ts
// Production host, no trailing slash. Set NEXT_PUBLIC_SITE_URL in every Vercel environment
// (phase 11); the fallback only serves local builds.
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// Noindex + robots disallow-all until cutover sets NEXT_PUBLIC_SITE_INDEXABLE=true.
export const INDEXABLE = process.env.NEXT_PUBLIC_SITE_INDEXABLE === "true";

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

`src/lib/seo/index.ts`: copy it from `references/seo.md` → "robots.ts" (it exports `AI_CRAWLERS`,
`"allow-all"` until `seo fix`, and `sharedOpenGraph`). `robots.ts` and the root layout import it.

`src/lib/revalidate.ts` (one mapping shared by `/api/revalidate` and, later, `/api/indexnow`):
```ts
type Slug = { current?: string } | string | null | undefined;

/**
 * Paths a changed Sanity document affects. Phase 8 adds one rule per content type
 * (e.g. post → /blog/{slug}/, category → its archive). Every path ends in "/" (trailingSlash).
 */
export function pathsFor(type: string, slug: Slug): string[] {
  const s = typeof slug === "string" ? slug : slug?.current;
  if (type === "siteSettings" || !s || s === "home") return ["/"];
  return ["/", `/${s}/`];
}
```

### Routes

`src/app/api/revalidate/route.ts` (the Sanity webhook target, set up in phase 11; `@sanity/webhook`
is added by the phase 3 `pnpm add`):
```ts
import { revalidatePath } from "next/cache";
import { isValidSignature, SIGNATURE_HEADER_NAME } from "@sanity/webhook";
import { pathsFor } from "@/lib/revalidate";

export async function POST(req: Request) {
  const body = await req.text(); // raw body: the signature covers the exact bytes
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  const signature = req.headers.get(SIGNATURE_HEADER_NAME) ?? "";
  if (!secret || !(await isValidSignature(body, signature, secret))) {
    return new Response("bad signature", { status: 401 });
  }
  const { _type, slug } = JSON.parse(body) as { _type?: string; slug?: { current?: string } | null };
  if (_type === "siteSettings") {
    revalidatePath("/", "layout"); // header and footer data reach every page
    return Response.json({ revalidated: ["layout"] });
  }
  const paths = pathsFor(_type ?? "", slug);
  for (const p of paths) revalidatePath(p);
  return Response.json({ revalidated: paths });
}
```

`src/app/robots.ts`: copy it from `references/seo.md` → "robots.ts" (the same file as
`brand-guide-routes.md`).

`src/app/sitemap.ts` (empty scaffold: the home page only; phase 8 replaces the list with the
Sanity-driven one and keeps the filter):
```ts
import type { MetadataRoute } from "next";
import { INTERNAL_PATH, SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/"];
  return paths
    .filter((p) => !INTERNAL_PATH.test(p)) // never list /brand/ or /components/
    .map((p) => ({ url: `${SITE_URL}${p}` }));
}
```

`src/app/components/` (`layout.tsx`, `page.tsx`): from `references/brand/brand-guide-routes.md` →
Component library. Its page imports this module (the route folder may use raw values;
`check-styles.mjs` allows them here only):
```css
/* src/app/components/Library.module.css */
.library {
  display: grid;
  gap: 3rem;
  padding: 2rem 1rem;
}
```

### `src/components/ui` and `src/components/chrome`

Conventions: `references/brand.md` §9 and `references/process-rules.md` → Components. Variants are
`data-*` attributes, styles are CSS Modules using tokens. Phase 5 styles them with WP's values and
shows each on `/components/`.

`src/components/ui/Img.tsx` (`getImageProps` without the inline `style` it returns):
```tsx
import { getImageProps, type ImageProps } from "next/image";

/** <img> with Next's srcset and sizes, minus the inline style (no inline styles, ever). */
export function Img(props: ImageProps) {
  const { props: img } = getImageProps(props);
  return <img {...img} style={undefined} alt={props.alt} />;
}
```
Pass `preload` (or `loading="eager"`) for the LCP image, not `priority`. Every `quality` it passes
must be listed in `images.qualities` in `next.config.ts`.

`src/components/ui/VisuallyHidden.tsx` and `VisuallyHidden.module.css`:
```tsx
import type { ReactNode } from "react";
import styles from "./VisuallyHidden.module.css";

export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className={styles.hidden}>{children}</span>;
}
```
```css
.hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
```

`src/components/ui/Button.tsx` and `Button.module.css` (one props type renders `<a>`, `Link` or
`<button>`):
```tsx
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./Button.module.css";

type Common = { children: ReactNode; variant?: "primary" | "secondary" };
export type ButtonProps =
  | (Common & { href: string; external?: boolean; type?: never; onClick?: never; disabled?: never })
  | (Common & { href?: undefined; external?: never; type?: "button" | "submit"; onClick?: () => void; disabled?: boolean });

export function Button(props: ButtonProps) {
  const { children, variant = "primary" } = props;
  if (props.href !== undefined) {
    return props.external ? (
      <a className={styles.button} data-variant={variant} href={props.href}>{children}</a>
    ) : (
      <Link className={styles.button} data-variant={variant} href={props.href}>{children}</Link>
    );
  }
  return (
    <button className={styles.button} data-variant={variant} type={props.type ?? "button"} onClick={props.onClick} disabled={props.disabled}>
      {children}
    </button>
  );
}
```
```css
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  cursor: pointer;
}

/* Phase 5: one rule per WP button style, e.g. .button[data-variant="secondary"] { … } */
```

`src/components/ui/Icon.tsx` (inline SVG; phase 5 adds the paths WP's icon font drew):
```tsx
import type { ReactNode } from "react";

const PATHS: Record<string, ReactNode> = {
  // e.g. phone: <path d="…" />,
};

/** Decorative unless it has a label. Size it from the parent's font-size via CSS. */
export function Icon({ name, label }: { name: string; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" focusable="false"
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {PATHS[name]}
    </svg>
  );
}
```

`src/components/chrome/SkipLink.tsx` and `SkipLink.module.css` (targets `<main id="main">`):
```tsx
import styles from "./SkipLink.module.css";

export function SkipLink() {
  return <a className={styles.skip} href="#main">Skip to content</a>;
}
```
```css
.skip {
  position: absolute;
  top: 0;
  left: 0;
  transform: translateY(-100%);
}

.skip:focus {
  transform: none;
}
```

// Site-wide constants and the internal-route switch (references/brand/brand-guide-routes.md).

/** Production origin, no trailing slash. Set NEXT_PUBLIC_SITE_URL per Vercel environment. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://wp2next.mtrc.io").replace(/\/$/, "");

/**
 * Noindex everywhere until launch. Launch = set NEXT_PUBLIC_SITE_INDEXABLE=true (lifts the meta tag,
 * robots.txt and the X-Robots-Tag header; needs a rebuild because next.config reads it at build
 * time). /brand/ and /components/ stay noindex after.
 */
export const INDEXABLE = process.env.NEXT_PUBLIC_SITE_INDEXABLE === "true";

export const SITE_NAME = "wp2next";
export const REPO_URL = "https://github.com/MTRCio/wp2next";
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;
export const MTRC_URL = "https://mtrc.io";

/**
 * Primary navigation. Paths end in "/" (trailingSlash). Never lists an internal route. `match`: the
 * path prefixes that mark the item as the current section.
 */
export const NAV = [
  { href: "/start/", label: "Move my site", match: ["/start/"] },
  { href: "/guides/", label: "Run migrations", match: ["/guides/", "/reference/", "/docs/"] },
  { href: "/glossary/", label: "Glossary", match: ["/glossary/"] },
  { href: "/faq/", label: "FAQ", match: ["/faq/"] },
] as const;

/**
 * The legal pages (content/legal/*.md, rendered by src/lib/legal.ts), in footer order. `file`: the
 * Markdown file's name in content/legal/.
 */
export const LEGAL = [
  { href: "/privacy/", label: "Privacy policy", file: "privacy.md" },
  { href: "/terms/", label: "Terms of use", file: "terms.md" },
  { href: "/accessibility/", label: "Accessibility", file: "accessibility.md" },
] as const;

export type LegalRoute = (typeof LEGAL)[number]["href"];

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

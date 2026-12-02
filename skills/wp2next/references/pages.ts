/**
 * The URLs the parity harness covers. Shared by capture.ts and parity.ts.
 * Copy to apps/web/scripts/pages.ts and fill in from the WP sitemap:
 *
 *   curl -sk https://{LOCAL_SLUG}.local/wp-sitemap.xml       # core sitemap index
 *   curl -sk https://{LOCAL_SLUG}.local/sitemap_index.xml    # Yoast, if active
 *
 * Cover: every page, every landing page, the blog index, 2–3 representative posts
 * (short, image-led, one with odd embeds/links), one category and one tag archive,
 * paginated archives if WP paginates, and a 404. Paths keep WP's trailing slash.
 */
export const PAGES = [
  "/",
  // "/about-us/",
  // "/contact-us/",
  // "/news/",
  // "/<representative-post>/",
  // "/category/<slug>/",
  // "/tag/<slug>/",
  "/does-not-exist/",
];

/** "/" → "home", "/category/news/" → "category__news" (same naming as content/rendered/*.html). */
export const slugOf = (path: string) => (path === "/" ? "home" : path.replace(/^\/|\/$/g, "").replaceAll("/", "__"));

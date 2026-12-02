# Block themes, and REST-only exports (no Local copy)

Status: draft
Applies to: block (full-site-editing) themes, WordPress 6.x; any site exported over the public REST API.
Last checked: 2026-12

Read before phases 1, 4 and 9. Page content on these sites is Gutenberg: read `gutenberg.md` too.

## Detect

- **Rendered HTML**: `<div class="wp-site-blocks">` wraps the page; `wp-container-*` and
  `wp-elements-*` classes; `<style id="global-styles-inline-css">`.
- **DB**: `wp_template`, `wp_template_part`, `wp_global_styles` and `wp_navigation` posts
  (query in `index.md`).
- **Theme folder**: `theme.json` plus `templates/*.html` and `parts/*.html`.
- **REST-only case**: you have no Local copy and no database dump, only the live site. `/wp-json/`
  answers with a JSON index.

## Where content lives

- Header, footer and layout: `parts/*.html` and `templates/*.html` in the theme, overridden by
  `wp_template_part` / `wp_template` posts when edited in the Site Editor (the DB copy wins).
- Global styles: `theme.json`, overridden by the `wp_global_styles` post.
- Navigation: `wp_navigation` posts (block menus), not classic nav menus.
- Page body: `post_content` (Gutenberg).

## Export and conversion recipe

**With Local:** `references/export-wp.py` as usual. Copy the theme's `templates/`, `parts/` and
`theme.json` into `content/wordpress-site/` too; the DB overrides above win where they exist.

**REST-only (no Local copy).** wp2next does not ship a REST exporter yet; the agent writes a one-off
one. Expect more manual checking than a Local migration.

1. Write `scripts/export-rest.py` that pages through
   `/wp-json/wp/v2/{pages,posts,categories,tags,media,menus}` (`?per_page=100&page=N`) and emits the
   same `export.json` keys as `references/export-wp.py`. Content is `content.rendered` (HTML, not
   block comments, so block attributes are lost); Gravity Forms fields are parsed from the rendered
   markup; form recipients are not available.
2. The converter then keys on rendered class names (`wp-block-*`), not block names.
3. The parity baseline is production (`https://{DOMAIN}`), not Local. Capture it before anything
   changes on the live site.
4. Never trust a WP sitemap blindly: review it before using it as the URL list (it can omit pages
   and include junk such as attachment pages).

## Parity traps

- **Check which fonts WP actually renders** (CDP `CSS.getPlatformFontsForNode`) before parity. An
  `@import` placed after other rules in global styles is ignored, so a site can "use" Google Fonts
  that never load. Decide with the client; if shipping the intended fonts, capture Next with
  `--system-fonts` so layout still compares like for like.
- **Block layout quirks:**
  - `wp-block-group` is flex, so columns shrink-wrap their content.
  - Columns are `content-box`.
  - Empty `<p>`s inside a group are flex items that eat a gap; a run of empty `<p>`s is one
    collapsed 24px gap.
  - Loose `<br>`s are margin-less 1.15em line boxes.
  - Linked images sit in an inline-block `<a>`, so `width: 100%` resolves to the intrinsic size: use
    the `<img width>` attribute (never a CSS width, never trust srcset intrinsic sizes). Lazy
    `sizes="auto"` images render at 300px.
- **`.wp-container-N` classes are renumbered by WP**: see `gutenberg.md`.

## Gotchas

- **`revalidate` persists fetched content across production builds** (`.next*/cache/fetch-cache`).
  Delete it before building after a reseed, or the parity build serves stale content.
- **Sanity CLI in `apps/studio` uses `SANITY_AUTH_TOKEN` from the env or `apps/studio/.env`** (deploy
  role) over your login. Seed under `secrets.py run -- env SANITY_AUTH_TOKEN="" pnpm … seed` so the
  editor token (`SANITY_DEV_API_TOKEN`) is used, and `export SANITY_AUTH_TOKEN=""` for admin
  commands (CORS).
- **Converter completeness check and SHA-1 asset dedupe**: see `gutenberg.md` Gotchas.

## Evidence

- Learned on one block-theme site with no Local copy, exported over REST, WordPress 6.x, before
  v2.0.0 of this skill. Theme and plugin versions were not recorded.

## Contributed by

wp2next maintainers.

# WPBakery Page Builder playbook

Status: stub
Applies to: WPBakery (formerly Visual Composer, plugin `js_composer`), often bundled with premium themes; versions not checked
Last checked: 2026-12 (public knowledge only)

> **Stub: needs contribution.** Detection signals below come from public knowledge and are
> **UNVERIFIED** (checked 2026-12). Nobody has migrated a site built with WPBakery Page Builder using wp2next and written it up
> yet. Confirm each signal on the site, keep notes in `.wp2next/notes/wpbakery.md` (from `_template.md`)
> and contribute them with `wp2next contribute`.

## Detect

- **Plugin**: `js_composer` (often bundled inside a theme, so also check the theme folder).
- **Post meta**: `_wpb_vc_js_status` = `true`; `_wpb_shortcodes_custom_css` (per-page CSS with `.vc_custom_<id>` rules); `_wpb_post_custom_css`.
- **Post content**: shortcodes `[vc_row]`, `[vc_column]`, `[vc_column_text]`, `[vc_single_image]`, `[vc_btn]`, nested `[vc_row_inner]`.
- **Rendered HTML**: body classes `wpb-js-composer`, `js-comp-ver-…`, `vc_responsive`; markup `vc_row wpb_row`, `wpb_column`, `wpb_wrapper`, `vc_custom_<id>`; `<meta name="generator" content="Powered by WPBakery Page Builder …">`.

Run the checks in `index.md` (they include this builder's keys and classes).

## Where content lives

- Page body: `post_content` as shortcodes.
- Design options per element: `css=".vc_custom_<id>{…}"` attributes, collected into `_wpb_shortcodes_custom_css`.
- Templates: `vc_grid_item` and `templatera` posts if those add-ons are used (UNVERIFIED).
- Theme-bundled elements: many themes add their own shortcodes on top; list every distinct shortcode name in phase 1.

## Export and conversion recipe

Until someone contributes a tested recipe, use the route that does not depend on the builder's
data format:

1. Export with `references/export-wp.py` for posts, menus, media, SEO and forms. It does **not** export
   the per-page `_wpb_shortcodes_custom_css` (layouts themselves are shortcodes in `post_content`); add the key to the exporter's post-meta query only if you plan to parse it.
2. Extract page content from the rendered pages with `extract-fixtures.ts`, following
   `php-template-themes.md` (rewrite `walk()` for this builder's section/row/column/module markup).
3. Map each builder element type you meet to a page-builder object; list the element types in the
   phase 1 findings first so the schema covers them.
4. Record what worked in `.wp2next/notes/wpbakery.md` and run `wp2next contribute` afterwards.

## Parity traps

- UNVERIFIED: column widths are `vc_col-sm-*` Bootstrap-style classes with float layout; check clearfix and gutters at `{BP}`.
- Needs contribution: add what you hit in phase 9.

## Gotchas

- Theme-bundled WPBakery is often an old version; record the version in the Evidence section.
- `vc_raw_html` / `vc_raw_js` store base64- and URL-encoded content; decode before converting and review it for tracking scripts.
- Needs contribution.

## Evidence

- None yet. Add builder, theme, WordPress and wp2next versions, page counts and the read-only
  commands that confirmed the signals.

## Contributed by

Nobody yet. Be the first: `wp2next contribute`.

# Divi playbook

Status: stub
Applies to: Divi theme and Divi Builder plugin; versions not checked (Divi 4 vs Divi 5 differ)
Last checked: 2026-12 (public knowledge only)

> **Stub: needs contribution.** Detection signals below come from public knowledge and are
> **UNVERIFIED** (checked 2026-12). Nobody has migrated a site built with Divi using wp2next and written it up
> yet. Confirm each signal on the site, keep notes in `.wp2next/notes/divi.md` (from `_template.md`)
> and contribute them with `wp2next contribute`.

## Detect

- **Theme / plugins**: `template` = `Divi` (or `Extra`), or plugin `divi-builder` on another theme.
- **Post meta**: `_et_pb_use_builder` = `on`; `_et_pb_old_content` (the pre-builder content); `_et_pb_page_layout`.
- **Post content (Divi 4)**: nested shortcodes `[et_pb_section]` → `[et_pb_row]` → `[et_pb_column]` → modules such as `[et_pb_text]`, `[et_pb_image]`, `[et_pb_button]`.
- **Post content (Divi 5)**: UNVERIFIED: reported to store block-style comments (`<!-- wp:divi/… -->`) instead of shortcodes.
- **Rendered HTML**: body classes `et_divi_theme`, `et_pb_pagebuilder_layout`, `et-db`; markup `et_pb_section`, `et_pb_row`, `et_pb_module`, wrappers `et-l et-l--post`; CSS cache under `wp-content/et-cache/`.

Run the checks in `index.md` (they include this builder's keys and classes).

## Where content lives

- Page body: `post_content` as shortcodes (Divi 4).
- Theme Builder header, body and footer layouts: `et_template`, `et_header_layout`, `et_body_layout`, `et_footer_layout` posts.
- Divi Library (saved layouts, global modules): `et_pb_layout` posts.
- Theme options (colors, fonts, custom CSS): `et_divi` option.

## Export and conversion recipe

Until someone contributes a tested recipe, use the route that does not depend on the builder's
data format:

1. Export with `references/export-wp.py` for posts, menus, media, SEO and forms. It does **not** export
   Divi layouts (they are shortcodes in `post_content`, which it does export, but nothing converts them); add the key to the exporter's post-meta query only if you plan to parse it.
2. Extract page content from the rendered pages with `extract-fixtures.ts`, following
   `php-template-themes.md` (rewrite `walk()` for this builder's section/row/column/module markup).
3. Map each builder element type you meet to a page-builder object; list the element types in the
   phase 1 findings first so the schema covers them.
4. Record what worked in `.wp2next/notes/divi.md` and run `wp2next contribute` afterwards.

## Parity traps

- UNVERIFIED: module design settings (padding, fonts, colors) are shortcode attributes compiled into cached CSS; take values from computed styles.
- Needs contribution: add what you hit in phase 9.

## Gotchas

- A shortcode parser is needed if you convert from `post_content`; a naive regex breaks on nested modules and attributes containing `]`.
- Deactivated Divi leaves raw `[et_pb_…]` shortcodes in content. If the rendered page shows them as text, the page is not really Divi-built any more.
- Needs contribution.

## Evidence

- None yet. Add builder, theme, WordPress and wp2next versions, page counts and the read-only
  commands that confirmed the signals.

## Contributed by

Nobody yet. Be the first: `wp2next contribute`.

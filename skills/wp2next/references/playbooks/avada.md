# Avada (Fusion Builder) playbook

Status: stub
Applies to: Avada theme with Avada Builder (`fusion-builder`) and Avada Core (`fusion-core`); versions not checked
Last checked: 2026-12 (public knowledge only)

> **Stub: needs contribution.** Detection signals below come from public knowledge and are
> **UNVERIFIED** (checked 2026-12). Nobody has migrated a site built with Avada (Fusion Builder) using wp2next and written it up
> yet. Confirm each signal on the site, keep notes in `.wp2next/notes/avada.md` (from `_template.md`)
> and contribute them with `wp2next contribute`.

## Detect

- **Theme / plugins**: `template` = `Avada`; plugins `fusion-builder`, `fusion-core`.
- **Post meta**: `fusion_builder_status` = `active`; page options in `_fusion` (serialized; UNVERIFIED).
- **Post content**: shortcodes `[fusion_builder_container]` → `[fusion_builder_row]` → `[fusion_builder_column]` → elements such as `[fusion_text]`, `[fusion_imageframe]`, `[fusion_button]`.
- **Rendered HTML**: body class `fusion-body`; `<html class="avada-html …">`; markup `fusion-fullwidth`, `fusion-builder-row`, `fusion-layout-column`; CSS in `wp-content/uploads/fusion-styles/`.

Run the checks in `index.md` (they include this builder's keys and classes).

## Where content lives

- Page body: `post_content` as Fusion shortcodes.
- Avada Layouts (header, footer, content templates): `fusion_tb_layout` and `fusion_tb_section` posts.
- Global options (colors, typography, header settings): `fusion_options` option.
- Saved elements and containers: `fusion_element` posts (UNVERIFIED).

## Export and conversion recipe

Until someone contributes a tested recipe, use the route that does not depend on the builder's
data format:

1. Export with `references/export-wp.py` for posts, menus, media, SEO and forms. It does **not** export
   Avada page options (layouts are shortcodes in `post_content`, which it does export, but nothing converts them); add the key to the exporter's post-meta query only if you plan to parse it.
2. Extract page content from the rendered pages with `extract-fixtures.ts`, following
   `php-template-themes.md` (rewrite `walk()` for this builder's section/row/column/module markup).
3. Map each builder element type you meet to a page-builder object; list the element types in the
   phase 1 findings first so the schema covers them.
4. Record what worked in `.wp2next/notes/avada.md` and run `wp2next contribute` afterwards.

## Parity traps

- UNVERIFIED: global options compile into one cached stylesheet; take values from computed styles and `fusion_options`, not element attributes alone.
- Needs contribution: add what you hit in phase 9.

## Gotchas

- Avada bundles many plugins (sliders, forms); list each one in phase 1 and check whether it is active.
- Needs contribution.

## Evidence

- None yet. Add builder, theme, WordPress and wp2next versions, page counts and the read-only
  commands that confirmed the signals.

## Contributed by

Nobody yet. Be the first: `wp2next contribute`.

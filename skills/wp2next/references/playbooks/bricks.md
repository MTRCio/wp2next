# Bricks playbook

Status: stub
Applies to: Bricks (a theme, not a plugin); versions not checked
Last checked: 2026-12 (public knowledge only)

> **Stub: needs contribution.** Detection signals below come from public knowledge and are
> **UNVERIFIED** (checked 2026-12). Nobody has migrated a site built with Bricks using wp2next and written it up
> yet. Confirm each signal on the site, keep notes in `.wp2next/notes/bricks.md` (from `_template.md`)
> and contribute them with `wp2next contribute`.

## Detect

- **Theme**: `template` = `bricks` (usually with a `bricks-child` stylesheet).
- **Post meta**: `_bricks_page_content_2` (page elements), `_bricks_page_header_2`, `_bricks_page_footer_2`, `_bricks_editor_mode` = `bricks`.
- **Rendered HTML**: element classes `brxe-<element>` (e.g. `brxe-section`, `brxe-container`, `brxe-heading`) and IDs `brxe-<id>`; body class `bricks-is-frontend`; CSS in `wp-content/uploads/bricks/css/`.

Run the checks in `index.md` (they include this builder's keys and classes).

## Where content lives

- Page body: `_bricks_page_content_2` (serialized array of flat elements with `parent` / `children` IDs).
- Templates (header, footer, section, popup): `bricks_template` posts with conditions.
- Global classes, colors and settings: options `bricks_global_classes`, `bricks_color_palette`, `bricks_global_settings`.

## Export and conversion recipe

Until someone contributes a tested recipe, use the route that does not depend on the builder's
data format:

1. Export with `references/export-wp.py` for posts, menus, media, SEO and forms. It does **not** export
   `_bricks_page_content_2`; add the key to the exporter's post-meta query only if you plan to parse it.
2. Extract page content from the rendered pages with `extract-fixtures.ts`, following
   `php-template-themes.md` (rewrite `walk()` for this builder's section/row/column/module markup).
3. Map each builder element type you meet to a page-builder object; list the element types in the
   phase 1 findings first so the schema covers them.
4. Record what worked in `.wp2next/notes/bricks.md` and run `wp2next contribute` afterwards.

## Parity traps

- UNVERIFIED: global classes can be shared across many elements; map them to tokens or shared components, not per-element CSS.
- Needs contribution: add what you hit in phase 9.

## Gotchas

- UNVERIFIED: Bricks may render inline styles or external files depending on its CSS loading setting; check which before reading CSS from the page.
- Needs contribution.

## Evidence

- None yet. Add builder, theme, WordPress and wp2next versions, page counts and the read-only
  commands that confirmed the signals.

## Contributed by

Nobody yet. Be the first: `wp2next contribute`.

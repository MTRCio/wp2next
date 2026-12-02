# Oxygen playbook

Status: stub
Applies to: Oxygen Builder classic (plugin `oxygen`, up to 4.x); Oxygen 6 is a different product and is not covered; versions not checked
Last checked: 2026-12 (public knowledge only)

> **Stub: needs contribution.** Detection signals below come from public knowledge and are
> **UNVERIFIED** (checked 2026-12). Nobody has migrated a site built with Oxygen using wp2next and written it up
> yet. Confirm each signal on the site, keep notes in `.wp2next/notes/oxygen.md` (from `_template.md`)
> and contribute them with `wp2next contribute`.

## Detect

- **Plugin**: `oxygen` (it disables the theme, so `template` is often an unused default theme).
- **Post meta**: `ct_builder_json` (4.x) or `ct_builder_shortcodes` (older); `ct_other_template`, `ct_template_type`.
- **Rendered HTML**: classes `ct-section`, `ct-div-block`, `ct-text-block`, `oxy-<component>`; IDs like `section-12-34`, `div_block-5-34`; body class `oxygen-body`; CSS in `wp-content/uploads/oxygen/css/`.

Run the checks in `index.md` (they include this builder's keys and classes).

## Where content lives

- Page body: `ct_builder_json` / `ct_builder_shortcodes` post meta.
- Templates (headers, footers, archive layouts, reusable parts): `ct_template` posts.
- Global colors, fonts and selectors/classes: Oxygen options (`ct_global_settings`, `ct_components_classes`; UNVERIFIED).

## Export and conversion recipe

Until someone contributes a tested recipe, use the route that does not depend on the builder's
data format:

1. Export with `references/export-wp.py` for posts, menus, media, SEO and forms. It does **not** export
   `ct_builder_json` / `ct_builder_shortcodes`; add the key to the exporter's post-meta query only if you plan to parse it.
2. Extract page content from the rendered pages with `extract-fixtures.ts`, following
   `php-template-themes.md` (rewrite `walk()` for this builder's section/row/column/module markup).
3. Map each builder element type you meet to a page-builder object; list the element types in the
   phase 1 findings first so the schema covers them.
4. Record what worked in `.wp2next/notes/oxygen.md` and run `wp2next contribute` afterwards.

## Parity traps

- UNVERIFIED: since the WP theme is disabled, every visible style comes from Oxygen; `base.css` must come from Oxygen's global CSS, not the theme.
- Needs contribution: add what you hit in phase 9.

## Gotchas

- Confirm whether the site is Oxygen classic or Oxygen 6 before using this playbook; the data formats differ.
- Needs contribution.

## Evidence

- None yet. Add builder, theme, WordPress and wp2next versions, page counts and the read-only
  commands that confirmed the signals.

## Contributed by

Nobody yet. Be the first: `wp2next contribute`.

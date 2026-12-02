# Beaver Builder playbook

Status: stub
Applies to: Beaver Builder plugin (lite and paid), Beaver Themer, Beaver Builder Theme; versions not checked
Last checked: 2026-12 (public knowledge only)

> **Stub: needs contribution.** Detection signals below come from public knowledge and are
> **UNVERIFIED** (checked 2026-12). Nobody has migrated a site built with Beaver Builder using wp2next and written it up
> yet. Confirm each signal on the site, keep notes in `.wp2next/notes/beaver-builder.md` (from `_template.md`)
> and contribute them with `wp2next contribute`.

## Detect

- **Plugins / theme**: `beaver-builder-lite-version` or `bb-plugin`; Themer `bb-theme-builder`; theme `bb-theme`.
- **Post meta**: `_fl_builder_enabled` = `1`; `_fl_builder_data` (serialized PHP array of nodes: rows, column groups, columns, modules); `_fl_builder_data_settings`; drafts in `_fl_builder_draft`.
- **Rendered HTML**: body class `fl-builder`; markup `fl-row`, `fl-col-group`, `fl-col`, `fl-module fl-module-<type>`, `fl-node-<id>`; CSS/JS cache in `wp-content/uploads/bb-plugin/cache/<ID>-layout.css`.

Run the checks in `index.md` (they include this builder's keys and classes).

## Where content lives

- Page body: `_fl_builder_data` (serialized PHP). `post_content` holds a rendered HTML copy that may be stale.
- Saved rows, columns, modules and templates: `fl-builder-template` posts.
- Themer headers, footers and parts: `fl-theme-layout` posts with location rules.
- Global settings: `_fl_builder_settings` option (UNVERIFIED).

## Export and conversion recipe

Until someone contributes a tested recipe, use the route that does not depend on the builder's
data format:

1. Export with `references/export-wp.py` for posts, menus, media, SEO and forms. It does **not** export
   `_fl_builder_data`; add the key to the exporter's post-meta query only if you plan to parse it.
2. Extract page content from the rendered pages with `extract-fixtures.ts`, following
   `php-template-themes.md` (rewrite `walk()` for this builder's section/row/column/module markup).
3. Map each builder element type you meet to a page-builder object; list the element types in the
   phase 1 findings first so the schema covers them.
4. Record what worked in `.wp2next/notes/beaver-builder.md` and run `wp2next contribute` afterwards.

## Parity traps

- UNVERIFIED: row and module spacing is generated per node into the cache CSS (`.fl-node-<id>`); read computed styles.
- Needs contribution: add what you hit in phase 9.

## Gotchas

- Serialized PHP needs a PHP-unserialize parser (or run `wp eval` read-only in Local); do not regex it.
- Needs contribution.

## Evidence

- None yet. Add builder, theme, WordPress and wp2next versions, page counts and the read-only
  commands that confirmed the signals.

## Contributed by

Nobody yet. Be the first: `wp2next contribute`.

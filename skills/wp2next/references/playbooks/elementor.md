# Elementor playbook

Status: stub
Applies to: Elementor (free) and Elementor Pro; versions not checked
Last checked: 2026-12 (public knowledge only)

> **Stub: needs contribution.** Detection signals below come from public knowledge and are
> **UNVERIFIED** (checked 2026-12). Nobody has migrated a site built with Elementor using wp2next and written it up
> yet. Confirm each signal on the site, keep notes in `.wp2next/notes/elementor.md` (from `_template.md`)
> and contribute them with `wp2next contribute`.

## Detect

- **Plugins**: `elementor`, `elementor-pro` in `active_plugins`. Hello Elementor theme (`hello-elementor`) is common but optional.
- **Post meta**: `_elementor_data` (JSON array of sections/containers → columns → widgets), `_elementor_edit_mode` = `builder`, `_elementor_version`, `_elementor_page_settings`, `_elementor_css`.
- **Rendered HTML**: body classes `elementor-default`, `elementor-kit-N`, `elementor-page elementor-page-N`; markup `elementor-section`, `elementor-column`, `elementor-widget-<type>`, and `e-con` / `e-flex` for the newer flexbox containers; `<meta name="generator" content="Elementor …">`.
- **Files**: generated CSS in `wp-content/uploads/elementor/css/post-N.css` (per page) and `post-<kit>.css` (global kit).
- **Active check**: `_elementor_edit_mode` = `builder` on the page **and** `elementor` active **and** `elementor-*` classes in that page's HTML. Stale `_elementor_data` on sites that left Elementor is common.

Run the checks in `index.md` (they include this builder's keys and classes).

## Where content lives

- Page body: `_elementor_data` (post meta), not `post_content` (which may hold a plain-HTML fallback copy).
- Global colors, fonts and spacing: the active kit, an `elementor_library` post whose ID is in the `elementor_active_kit` option.
- Header, footer, single and archive templates (Pro Theme Builder): `elementor_library` posts with display conditions.
- Saved sections and global widgets: `elementor_library` posts.
- Popups (Pro): `elementor_library` posts of type popup; they often hold forms and tracking triggers.

## Export and conversion recipe

Until someone contributes a tested recipe, use the route that does not depend on the builder's
data format:

1. Export with `references/export-wp.py` for posts, menus, media, SEO and forms. It does **not** export
   page `_elementor_data`; add the key to the exporter's post-meta query only if you plan to parse it.
   It **does** read Elementor Pro **form widget configuration** out of `_elementor_data` (pages, posts
   and `elementor_library` popups/templates): `export.json` → `forms.elementor[]` holds each widget's
   `form_name`, `email_to` (`null` = the site admin email), `email_subject`, the Email 2 / CC / BCC
   settings, `submit_actions` and the field ids/labels/types. Configuration only; submissions are never
   read. Use it for `FORMS_TO`, per-form subjects and `forms.recipients` in phase 8. UNVERIFIED: not yet
   run against a live Elementor Pro site; if `forms.elementor` is empty but the site has forms, list them
   read-only with
   `q "SELECT post_id FROM wp_postmeta WHERE meta_key='_elementor_data' AND meta_value LIKE '%\"widgetType\":\"form\"%'"`
   and report it via `wp2next feedback`.
2. Extract page content from the rendered pages with `extract-fixtures.ts`, following
   `php-template-themes.md` (rewrite `walk()` for this builder's section/row/column/module markup).
3. Map each builder element type you meet to a page-builder object; list the element types in the
   phase 1 findings first so the schema covers them.
4. Record what worked in `.wp2next/notes/elementor.md` and run `wp2next contribute` afterwards.

## Parity traps

- UNVERIFIED: section/container padding, widget spacing and responsive values come from per-page CSS files and kit variables (`--e-global-*`); read computed styles rather than `_elementor_data` values.
- UNVERIFIED: Elementor's own breakpoints (mobile/tablet/laptop/widescreen) may differ from the theme's; measure `{BP}` from the rendered site.
- Needs contribution: add what you hit in phase 9.

## Gotchas

- Elementor Pro forms keep submissions in their own tables (`wp_e_submissions*`). Those are PII: never read or export them (SKILL.md §5).
- UNVERIFIED: `_elementor_data` is stored JSON-escaped (slashes escaped); decode before parsing.
- Needs contribution.

## Evidence

- None yet. Add builder, theme, WordPress and wp2next versions, page counts and the read-only
  commands that confirmed the signals.

## Contributed by

Nobody yet. Be the first: `wp2next contribute`.

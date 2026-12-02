# Playbooks: which one applies?

A playbook holds what is specific to one way of building a WordPress site: how to detect it, where
its content lives, how to export and convert it, and the parity traps it causes. General lessons
stay in `references/gotchas.md`.

`migrate` phase 1 (Inventory) runs the checks below, picks every playbook that matches (a site can
match two, for example Gutenberg posts plus a page builder for landing pages), and reads them before
phase 3. If nothing matches, or the match is a **stub**, it opens `.wp2next/notes/<builder>.md` in the
project and records lessons there as the build goes; `wp2next contribute` later turns those notes
into a playbook (template: `_template.md`).

Status: **tested** (two or more migrations), **draft** (one migration), **stub** (detection signals
only, from public knowledge, UNVERIFIED; needs contribution).

## Detection signals → playbook

| Signal (strongest first) | Where to look | Playbook | Status |
|---|---|---|---|
| `<!-- wp:` comments in `post_content`; `wp-block-*` classes | DB, rendered HTML | `gutenberg.md` | draft |
| `<div class="wp-site-blocks">`; `wp_template` / `wp_template_part` / `wp_global_styles` posts; theme has `templates/*.html` and `theme.json` | rendered HTML, DB, theme folder | `block-themes-rest.md` (+ `gutenberg.md`) | draft |
| No Local copy; only the live site is reachable | — | `block-themes-rest.md` (REST export section) | draft |
| Published pages with empty or near-empty `post_content`, `_wp_page_template` = `page-*.php`, copy hardcoded in theme PHP | DB, theme folder | `php-template-themes.md` | draft |
| Plugin `elementor` / `elementor-pro`; meta `_elementor_data`, `_elementor_edit_mode` = `builder`; classes `elementor-*`, `e-con` | DB, rendered HTML | `elementor.md` | stub |
| Theme `Divi` or plugin `divi-builder`; meta `_et_pb_use_builder` = `on`; shortcodes `[et_pb_section …]`; classes `et_pb_*` | DB, rendered HTML | `divi.md` | stub |
| Plugin `js_composer`; meta `_wpb_vc_js_status`; shortcodes `[vc_row …]`; classes `vc_row`, `wpb_*` | DB, rendered HTML | `wpbakery.md` | stub |
| Plugins `bb-plugin` / `beaver-builder-lite-version`; meta `_fl_builder_enabled`, `_fl_builder_data`; classes `fl-row`, `fl-module` | DB, rendered HTML | `beaver-builder.md` | stub |
| Theme `bricks`; meta `_bricks_page_content_2`; classes `brxe-*` | DB, rendered HTML | `bricks.md` | stub |
| Plugin `oxygen`; meta `ct_builder_json` or `ct_builder_shortcodes`; classes `ct-section`, `oxy-*` | DB, rendered HTML | `oxygen.md` | stub |
| Theme `Avada` + plugins `fusion-builder` / `fusion-core`; shortcodes `[fusion_builder_container …]`; classes `fusion-*` | DB, rendered HTML | `avada.md` | stub |

All builder signals in the stub rows come from public knowledge and are **UNVERIFIED** (checked
2026-12). Treat a hit as a lead and confirm it on the site.

No playbook yet (record notes and contribute one): ACF flexible-content themes, Breakdance, Thrive
Architect, SiteOrigin Page Builder, Visual Composer (the standalone one), Brizy, Zion. Block-plugin
suites that store regular Gutenberg blocks (Kadence Blocks, Spectra, GenerateBlocks, Stackable,
CoBlocks) start from `gutenberg.md`, plus notes on their own blocks.

## Checks to run (read-only)

Run these in phase 1 with the `q()` helper from `references/commands/migrate.md` §1. Table names
assume the `wp_` prefix; if `wp-config.php` sets another `$table_prefix`, use it.

```bash
# Theme and plugins
q "SELECT option_name, LEFT(option_value, 2000) FROM wp_options
   WHERE option_name IN ('template','stylesheet','active_plugins')"

# Builder meta: which keys exist, on how many published pages and posts
q "SELECT pm.meta_key, COUNT(DISTINCT pm.post_id) n FROM wp_postmeta pm
   JOIN wp_posts p ON p.ID = pm.post_id AND p.post_status = 'publish' AND p.post_type IN ('page','post')
   WHERE pm.meta_key IN ('_elementor_data','_elementor_edit_mode','_et_pb_use_builder','_wpb_vc_js_status',
     '_fl_builder_enabled','_fl_builder_data','_bricks_page_content_2','_bricks_editor_mode',
     'ct_builder_json','ct_builder_shortcodes','fusion_builder_status','_wp_page_template')
   GROUP BY 1"

# Content shape: block comments, builder shortcodes, empty bodies
q "SELECT post_type,
     SUM(post_content LIKE '%<!-- wp:%') gutenberg,
     SUM(post_content LIKE '%[et_pb_section%') divi,
     SUM(post_content LIKE '%[vc_row%') wpbakery,
     SUM(post_content LIKE '%[fusion_builder_container%') avada,
     SUM(LENGTH(TRIM(post_content)) < 50) empty_body,
     COUNT(*) total
   FROM wp_posts WHERE post_status = 'publish' AND post_type IN ('page','post') GROUP BY 1"

# Block theme parts and builder library posts
q "SELECT post_type, COUNT(*) FROM wp_posts WHERE post_type IN ('wp_template','wp_template_part',
     'wp_global_styles','wp_block','elementor_library','et_pb_layout','et_template','fl-builder-template',
     'fl-theme-layout','bricks_template','ct_template','fusion_tb_layout','fusion_tb_section','fusion_element')
   GROUP BY 1"
```

Rendered HTML (works with Local or the live site, and is the only option without a database):

```bash
sig() { curl -skL "$1" | grep -oE '<meta name="generator"[^>]*>|wp-site-blocks|wp-block-[a-z-]+|elementor-kit-[0-9]+|elementor-widget-[a-z-]+|e-con\b|et_pb_[a-z_]+|et-l\b|vc_row|wpb_[a-z_]+|fl-builder|fl-row|fl-module|brxe-[a-z-]+|ct-section|oxy-[a-z-]+|fusion-builder-[a-z-]+|fusion-body|uploads/(elementor|et-cache|bb-plugin|bricks|oxygen|fusion-styles)/' | sed -E 's/[0-9]+$/N/' | sort | uniq -c | sort -rn | head -30; }
sig "https://{LOCAL_SLUG}.local/"; sig "https://{LOCAL_SLUG}.local/<an inner page>/"
```

- **Active, not just present.** Builder meta often survives after the plugin is deactivated or the
  site was rebuilt in another tool. Trust a signal only if the plugin is in `active_plugins` (or the
  theme is `template`/`stylesheet`) **and** the rendered HTML shows its classes on that page.
- **Mixed sites are normal.** Decide per page and write the result into the phase 1 findings:
  page → source (`gutenberg`, `template`, `<builder>`) → playbook.
- **`export-wp.py` does not export builder data.** It keeps Yoast meta, theme-prefixed meta,
  `_wp_page_template`, `_thumbnail_id` and `_elementor_edit_mode` only. For a builder page, either
  add the builder's meta key to the exporter's meta query or extract from the rendered page with
  `extract-fixtures.ts` (see `php-template-themes.md`). The rendered route is version-proof and is
  the safer default when the playbook is a stub.

## No match, or a stub

1. Say so in the phase 1 findings, with the signals you did see.
2. Create `.wp2next/notes/<builder>.md` in the project from `_template.md`. Write placeholders
   (`{DOMAIN}`, `{LOCAL_SLUG}`, GTM-XXXXXXX), never client names, from the first line, so the notes
   can be shared later without editing.
3. Add a bullet whenever something about this builder costs time: symptom, cause, fix.
4. At cutover (or any time), run `wp2next contribute` to turn the notes into a playbook PR.

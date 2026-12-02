# Gutenberg (block editor) content playbook

Status: draft
Applies to: pages and posts written in the block editor, on classic or block themes. WordPress 6.x.
Last checked: 2026-12

For the theme layer of a block theme (`wp-site-blocks`, `theme.json`, templates) also read
`block-themes-rest.md`. For blocks from suites such as Kadence, Spectra, GenerateBlocks or CoBlocks,
start here and add notes on their blocks.

## Detect

- **Post content**: `<!-- wp:paragraph -->`, `<!-- wp:group {…} -->` comments in `post_content`.
- **Rendered HTML**: `wp-block-*` classes (`wp-block-group`, `wp-block-columns`, `wp-block-cover`).
- **Post types**: `wp_block` (synced patterns, formerly reusable blocks) holds shared content referenced
  by `<!-- wp:block {"ref":N} /-->`.
- **Check**: `post_content LIKE '%<!-- wp:%'` per page (query in `index.md`). A page can mix blocks
  with a `<!-- wp:html -->` or `<!-- wp:shortcode -->` block that hides a plugin's output.

## Where content lives

- Page body: `post_content` (block comments with JSON attributes, plus saved HTML).
- Block attributes that never reach the saved HTML: some typography, alignment and layout settings
  live only in the comment JSON (see Gotchas).
- Synced patterns: `wp_block` posts, resolved at render time.
- Styles: theme CSS, `wp_global_styles` (block themes), the Customizer's `custom_css` post, and
  per-block inline styles in the saved HTML.

## Export and conversion recipe

1. Export with `references/export-wp.py` as-is (phase 1). `post_content` comes with the block comments.
2. Convert in `packages/sanity/scripts/wp-to-sanity.ts` (phase 7, `references/commands/migrate.md`):
   - Parse with `@wordpress/block-serialization-default-parser`.
   - Map layout blocks (cover, columns, group, media-text, sliders, forms, maps, query/post grids) to
     page-builder objects; one Sanity object type per block kind found in the phase 1 inventory.
   - Convert prose with `@portabletext/block-tools` `htmlToBlocks` plus `jsdom`.
   - Resolve `wp:block` refs to the `wp_block` post's content before mapping.
   - Rewrite `https://{LOCAL_SLUG}.local/…` and `https://{DOMAIN}/…` links to relative paths; image
     URLs become asset refs (strip the `-WxH` suffix to reach the original upload).
3. Run a completeness check (below) on every page, then seed with `references/seed-upsert.ts`.

## Parity traps

- **`em`-based sizes resolve against the ambient font size.** When a WP `Nem` value sits on a `div`
  but your element is inside a `ul` or `p` with a different font-size, use `calc(N * var(--fs))`.
  Also check how `--fs` steps at each WP breakpoint.
- **Customizer CSS keyed on `.wp-container-N` is often dead.** WP renumbers those classes, so the
  "intended" design (for example header styling keyed on `.wp-container-N`) may not be what's live.
  Reproduce the live render, flag the intended one in CLAUDE.md, and let the client decide.
- **Leave form fields' `border` and `background` unset** when WP left them to the browser (CoBlocks,
  Contact Form 7 defaults). Setting either drops Chrome's native field rendering. Computed styles
  still match, so `compare.py` won't show it; only a screenshot will.
- **Group, column and paragraph layout quirks** (flex groups, `content-box` columns, empty `<p>`s
  as flex items, loose `<br>`s, linked images in inline-block `<a>`): see `block-themes-rest.md`
  Parity traps. They come from core block CSS, so they apply on classic themes too.

## Gotchas

- **WordPress texturizes when it renders, not in the database.** The DB has `'`, `"`, ` - ` and
  `...`, while the live page shows ’ “ ” – …. Apply a `texturize()` pass in the converter to Portable
  Text spans *and* to plain copy fields (titles, headings, list items).
- **Paragraph-level typography** (`"style":{"typography":{"fontWeight":"600"}}`) lives in block
  attributes, not in the HTML. The converter must turn it into `strong` marks.
- **Whitespace-only links** (`<a href="…"> </a>`): when unwrapping them, keep the space.
- **Converter completeness check:** compare the word set of each source page to the converted
  output and fail on any missing word. It caught `htmlToBlocks` silently flattening a `<blockquote>`
  that held headings and lists.
- **Duplicate media:** WP libraries often hold byte-identical uploads under different names. Dedupe
  seeded assets by SHA-1 as well as by original filename.

## Evidence

- Lessons above come from wp2next builds on Gutenberg content (classic and block themes), WordPress
  6.x, before v2.0.0 of this skill. Exact builder/plugin versions were not recorded; add them when you
  update this playbook.

## Contributed by

wp2next maintainers.

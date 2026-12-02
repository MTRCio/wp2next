# PHP template themes (copy hardcoded in templates), and Foundation/float layouts

Status: draft
Applies to: classic themes whose page copy lives in `page-*.php` templates; Foundation 6 or other
float-based CSS. WordPress 5.x–6.x.
Last checked: 2026-12

The rendered-page extraction recipe here is also the safe default for any page builder whose
playbook is still a stub: it reads the final DOM, so it does not depend on the builder's data format.

## Detect

- **DB**: published pages with empty or near-empty `post_content`, and `_wp_page_template` set to a
  `page-*.php` file (queries in `index.md`).
- **Theme folder**: `page-<slug>.php` / `template-*.php` files with literal headings and paragraphs.
- **Foundation**: `foundation.min.css` / `foundation.css`, classes `grid-x`, `cell`, `top-bar`,
  `large-6`, breakpoint at `64em`.
- **ACF-driven templates** (content in post meta, a `_<field>` meta key holding `field_…` next to each
  value) are a related case with no playbook yet; the extraction recipe below still works.

## Where content lives

- Copy: PHP templates in the theme (and its parent), sometimes with `get_field()` / `get_theme_mod()`
  values mixed in.
- Chrome: `header.php`, `footer.php`, `theme_mods_{stylesheet}`, nav menus, widgets, and the
  Customizer's `custom_css` post (often the real design layer).
- SEO: Yoast meta, but the rendered `<title>` and meta description are the final values.

## Export and conversion recipe

Extract content from the rendered pages; don't hand-type it.

1. Copy `references/extract-fixtures.ts` to `apps/web/scripts/` and rewrite its `walk()` for the
   theme's section markup (every `TODO(theme)` block). It loads every page in Playwright at 1440 and
   again at 390.
   - Copy comes out byte-exact (curly quotes included).
   - Background image, size and position are read from **computed styles**; pairing the two passes
     gives the ≤640 art-direction image.
   - The output is a typed `packages/sanity/src/fixtures/pages.generated.ts`, so `pnpm typecheck`
     validates it against the projection types. It is the seed source too.
2. Things the walker has to handle:
   - JS-built galleries rewrite their markup before `load`. Read their order from
     `content/rendered/*.html`.
   - Hand-typed theme links (`/About Us/`) need canonicalizing, plus a redirect from the old form.
   - The rendered `<title>` and meta description are the final Yoast values, so take them rather
     than `_yoast_wpseo_*`.
   - Unclosed tags (`<h2>…<h2>`) nest the following paragraph inside a heading. Split them, and
     record it as a departure.
3. Model repeated partials once: a document type (e.g. `service`) for card grids, and a Site
   Settings group for a shared CTA band. Blocks are then markers resolved in GROQ (and in the
   fixture resolver).
4. Ship `references/check-queries.ts` as `packages/sanity/scripts/check-queries.ts`. It deep-compares
   GROQ output with the fixture output for every page, so swapping the loaders to Sanity is provably
   a no-op.
5. Once editors use the Studio, the seed is a one-time import: `upsert()` still patches each
   `pageBuilder` whole.

## Parity traps

- **Foundation breakpoint**: `large` = 64em (1024), and its `max-width:64em` blocks **include 1024**.
  Some values step at 1025, and at exactly 1024 drawer-only styles can leak onto the desktop nav.
  Check 1024 itself.
- **Floated full-width header over the hero** (`.top-bar {float:left; width:100%}`): any section
  with `overflow:hidden` becomes a BFC and lays out *beside* the float at 0 width. Use
  `overflow: clip`.
- **Foundation's base `img {height:auto}` beats `width`/`height` attributes.** For data-driven
  heights without inline styles, generate a small module (`[data-h="193"] {height:193px}` for
  80–400), like `Focal.module.css`.
- **Background images without inline styles**: a positioned `<picture>` where `object-fit: cover |
  none` and `object-position` reproduce `background-size: cover | auto` and `background-position`.
  `vw`-sized backgrounds become an absolutely placed `<img>` with that width. For `fit: natural`,
  don't use a srcset: the intrinsic size must stay at 1x.
- **Gravity Forms legacy markup**: list-item fields collapse their margins (the first field's top
  margin, each input's bottom margin, the last checkbox's margin); inline-block half fields keep
  theirs. Flex rows don't collapse, so encode the result. The choice list is 16px wider than its
  field.
- **Theme CSS written with curly quotes** (`font-family: “Some Serif”`) is invalid. Unloaded webfont
  names can still resolve on macOS: Chrome mapped an unloaded serif webfont name to a similarly named
  system font. Measure text widths in Playwright before claiming what WP "really" renders.
- **Justified-rows gallery plugins**: greedy-break below a target row height. Reading the plugin's
  row height and gap settings and reproducing them matched the original exactly. Size tiles with
  `width`/`height` attributes and `flex: 0 1 auto` so rows scale down.

## Gotchas

- **`probe-diff.py`** (`references/`): one line per page with the doc-height delta and the probes off
  by more than 0.5px. Faster to scan than `compare.py`.
- **Many "diffs" are probe mismatches** (a selector matching a different element on each side). Fix
  the `data-parity` placement before chasing pixels.
- **axe-core can be injected from cdnjs into a Playwright page** (`addScriptTag`) for a 15-page ×
  2-width scan in about a minute.
- **tsx + `page.evaluate`**: esbuild's keepNames wraps named functions in `__name()`, which doesn't
  exist in the page. Add `await page.addInitScript("window.__name = (f) => f")` (also in
  `references/gotchas.md`).

## Evidence

- Learned on one template-hardcoded Foundation 6 theme with Gravity Forms and a justified-rows
  gallery plugin, WordPress 6.x, before v2.0.0 of this skill. Exact versions were not recorded.

## Contributed by

wp2next maintainers.

# <Builder or theme type> playbook

<!--
Copy this file to references/playbooks/<slug>.md (lowercase, dashes) and fill every section.
`wp2next contribute` does this for you from your migration notes.

Rules (scripts/scrub-check.py enforces most of them):
- No client information: no domain, site name, project code, Local slug, repo, Vercel or Sanity names,
  tag IDs, emails, phone numbers, people's names, IPs, absolute paths or secrets.
- Use the placeholders from SKILL.md §7: {DOMAIN}, {LOCAL_SLUG}, {code}, {DISPLAY_NAME}, {REPO_DIR}, GTM-XXXXXXX.
- Write what you saw, on which versions. Mark anything you did not check yourself as UNVERIFIED.
- Short bullets. One lesson per bullet: the symptom, the cause, the fix.
-->

Status: stub | draft | tested
<!-- stub = detection signals only, nobody has migrated one with wp2next yet.
     draft = one migration used it. tested = two or more migrations, or a maintainer re-checked it. -->
Applies to: <builder/theme name> <version range seen>, WordPress <version range seen>
Last checked: <YYYY-MM>

## Detect

How to tell this is the right playbook. Give signals for each source, strongest first.

- **Plugins / theme** (`active_plugins`, `template`, `stylesheet` in `wp_options`): `<slug>`
- **Post meta** (`wp_postmeta.meta_key`): `<key>` (what its value looks like)
- **Post content**: `<shortcode or block-comment pattern>`
- **Rendered HTML**: body classes `<class>`, markup classes `<class>`, `<meta name="generator">` value,
  asset paths such as `wp-content/uploads/<dir>/`
- **Check that it is active**: <how to rule out stale data from a deactivated plugin>

## Where content lives

- Page body: <post_content / post meta / template files / builder library posts>
- Header, footer and global parts: <theme builder posts, widgets, Customizer, options>
- Styles: <generated CSS files, global settings, per-page custom CSS>
- Reusable parts: <library/template post types, global widgets, synced patterns>

## Export and conversion recipe

Steps that worked, with commands. Say which wp2next files you copied and what you changed.

1. Export: <export-wp.py as-is / extra meta keys added / REST / rendered HTML via extract-fixtures.ts>
2. Convert: <parser, mapping of builder elements to page-builder objects, what became Portable Text>
3. Seed and check: <completeness check, counts>

## Parity traps

Layout and rendering differences that showed up in phase 9, with the fix.

- <symptom> → <cause> → <fix>

## Gotchas

Everything else that cost time (tooling, data quirks, plugin behavior).

- <symptom> → <cause> → <fix>

## Evidence

- Versions: <builder x.y, theme x.y, WordPress x.y, PHP x.y, wp2next x.y.z, Next.js x.y>
- Pages migrated: <count and kinds, e.g. 14 pages, 30 posts, 2 forms; no names>
- Commands or queries that confirmed the detection signals: <read-only commands, no output that names the site>

## Contributed by

<optional public handle, e.g. @your-github-handle. Never the client or the site.>

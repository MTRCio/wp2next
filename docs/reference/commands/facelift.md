# wp2next facelift

A new visual design for a migrated site that keeps the content, page structure, URLs, SEO, forms and tracking.

| | |
|---|---|
| Synopsis | `wp2next facelift [site \| /<url-path>/]` (Claude desktop and Claude Code plugin: `/wp2next:facelift`; Codex: `$wp2next facelift`; Cursor: `/wp2next facelift`) |
| Changes code | Yes, on branch `wp2next/facelift`. It merges only after your explicit yes |
| Touches outside services | It asks before pushing, deploys to a preview first, and asks again before promoting to production. A real test submission per form is part of the checks |
| Reads | `wp2next.json`, the saved copy of every WordPress page (`content/rendered/`), the current site, `packages/brand` |
| Writes | `apps/web/PRODUCT.md`, `apps/web/DESIGN.md` (and a "before" copy), `tokens.css` and component styles, reports; `mode: "facelift"`, `breakpoint` and `departures` in `wp2next.json`; the project `CLAUDE.md` |

**Powered by Impeccable.** A facelift is built end to end on
[Impeccable](https://github.com/pbakaus/impeccable), a free, open-source (Apache-2.0) design skill
by [Paul Bakaus](https://www.paulbakaus.com). It's an independent project, not made by or affiliated
with MTRC or wp2next; wp2next uses it as a companion skill. Where else wp2next uses it, and how
to install it: [Impeccable in the companion skills
guide](../../guides/companion-skills.md#impeccable-design-reviews-and-redesigns).

## What it does

A facelift replaces the look; the old design is evidence to replace, not something to refine (that's
[`polish`](polish.md)). It changes the **site**, not the **brand**: the logo, brand colors and fonts
in `packages/brand` stay unless you ask for a brand change.

Before it starts, it tells you exactly what stays and what changes, and waits for your yes:

- **Stays:** every URL, all copy and headings, page order and navigation, titles, descriptions,
  canonicals, structured data, forms and their fields, tracking events, the Sanity schema and content.
- **Changes:** colors, type, spacing, layout, how components look, image treatment, motion, and the
  desktop breakpoint if you want.

Then:

1. **Product truth** (`apps/web/PRODUCT.md`, written by Impeccable's `init`): who the site is for,
   the top visitor tasks, the primary action, tone, fixed brand assets. Seeded from the site; nothing
   invented.
2. **Records the current design:** Impeccable's `document` writes `apps/web/DESIGN.md`, and wp2next
   keeps a copy as the "before" (`apps/web/.impeccable/DESIGN.before.md`).
3. **Baselines** on the side: a [`critique`](critique.md), an [`audit`](audit.md) and screenshots.
4. **Two or three directions** (name, mood, palette, type pair, a hero sketch) for you to pick from,
   from Impeccable's redesign flow (optionally after its `shape` brief). The chosen one replaces
   `apps/web/DESIGN.md`, is piloted on one page first and is reviewed with you at 390 and 1440 px.
5. **Builds the new look** in order: tokens, header/nav/footer, shared components, blocks, templates.
   Schema, queries, copy, routes, metadata, sitemap, robots, redirects, forms, analytics and the
   consent banner are not touched; a design that needs one of those changed stops and asks.
6. **Finish passes:** [`polish`](polish.md) (the desktop-pixel guard is off in facelift mode; the
   content guard stays on), plus Impeccable's `harden`, `adapt` and `optimize` passes (error states
   and edge cases, phones and tablets, speed).
7. **Verifies content parity instead of pixel parity:** every WordPress URL still answers (200 or one
   permanent redirect); each page has the same headings, copy, links, structured data, title,
   description, canonical and forms; an SEO preservation checklist; forms reach every destination;
   analytics and consent behave as before; critique and audit scores beat the baselines.
8. **Review:** before/after screenshots, the content-parity summary, the SEO checklist, the score
   change and the departure list. You decide whether to merge.

The facelift itself is recorded as one intentional departure; any approved content, URL, metadata or
behavior change gets its own entry.

**Two ways in:** run it on a finished port, or choose `facelift` as the mode during
[`migrate`](migrate.md), which then builds straight to the new design.

**Without Impeccable** (not installed, or `quality.useImpeccable` is `false`), each step has a
built-in fallback: `PRODUCT.md` and the "before" design are written by hand from the site, the
directions are proposed as token sets, and the finish passes use the polish and audit checklists.
wp2next's own rules (tokens only, no inline styles, shared components) apply either way and win over
any Impeccable suggestion.

## Arguments and options

| Argument | Effect |
|---|---|
| (none) or `site` | The whole site |
| `/<url-path>/` | Pilot the new look on one page or section first |

## Examples

<!-- tools -->
**Claude desktop**
```text
/wp2next:facelift
```
**Claude Code (terminal)**
```text
/wp2next:facelift
```
**Codex**
```text
$wp2next facelift
```
**Cursor**
```text
/wp2next facelift
```
<!-- /tools -->

- `wp2next facelift /`: pilot the new direction on the home page.
- Plain language: "redesign the site, keep the content and pages".

## Related

- [Facelift guide](../../guides/facelift.md) · [New design (optional extra)](../../start/optional/new-design-facelift.md)
- [`polish`](polish.md) · [`critique`](critique.md) · [`audit`](audit.md) · [`migrate`](migrate.md) (facelift mode)
- [Companion skills: Impeccable](../../guides/companion-skills.md#impeccable-design-reviews-and-redesigns)
- [Brand guide (optional extra)](../../start/optional/brand-guide.md)
- Agent instructions: [`references/commands/facelift.md`](../../../skills/wp2next/references/commands/facelift.md)

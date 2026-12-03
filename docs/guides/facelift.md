# Facelift: new design, same site

> [!NOTE]
> For people running migrations (freelancers, agencies, developers). Moving your own site? See the [plain-language version](../start/optional/new-design-facelift.md).

A facelift rebuilds the site with a **new visual design** while keeping everything that makes it work:
the content, the pages, the URLs, the search setup, the forms and the tracking. Visitors and Google see
the same site, and it looks new.

## Which mode should I pick?

`migrate` asks for one of three modes (`parity.defaultMode` in config sets your default).

| Mode | What you get | Pick it when |
|---|---|---|
| **pixel** | Desktop pages match the old site pixel for pixel. Phone and tablet layouts are redesigned. | The client likes the current look, or you need a provable "nothing changed" move |
| **faithful** | Same content, structure and brand. Small cleanups allowed; no pixel checks. | The look is fine but the old theme has quirks not worth copying |
| **facelift** | Same content and pages, new visual design. | The site looks dated, the client wants a refresh, or the old design has real usability or accessibility problems |

A facelift takes longer than pixel or faithful. It needs design decisions and the client's approval
before the build. If the client hasn't asked for a new look, start with faithful. You can facelift
later.

## What stays and what changes

**Kept:**

- All page copy, images and documents
- The page list and navigation structure
- Every URL, so search rankings and links keep working
- Page titles, meta descriptions and other search metadata
- Forms: same fields, same recipients
- Tracking: same events and tags
- Accessibility, which should get better and never worse

**Replaced:**

- Colors, fonts, spacing and layout
- How sections and components look
- Images used purely for decoration, if the new design calls for it

Anything outside this list, such as merging two pages or rewriting copy, is a **departure**. wp2next
asks before making one and records it in the project's `CLAUDE.md`.

## What you need

Facelift is built on **Impeccable**, a free, open-source design skill for AI coding assistants by
[Paul Bakaus](https://www.paulbakaus.com)
([github.com/pbakaus/impeccable](https://github.com/pbakaus/impeccable), Apache-2.0). It started
from Anthropic's [frontend-design
skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design) and is an independent
project, not made by or affiliated with MTRC or wp2next; wp2next uses it as a companion skill. Every
Impeccable step below has a built-in fallback, so a facelift still runs without it.
`/wp2next doctor` checks whether it's installed. Where else wp2next uses it:
[Impeccable in the companion skills guide](companion-skills.md#impeccable-design-reviews-and-redesigns).

Install it from your project folder (inside a project, run one-off tools with `pnpm dlx`, not `npx`):

```bash
pnpm dlx impeccable install
```

It asks whether to install for this project or for every project. In Claude Code you can instead run
`/plugin marketplace add pbakaus/impeccable`, then install **Impeccable** from `/plugin` > Discover.
Codex users then approve its hook under `/hooks`. Full options are in
[Impeccable's docs](https://impeccable.style/docs/).

Two things to know (checked 2026-12, [impeccable.style/docs](https://impeccable.style/docs/)):

- **Telemetry is on by default.** It anonymously records which design directions were shown and picked.
  Turn it off with `pnpm dlx impeccable telemetry off` (from the project folder), or set `DO_NOT_TRACK=1`.
- **It installs a hook** that scans UI files after edits. In Claude Code, hooks run even when you deny
  the assistant's own commands, and the first run may download Impeccable's engine. Run
  `/impeccable hooks off` if you don't want that.

## How a facelift runs

Run it as part of a migration (pick **facelift** in `migrate`) or on a site wp2next already ported:

```
/wp2next facelift            # whole site
/wp2next facelift /services/ # one page or section
```

(Codex: `$wp2next facelift`. In other tools, just ask for "wp2next facelift".)

The steps:

A note on files first. The site has two `DESIGN.md` files. The one at the top of the repository is
generated from your brand package (logo, brand colors, fonts) and nobody edits it by hand. The one in
`apps/web/` describes the website's own design, and that is the only one a facelift writes. wp2next
runs Impeccable inside `apps/web` for that reason and checks afterwards that the top one is untouched.
A facelift changes the website's look, not your brand; changing the brand itself is a separate,
signed-off decision.

1. **Describe the product.** Impeccable's `init` writes `PRODUCT.md`: who the site is for, what it
   needs to do and any brand rules. wp2next fills it from the WordPress content and asks you to confirm.
2. **Record the current look.** Impeccable's `document` writes `apps/web/DESIGN.md`, a description
   of the existing design. This is the "before" reference.
3. **Baseline reviews.** `critique` (design and usability) and `audit` (accessibility, performance,
   responsive layout) score the current site. Reports are saved in `.impeccable/reports/`.
4. **Choose a new direction.** Impeccable proposes a new visual direction that keeps the content and
   structure. **You (and the client) approve it before any code changes.** The new direction replaces
   `apps/web/DESIGN.md`.
5. **Build.** The new design goes into the site's design tokens (`tokens.css`) and shared components,
   following the same rules as every wp2next build: no inline styles, no one-off markup, every button,
   image and form field through a shared component. Each piece is reviewed on the private
   `/components/` page (a catalog of the site's building blocks, hidden from search engines and
   switched off on the live site) before it goes into a page. Where an Impeccable suggestion breaks
   these rules, wp2next rewrites it to fit.
6. **Finish.** Impeccable's `polish`, `harden` (error states, edge cases), `adapt` (phones and tablets)
   and `optimize` (speed) passes.
7. **Re-check.** `critique` and `audit` run again, so you can compare before and after.

## How it's checked

A pixel-mode build is checked by comparing screenshots. A facelift can't be, because the point is that
it looks different. Instead, wp2next checks **content parity**:

- Every old URL returns a page (status 200), or a 301 redirect you approved
- Each page has the same headings, the same copy and the same links
- Every form has the same fields and reaches the same places (the email inbox, and HubSpot or
  monday.com if used)
- Titles and meta descriptions match
- Tracking events still fire

Any difference has to be a recorded departure.

## Related commands

You don't need a full facelift to use Impeccable. These run alongside a normal build without blocking
it:

| Command | What it does | Changes code? |
|---|---|---|
| `/wp2next critique [page]` | Design and usability review, saved as a report | No |
| `/wp2next audit [page]` | Accessibility, performance and layout checks, saved as a report | No |
| `/wp2next polish [page]` | Small refinements on a separate branch, for you to review and merge | Yes, kept separate |

`polish` doesn't redesign. In pixel mode it won't change the desktop
layout without your approval.

## Other guides

- [Quick start](quick-start.md)
- [AI environments](ai-environments.md)
- [Accounts and plans](accounts-and-plans.md)
- [MCP servers and CLIs](mcp-and-cli.md)
- [Secrets](secrets.md)
- [Tracking and search](tracking-and-search.md)
- [Compliance checks](compliance.md)
- [Handing the site over](handoff.md)
- [Getting WordPress into Local](wordpress-into-local.md)
- [Facelift](facelift.md)
- [Troubleshooting](troubleshooting.md)

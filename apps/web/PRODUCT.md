# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js 16 (App Router) in `apps/web` (`@wp2next/web`) of the wp2next pnpm workspace, hosted on
Vercel at `wp2next.mtrc.io` (Root Directory `apps/web`, no `vercel.json`). Node 24, pnpm 11.10.0.
CSS Modules with tokens only (no utility classes), the same process rules the skill applies to the
sites it builds. Pages and docs are rendered at build time from this repo's markdown (`docs/**/*.md`,
the changelog, CONTRIBUTING and the command list); there is no CMS. Brand values come from
`packages/brand`. The site has no forms; support runs through GitHub issues.

## Users

Two primary audiences, weighted equally; the site gives each a clear path from the first screen.

- **WordPress site owners:** usually small-business owners, often not developers, running a site
  on WordPress and deciding whether to move off it. Their job is to decide if the move is safe,
  what it costs, and how to start, possibly running it themselves with a coding agent.
- **Freelancers and agencies:** people who rebuild client sites, deciding whether to adopt
  wp2next as their migration process. Their job is to judge whether it is reliable enough to put
  client work on, and how it fits their workflow, accounts and handoff.

Secondary: contributors who add builder playbooks and fixes, and visitors arriving from MTRC.

## Product Purpose

wp2next is an open-source agent skill that moves a WordPress site to Next.js and Sanity on Vercel.
The site exists to win the decision to use it (owners and agencies), get people started, and
show that it works. Success: visitors start a migration (install the skill and run `init` /
`migrate`), completed migrations get reported to the counter, and contributors extend the
builder coverage.

## Positioning

Two claims lead, together:

1. **Verified, not guessed.** The move is measured: pixel or content parity checked page by page,
   every old URL crawled, an SEO parity gate before launch, Lighthouse before and after,
   compliance scanned. A hand rebuild, a builder import or an agency quote asserts quality; wp2next
   shows the checks.
2. **You own everything.** Open source (MIT), your own repo, your own Vercel, Sanity and GitHub
   accounts, and a documented handoff to the client. No platform lock-in and no monthly builder
   fee for the tool itself.

The agent-run process (the Claude desktop app for most people; Claude Code in a terminal, Codex,
Cursor and others) is how it works, not the headline.

## Operating Context

- Visitors evaluate it against hiring an agency, moving to a hosted site builder, or rebuilding by
  hand.
- Using it means: a WordPress copy running in Local, a coding agent with the skill installed, and
  accounts on GitHub, Vercel and Sanity (plus a form email provider). The run is 12 checkpointed
  phases with an interview up front; commands include `init`, `migrate`, `status`, `seo`,
  `compliance`, `handoff` and `report`.
- The docs (`docs/**/*.md`) are the user's operating manual and are published on the site as-is,
  so GitHub and the site read the same.
- Agencies care about client account ownership, handoff and repeatability across many sites.

### Two tracks

The header leads to two tracks with the same facts at different depths.

- **Move my site** (`/start/`, from `docs/start/`), for site owners: seven steps (pick your AI tool,
  install wp2next, create accounts, copy your WordPress site, run `init`, run `migrate`, go live).
  The chosen AI tool switches the commands shown in every later step. Each step gives a plain
  explanation, exactly what to paste, and what "it worked" looks like. Optional steps (password
  manager, analytics, consent banner, forms to a CRM, facelift, compliance scan, brand guide,
  counting your migration) each say what they do and when you would want them. "If it stops"
  covers recovery.
- **Run migrations** (`/guides/` and `/reference/`, from `docs/guides/` and `docs/reference/`),
  for freelancers, agencies and developers: quick start, concepts, guides, one page per command,
  config keys, environment variables and scripts. The agent-facing
  `skills/wp2next/references/commands/` stay separate.

The glossary (`docs/glossary.md`, `/glossary/`) is the single source for terms. The first use of a
glossary term on a page opens a toggletip that links to the full entry; it works on tap and
keyboard, not hover only.

### Routes

| Route | Content |
|---|---|
| `/` | One sentence and the starting points, then one question per band: what happens, the checks, ownership, costs, who made it (with the live counter), common questions, start |
| `/start/…` | Move my site: the seven steps and the optional steps |
| `/guides/…`, `/reference/…`, `/docs/` | Run migrations: guides, command and config reference |
| `/glossary/`, `/faq/` | Glossary and FAQ |
| `/privacy/`, `/terms/`, `/accessibility/` | Legal pages, from `content/legal/` |
| `/brand/`, `/components/` | The site's brand guide and component library (unlinked, noindex; `WP2NEXT_BRAND_ROUTE`, `WP2NEXT_COMPONENTS_ROUTE`) |
| `/api/report`, `/api/count` | Completed-migration counter |

## Capabilities and Constraints

- Free and open source (MIT), an MTRC open-source project. Running a site has third-party costs
  (Vercel, Sanity, email, agent plan) that the docs state with dates; the site must not imply the
  whole stack is free.
- Three migration modes: pixel parity, faithful, facelift.
- The completed-migration counter reads `/api/count` (endpoint reports plus GitHub issues labeled
  `migration-completed`); reports are opt-in and anonymous unless the client agreed to be shown.
  The report store is in-memory until a durable store is added (`src/lib/store.ts`).
- Builder coverage varies: Gutenberg, PHP-template themes and block themes have playbooks; Elementor,
  Divi, WPBakery, Beaver Builder, Bricks, Oxygen and Avada are starter playbooks that need
  contributions. The site states coverage honestly.
- Analytics and consent: GA4 through GTM with a built-in banner (no third-party CMP). The banner
  opens only for visitors in the EU/EEA, the UK and Switzerland (nothing loads until they accept);
  everyone else has analytics on by default with an opt-out; Global Privacy Control counts as an
  opt-out; "Cookie settings" in the footer reopens the choice for everyone. Google signals and ads
  personalization are off, retention is 14 months. Details: `analytics/README.md`.

## Brand Commitments

- Name: **wp2next** (lowercase).
- Credited as an MTRC open-source project, with the MTRC logo for attribution only (footer credit
  linking to mtrc.io). The site has its own components and its own `packages/brand`; the repo
  builds without private registries.
- **One signal color: MTRC orange `#FF4F00`**, used once per view, on the primary action.
- **Calm over clever:** visitors are often already overwhelmed by their WordPress site; the design
  lowers that load rather than adding to it. No metaphor as the organizing idea, and no packing or
  shipping language ("packed", "delivered", "carrier", "freight", "move order"). Plain words stay:
  "move" as a verb ("Move my site", "the move") and "inventory" as the skill's phase 1 name.
- Voice: plain language for non-developers, precise about what is checked and what is not
  verified, no hype.

## Evidence on Hand

- **Track record:** wp2next was built for bulk migrations of about 45 WordPress sites. Say it in
  those words; no company or client is named, and no client site, screenshot or detail from that
  work appears.
- **Live counter:** completed migrations reported since launch.
- The docs, command reference, playbooks and changelog in this repo.
- Absent, never fabricate: testimonials, named customers, logos of clients, benchmark numbers,
  speed or SEO results from real sites, press. Showcase entries appear only after a consented
  report is reviewed.

## Product Principles

1. **Show the check, not the claim.** Every promise links to the check or doc that backs it.
2. **Ownership is the default.** Nothing on the site suggests renting a platform; the visitor's
   accounts and code stay theirs.
3. **Two doors, one truth.** Owners and agencies get their own path, but the same facts, costs and
   limits.
4. **Honest coverage.** State what is proven, what is a starter playbook, and what is unverified.
5. **Practice what it preaches.** The site is built with the stack, rules and checks wp2next
   applies to client sites.

## Accessibility & Inclusion

Target WCAG 2.2 AA, the standard wp2next checks on the sites it builds. Content works for
non-developers: no unexplained jargon on the owner path. Toggletips and pickers work by tap and
keyboard, and status is never shown by color alone.

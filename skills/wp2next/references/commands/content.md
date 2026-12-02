# wp2next content [audit|voice|refresh|alt|meta|faq] [page|all] [--replace] [--include-drafts]

Content work on a migrated (or migrating) site: find stale, thin and broken copy, write a voice guide
from the site's best pages, and draft rewrites, alt text, meta descriptions and FAQ blocks.
**Every change goes into Sanity as a draft. wp2next never publishes**: the client reviews each draft in
Studio and presses Publish. **It never invents facts**: claims, testimonials, numbers, credentials and
prices come from the site or the user, or they are asked for.

Rules, templates and the draft-write recipe: `references/content.md`. Script:
`scripts/content-audit.mjs`. Human guide: `docs/guides/content.md`.

Default mode: `audit`. Default target: `all` for `audit`; for every writing mode, ask which pages
(offer the pages the latest audit ranked worst).

## 1. Modes

| Mode | Reads | Writes | Gate (§2) |
|---|---|---|---|
| `audit` | Sanity export (or `content/wordpress-site/export.json` before Sanity exists), the rendered pages | `.wp2next/content/audit-<YYYY-MM-DD>.md` (+ `.json`) | None (read-only) |
| `voice` | The best existing pages (user picks; default: lowest readability grade without `ai-tells` rows) | `docs/content/voice.md` | None (a doc, not site content) |
| `refresh` | Page content from Sanity, `voice.md`, the fact sheet, audit rows | Sanity drafts; `.wp2next/content/refresh-<date>/` (ledgers, diffs) | Content change |
| `alt` | Images on the target pages (vision) and surrounding text | Sanity drafts (alt fields) | Fill-missing: none. `--replace`: content change |
| `meta` | Page content, WP SEO values in the export, `seo audit` findings | Sanity drafts (SEO fields) | Content change (pre-launch: also `seo parity`) |
| `faq` | Real questions from the user/client, existing copy, Search Console queries if connected | Sanity drafts (FAQ block or document) | Content change |

## 2. Gate

Read `wp2next.json`: `mode`, `parity.signedOff`, `content` (`voiceGuide`, `lastAudit`), `departures`.

| State | Content changes (`refresh`, `meta`, `faq`, `alt --replace`) |
|---|---|
| `mode: pixel`, parity not signed off | Not yet. Copy changes are departures and would break parity. Offer `audit`/`voice` now; run the rest after sign-off. With the user's explicit override, write drafts but record each as a proposed departure and keep it unpublished until sign-off |
| `mode: pixel`, signed off | Allowed. Each published batch is a departure (`wp2next.json` `departures` + CLAUDE.md) |
| `mode: faithful` or `facelift` | Allowed any time after phase 7 (Sanity seeded). Still recorded as departures |
| Before phase 7 (no Sanity yet) | `audit` and `voice` only (from `export.json`). Writing modes wait for Sanity |

Filling **missing** alt text changes nothing visible and fixes an accessibility gap, so `alt` without
`--replace` may run in any mode once Sanity exists. Before launch, run `seo parity` after it: alt
coverage may only go up.

Legal pages (privacy, terms, cookies, accessibility statement, disclaimers) are never rewritten.
Report them; the owner or their lawyer changes them.

## 3. Preconditions

1. Inside a wp2next repo (`wp2next.json` at the root). `SKILL=<abs skill path>`;
   `$S` = `$PY "$SKILL/scripts/secrets.py"` (SKILL.md §1).
2. Writing modes: Sanity is seeded (phase 7 done), `$S has SANITY_DEV_API_TOKEN` and
   `SANITY_STUDIO_PROJECT_ID` succeed, and `packages/sanity/scripts/content-drafts.ts` exists (copy it
   from `references/content.md` §7 the first time, with the user's yes; then `pnpm lint` and `pnpm typecheck`).
3. Read the schema (`packages/sanity/schema`) for field names: SEO fields, image `alt`/`decorative`,
   FAQ types, `liveEdit` types (never write to those: §7 of the reference).
4. Humanizer installed? Check (reference §5 "Detecting"). If not, offer the install once (ask first;
   commands per agent in reference §5). On a no, apply the manual checks in reference §5.
5. Content Releases: only if the user confirms the project's plan includes them (plan availability UNVERIFIED; see `references/content.md` §8). Default:
   drafts.

## 4. Steps per mode

### audit (read-only)

1. Source: after phase 7, export Sanity (reference §1; prints no token). Before, use
   `content/wordpress-site/export.json`.
2. Run:
   ```bash
   D=$(date +%F); mkdir -p .wp2next/content
   node "$SKILL/scripts/content-audit.mjs" audit --input <source> \
     --out .wp2next/content/audit-$D.md --json .wp2next/content/audit-$D.json
   ```
   Options: `--types page,post`, `--thin-words`, `--grade`, `--stale-months`, `--legal-months`,
   `--site-host www.example.com` (Sanity exports: the live host, so absolute internal links are checked),
   `--include-drafts`.
3. Add the manual rows (reference §1): staff, hours, offers, entity consistency, broken images on the
   rendered pages. Append them to the report under "Manual checks".
4. Summarize in chat: counts by severity, the top 10 rows, and the questions for the client (prices,
   dates, staff, offers to confirm). Don't paste the whole report.
5. `$PY "$SKILL/scripts/config.py" set content.lastAudit <YYYY-MM-DD> --project`.

### voice

1. Ask which pages sound most like the business (offer the 3-5 best by readability with no
   `ai-tells`). Ask about readers, words to avoid, and the business's own terms (one short question
   each; skip what the pages already answer).
2. Fill the template (reference §2), citing the page for every rule. Build the fact sheet from the
   site: name, address, phone, hours, founding year, services, service area, credentials stated on the
   site. Each row: value, source page, "unconfirmed".
3. Show it; the user corrects and confirms. Write `docs/content/voice.md` (path from
   `content.voiceGuide`, default `docs/content/voice.md`) and mark it confirmed with name and date.
   Commit it on the current branch only if the user asks.

### refresh

1. Needs a confirmed `voice.md`; offer `voice` first if missing.
2. Per page: build the fact ledger (reference §3), rewrite per reference §4, edit with Humanizer (or
   the manual §5 checks), then run `content-audit.mjs facts` against the original. Resolve every new
   or dropped fact with the user. Collect `[ASK: …]` questions and ask them together.
3. Show the per-page diff (headings and changed sentences) and the facts output. On a yes, add the
   page's edits to the plan file (reference §7).
4. Write drafts (§5 below).

### alt

1. List images on the target pages with no alt (from the audit JSON or a fresh export). Skip images
   already marked decorative.
2. Look at each image and its context; draft alt per reference §6 (decorative → empty alt). Batch them
   into one table: image, page, proposed alt, reason. The user edits or approves the table.
3. Plan file → drafts (§5). `--replace` also proposes changes to existing alt; each needs a yes.

### meta

1. For each target page: current SEO title/description in Sanity, the WP value from the export
   (Yoast/Rank Math meta), `seo audit` findings if any.
2. Draft per reference §6. Keep accurate hand-written WP values. Show a table (page, current,
   proposed, length, reason).
3. Before launch in pixel mode, `seo parity` must still pass or each change is an approved departure.
4. Plan file → drafts (§5). Tell `seo` about it: the next `seo audit` re-reads them after publishing.

### faq

1. Ask where real questions come from (reference §6). Don't generate questions to fill space.
2. Draft Q&A only from the site's copy and the fact sheet; cite the source page for every answer;
   `[ASK: …]` where the answer isn't on the site.
3. Use the schema's FAQ block/type. None? Propose one (a schema change: code, lint, typecheck, Studio
   deploy with the user's yes) or point to `optimize structure`. Visible Q&A only gets FAQPage JSON-LD.
   Never promise rich results (Google removed FAQ rich results in May 2026).
4. Plan file → drafts (§5).

## 5. Writing drafts (all writing modes)

```bash
$S run -- pnpm --filter @{code}/sanity exec tsx scripts/content-drafts.ts --plan .wp2next/content/plan-<date>-<mode>.json --dry-run
# show the output; on the user's yes for this batch:
$S run -- pnpm --filter @{code}/sanity exec tsx scripts/content-drafts.ts --plan .wp2next/content/plan-<date>-<mode>.json
```

- One yes covers one batch. SKIP rows (an existing draft someone else is editing, unanswered
  `[ASK:`, `factsChecked` missing) are reported, never forced.
- Content Releases path (user-confirmed): reference §8; test one document first.
- Never call publish, never delete published documents, never `createOrReplace`.
- After the run, give the user the Studio review list (document title + Studio URL per draft) and
  say: "Nothing is live until you press Publish in Studio. Publishing each document updates the site
  through the revalidate webhook."

## 6. Record and report

- Project CLAUDE.md, section "Content log": date, mode, batch, pages, plan file path, who approved.
- `wp2next.json` `departures`: one entry per batch, e.g.
  `{ "what": "Copy refresh: /about, /services (drafts, batch refresh-2026-12-01)", "why": "audit: stale dates, readability", "approvedBy": "<name>", "date": "<YYYY-MM-DD>" }`.
  Skip for fill-missing alt (record it in the content log only).
- After the client publishes: re-run `content audit` and, before launch, `seo parity` (alt coverage,
  titles, descriptions).
- Summary in chat: what was drafted, what was skipped and why, open questions for the client, the
  review list.

## 7. Never

- Publish, schedule or archive anything in Sanity; delete a published document; overwrite a draft
  wp2next didn't leave.
- Invent or "improve" facts: testimonials, reviews, ratings, numbers, prices, credentials, awards,
  guarantees, staff, quotes, results.
- Rewrite legal pages, or add or remove disclaimers on regulated topics.
- Present Humanizer as a way to beat AI detectors. It edits for readers.
- Print `SANITY_DEV_API_TOKEN` or pass it as an argument; read it only through `secrets.py run`.
- Commit `.wp2next/content/*.tar.gz` (a full content copy).

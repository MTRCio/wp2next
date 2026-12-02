# Content reference: audit checks, voice guide, rewrite rules, Sanity draft writes

Used by `references/commands/content.md` (and by `seo fix` for meta fields, `optimize structure` for
migration writes). Human guide: `docs/guides/content.md`.

Sections: 1 audit checks · 2 voice guide template · 3 fact guardrails · 4 rewrite rules ·
5 editing for human readers (Humanizer) · 6 alt, meta and FAQ rules · 7 Sanity draft-write recipe ·
8 Content Releases (plan-dependent) · 9 undo.

---

## 1. Audit checks

`scripts/content-audit.mjs audit` (no dependencies) runs the automatic rows. The agent adds the
manual rows by reading the pages. Every row is "something to check", never "this is wrong".

| Check | Automatic? | Severity | What it looks for |
|---|---|---|---|
| `placeholder` | yes | high | Lorem ipsum, WordPress defaults (Hello world, Sample Page), `[insert …]`, TBD/TODO, "coming soon" |
| `dev-link` | yes | high | Links to `localhost`, `*.local`, `*.test` |
| `broken-reference` | yes (Sanity) | high | A reference to a document that doesn't exist (published or draft) |
| `legal-age` | yes | medium | Privacy, terms, cookie, accessibility or disclaimer page not changed for 12+ months (`--legal-months`). wp2next never rewrites legal text; it tells the owner |
| `stale-date` | yes | medium | Old copyright year; past years in time-bound wording ("valid through 2024", "as of March 2023", "spring 2025"); far-future years |
| `thin` | yes | medium | Fewer than 150 words (`--thin-words`), legal pages excepted. Contact and thank-you pages are often thin on purpose |
| `duplicate-title`, `duplicate-body` | yes | medium | Same title, or 60%+ overlapping text (5-word shingles). Feeds `optimize ia` merge candidates |
| `missing-alt` | yes | medium | Content images with no alt attribute (WP) or no `alt`/`altText` field and not marked decorative (Sanity) |
| `broken-link`, `wp-link` | yes | medium | Internal links to unknown slugs; `?p=`, `?page_id=`, `/wp-content/`, `/wp-admin/` URLs; empty links |
| `shortcode` | yes | low (WP) / medium (Sanity) | `[shortcode]` text left in content |
| `not-updated` | yes | low | Not changed for 24+ months (`--stale-months`) |
| `time-bound` | yes | low | "now open", "this year", "limited time", "currently hiring", promo wording |
| `prices` | yes | low | Every price found; the client confirms they are current |
| `readability` | yes | low | Flesch-Kincaid grade above 10 (`--grade`). An estimate for ranking pages, not a score to hit |
| `ai-tells` | yes | low | Two or more pattern families from §5 in one document. A hint for an editor, never proof |
| `pending-drafts` | yes (Sanity) | low | Unpublished drafts or release versions already exist. `content` never writes over them |
| Staff, hours, offers | manual | medium | Named people, opening hours, services, offers and awards: list them for the client to confirm |
| Entity consistency | manual | medium | Business name, address, phone, hours identical in copy, footer and schema (shared with `seo aeo`) |
| Broken images | manual (rendered) | medium | Images that 404 in `content/rendered/*.html` or on the Next build (Playwright, or `seo-scan.mjs` alt data) |

Sources the script reads:

- Before Sanity exists: `content/wordpress-site/export.json` (phase 2). Only `publish` posts unless
  `--include-drafts`.
- After seeding: a Sanity export, with the Studio's own CLI (it runs in `apps/studio`; uses the user's
  Sanity CLI login, prints no token):

  ```bash
  mkdir -p .wp2next/content
  pnpm --filter @{code}/studio exec sanity dataset export production ../../.wp2next/content/export.tar.gz --no-assets
  node "$SKILL/scripts/content-audit.mjs" audit --input .wp2next/content/export.tar.gz \
    --out .wp2next/content/audit-$(date +%F).md --json .wp2next/content/audit-$(date +%F).json
  ```

  Check the flags with `pnpm --filter @{code}/studio exec sanity dataset export --help` if the command fails; the script also
  accepts a plain `data.ndjson`. Keep `.wp2next/content/*.tar.gz` out of git (it is a full copy of the
  content).

Readability targets (from the voice guide, not universal): most small-business sites read well at
grade 7-9. Legal, medical and technical pages may need a higher grade to stay accurate; accuracy wins.

---

## 2. Voice guide template (`docs/content/voice.md`)

`content voice` fills this from the site's best existing copy (the pages the user names, or the
pages with the best readability and no `ai-tells` rows). Every rule cites the page it came from.
Quote short phrases only. The user confirms the guide before `refresh` uses it.

```markdown
# Voice guide: {DISPLAY_NAME}

Derived from: <page paths> on <YYYY-MM-DD>. Confirmed by: <name> on <date>. (Unconfirmed until then.)

## Who we write for
- Main readers: <e.g. parents booking a first visit; facility managers comparing vendors>
- What they need from a page: <e.g. price range, how to book, whether we cover their area>

## How we sound
- Person: <we / I / the business name>; we address the reader as <you / no direct address>
- Tone: <3 plain adjectives with one example sentence each, quoted from the site>
- Reading level: aim for grade <N> (current site median: <N>)
- Sentence length: mostly <N>-<N> words; one idea per sentence
- Contractions: <yes / no>. Exclamation marks: <never / rarely>

## Words
- Use: <the client's own terms for their services, places, products>
- Avoid: <jargon the readers don't use; competitor terms; words the client dislikes>
- Banned: <hype words and any phrase from references/content.md §5 the site doesn't already use>
- Spelling and style: <US/UK; numerals vs words; time and phone formats; how the business name is written>

## Facts we state (the fact sheet)
Only these may appear in new copy. Each has a source and a date. Anything else is asked, not written.
| Fact | Value | Source (page, document or person) | Confirmed |
|---|---|---|---|
| Founded | <year> | about page | <date> |
| Phone | <number> | footer | <date> |

## Never
- Invent testimonials, reviews, ratings, numbers, prices, credentials, awards, guarantees or staff.
- Promise outcomes (medical, legal, financial results) the business hasn't approved in writing.
- Rewrite legal pages.
```

---

## 3. Fact guardrails (every generated text)

1. **Fact ledger first.** Before rewriting a page, list every factual claim in it: numbers, prices,
   dates, years, names, places, phone/email/URLs, hours, credentials, awards, guarantees, quotes,
   testimonials. Keep the ledger with the draft (`.wp2next/content/refresh-<date>/<id>.facts.md`).
2. **Only ledger facts and fact-sheet facts appear in output.** No new number, name, claim or
   quote. Where a sentence needs a fact you don't have, write `[ASK: what is the current price for a
   cleaning?]` and collect the questions for the user. Unanswered `[ASK: …]` markers block the write
   to Sanity.
3. **Machine check.** Save the original and the rewrite as plain text and run:

   ```bash
   node "$SKILL/scripts/content-audit.mjs" facts --before original.txt --after rewrite.txt
   ```

   Exit 3 = the rewrite has numbers, prices, percentages, years, contacts, capitalized names or
   claim words (award-winning, certified, guaranteed, #1, years of experience …) that the original
   doesn't. Remove each one or get the user's yes for it (then add it to the fact sheet with the
   source "confirmed by <name>, <date>"). The check is lexical: it catches new tokens, not new
   meanings, so the agent still reads both versions side by side.
4. **Dropped facts** in the same output: confirm each removal was intended (a stale offer, yes; the
   phone number, no).
5. **Never** generate testimonials, reviews, ratings, case-study results, team bios, credentials
   or statistics. Never attribute a quote to a person. Never write "experts say", "studies show"
   without the source the client provides.
6. Regulated content (health, legal, finance, insurance, real estate, alcohol, children): keep
   existing disclaimers verbatim, add none on your own, and flag claims for the owner's review.

---

## 4. Rewrite rules (`refresh`)

- Input: the page's current Portable Text from Sanity (never the WP HTML once Sanity is live), the
  voice guide, the fact sheet, the audit rows for that page.
- Keep: headings that carry URLs or anchors (`#section` links), every link target, CTAs and their
  destinations, form embeds, product/service names, legal disclaimers, structured blocks (cards,
  galleries, FAQs) and their order. Change words, not structure, unless the user asked for structure
  changes (then it's `optimize structure`).
- Edit at span level: change `children[].text` of a block by `_key`; keep `marks` and `markDefs`.
  If a sentence's link text must change, keep the `markDef` and re-point the mark to the new span.
  Replace a whole `children` array only when spans must split or merge, and give new spans new `_key`s.
- Length: within ±20% of the original per section unless the audit row was `thin` and the user
  supplied the extra facts.
- One page per draft. Show a before/after diff per page in chat (headings + changed sentences) and
  the `facts` output before writing anything to Sanity.
- Then run §5 on every generated sentence.

---

## 5. Editing for human readers (Humanizer)

**Humanizer** (github.com/blader/humanizer, MIT, plugin version 4.0.0, checked 2026-12) rewrites
AI-sounding text without changing what it says. It is built on Wikipedia's "Signs of AI writing" list.
It edits for human readers; its own README says it does not try to get past AI detectors, and
wp2next never presents it as a way to do that.

Install (checked 2026-12, from the Humanizer README):

| Agent | Command |
|---|---|
| Claude Code 2.1.142+ | `/plugin marketplace add blader/humanizer` then `/plugin install humanizer@humanizer` |
| Claude Code (older) | `npx skills add blader/humanizer --global --agent claude-code` |
| Codex | `npx skills add blader/humanizer --global --agent codex` |
| Cursor, Gemini CLI, Copilot, Windsurf and other Skills CLI agents | `npx skills add blader/humanizer --global --agent '*'` (or name one agent) |
| Claude.ai / Claude Desktop | Download the repo ZIP and upload it as a skill in Settings |
| Anything else | Copy its `SKILL.md` into the agent's skill folder |

Drop `--global` to install for the current project only. Installing is outside the repo: ask first
(SKILL.md §5).

Detecting it: a `humanizer/SKILL.md` under `~/.claude/skills`, `~/.agents/skills`, `~/.cursor/skills`,
`.claude/skills` or `.agents/skills`; an entry in `~/.agents/.skill-lock.json` or `./skills-lock.json`;
or `humanizer@humanizer` in `claude plugin list`.

Using it: pass each generated text with the voice guide's example paragraphs as the voice sample
("Here's a sample of the site's writing for voice matching: …"). Then re-run the §3 `facts` check on
its output: an edit for style must not add or drop facts.

If it isn't installed, apply these checks by hand (wp2next's summary of the same pattern families;
the full list with examples is in the Humanizer README):

| Family | Look for | Fix |
|---|---|---|
| Staging | "not just X, it's Y"; one-line closers ("That's the difference."); deep-sounding sayings; run-ups ("Here's the thing", "Let's dive in"); arguing with an objection nobody raised | State the point directly; cut the closer |
| Rhythm by rule | Everything in threes; repeated sentence openings; dashes everywhere; stacked qualifiers | Use as many items as the meaning needs; vary or merge sentences |
| Inflation | Overused words (delve, testament, landscape, tapestry, seamless, elevate, unlock); "pivotal moment"; sales words (nestled, breathtaking, boasts, world-class); "serves as" instead of "is" | Plain words; keep the fact, drop the significance |
| Borrowed authority | "Experts believe", "studies show", lists of outlets | Name the real source the client gave, or cut it |
| Formatting by rule | Bold as decoration; Title Case Headings; emoji in headings | Sentence case; bold only what a scanner must see |
| Chat leftovers | "Great question", "I hope this helps", "As of my last update", talking about the page instead of the subject | Delete the wrapper |

`content-audit.mjs` flags a page when two or more families appear (`ai-tells`). One sighting of a
weak pattern (a dash, a passive sentence) is fine: careful writers use them on purpose.

---

## 6. Alt text, meta and FAQ rules

**Alt text (`alt`)**: the agent looks at each image (vision) plus the text around it.
- Say what the image means on this page, not what it looks like in general. A linked image's alt
  describes the link target ("Book an appointment"), not the picture.
- Decorative images (dividers, background textures, a photo that repeats the adjacent caption) get
  an empty alt. Mark them `decorative: true` if the schema has that field; otherwise `alt: ""`.
- No "image of" / "photo of". Keep it short (one sentence; most under 125 characters is a common
  guideline, not a standard).
- Never name a person unless the caption or page names them. Never guess text in a logo; use the
  business name the site uses. Never describe race, health, age or other sensitive traits.
- Charts and infographics: a short alt plus the data in nearby text (ask the client for it).
- Only fill missing alt by default. Replacing existing alt needs `--replace` and the user's yes.

**Meta titles and descriptions (`meta`)**: shared with `seo fix`.
- Source: the page's own content and the fact sheet; same §3 rules.
- Google doesn't publish length limits; it truncates by pixel width. Aim for titles of roughly 50-60
  characters and descriptions of roughly 120-160, and put the important words first.
- Unique per page. Keep the WordPress (Yoast/Rank Math) value when it was hand-written and still
  accurate; only fill empty ones, or rewrite ones the audit or `seo audit` flagged.
- Before launch in pixel mode, metadata must match WordPress (`seo parity`); changes are departures.

**FAQ blocks (`faq`)**
- Only questions real visitors ask: from the client, existing copy, contact-form subjects the client
  shares, Search Console queries, or support emails the client summarizes. Answers only from the
  site's copy and the fact sheet, each answer citing its source page.
- Add FAQs where they help a reader on that page (service pages, pricing, booking), not on every page.
- FAQPage structured data only for Q&A that is visible on the page. Google stopped showing FAQ rich
  results in May 2026 (checked 2026-12, [Search updates](https://developers.google.com/search/updates)):
  never promise rich results; the value is clearer answers for readers and AI search.
- If the schema has no FAQ block or document type, propose one (or `optimize structure`) instead of
  stuffing Q&A into rich text.

---

## 7. Sanity draft-write recipe

Every `content` change lands in Sanity as a **draft**. The client reviews it in Studio and presses
Publish. wp2next never publishes, never deletes a published document and never overwrites a draft
someone else is working on.

How drafts work (checked 2026-12, [Sanity: drafts](https://www.sanity.io/docs/content-lake/drafts)):
- A draft is a separate document whose ID is the published ID with a `drafts.` prefix:
  `page--about` → `drafts.page--about`. One draft per document at most.
- Publishing copies the draft to the unprefixed ID. Until then, the published document and the live
  site are unchanged.
- Drafts and release versions are never served to unauthenticated requests and are left out of the
  `published` perspective. Dotted IDs are private, which is why wp2next's own IDs never contain dots
  (`page--about`, not `page.about`): the only dot is the `drafts.` (or `versions.`) prefix.

Before the first write, check:
1. **Live Edit types.** A schema type with `liveEdit: true` has no drafts: writes go live at once.
   `grep -rn "liveEdit" packages/sanity/` — skip those types and tell the user.
2. **The site reads published content only.** The Next client sets `perspective: "published"`
   explicitly and uses no token on public pages. Then a draft
   can't leak onto the site even before anyone publishes.
3. **The revalidate webhook ignores drafts** (Sanity webhook "drafts" option off, the phase-11
   default), so drafts don't trigger rebuilds.
4. The token is `SANITY_DEV_API_TOKEN` (Editor role, created in phase 7), used only through
   `secrets.py run`. The Editor role *can* publish; the guard is this script, which never calls
   publish. Never print the token; never pass it as an argument.

### The plan file (written by the agent, reviewed by the user)

`.wp2next/content/plan-<YYYY-MM-DD>-<mode>.json`:

```json
{
  "batch": "refresh-2026-12-01",
  "edits": [
    {
      "id": "page--about",
      "type": "page",
      "set": {
        "body[_key==\"k7f2\"].children[_key==\"s9d4\"].text": "We've looked after families in the valley since 2005.",
        "seo.description": "Family dentist in the valley since 2005. Cleanings, check-ups and emergency visits."
      },
      "unset": [],
      "why": "audit: readability grade 14; meta description empty",
      "factsChecked": true
    }
  ]
}
```

- Paths use Sanity patch syntax (`array[_key=="…"]`). Field names come from the project's schema
  (`packages/sanity/schema`), never guessed: read the schema first.
- `factsChecked` must be `true` (the §3 `facts` check passed or each new fact was approved). The
  script refuses edits without it and edits whose text still contains `[ASK:`.

### The script (copy to `packages/sanity/scripts/content-drafts.ts`)

```ts
/**
 * Writes content edits as Sanity DRAFTS. Never publishes, never touches published documents,
 * never overwrites a draft it didn't create.
 *   secrets run -- pnpm --filter @{code}/sanity exec tsx scripts/content-drafts.ts --plan <file> --dry-run
 *   secrets run -- pnpm --filter @{code}/sanity exec tsx scripts/content-drafts.ts --plan <file>
 * (secrets = the wp2next skill's scripts/secrets.py)
 */
import { createClient } from "@sanity/client";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const planFile = args[args.indexOf("--plan") + 1];
const dryRun = args.includes("--dry-run");
if (!planFile || !fs.existsSync(planFile)) throw new Error("--plan <file> is required");

const { SANITY_STUDIO_PROJECT_ID: projectId, SANITY_STUDIO_DATASET: dataset = "production", SANITY_DEV_API_TOKEN: token } = process.env;
if (!projectId || !token) throw new Error("Run through secrets.py run (needs SANITY_STUDIO_PROJECT_ID and SANITY_DEV_API_TOKEN)");
const client = createClient({ projectId, dataset, token, apiVersion: "2025-02-19", useCdn: false, perspective: "raw" });

// Ledger of drafts this tool wrote: draftId -> the _rev it left. A draft whose _rev differs was
// edited by someone since (or wasn't ours): never write over it.
const LEDGER = path.resolve(".wp2next/content/drafts-ledger.json");
const ledger: Record<string, { rev: string; batch: string; at: string }> = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, "utf8")) : {};

type Edit = { id: string; type: string; set?: Record<string, unknown>; unset?: string[]; factsChecked?: boolean; why?: string };
const plan: { batch: string; edits: Edit[] } = JSON.parse(fs.readFileSync(planFile, "utf8"));
const SYSTEM = new Set(["_rev", "_createdAt", "_updatedAt"]);
const report: string[] = [];

for (const e of plan.edits) {
  if (!/^[A-Za-z0-9_-]+$/.test(e.id)) { report.push(`SKIP ${e.id}: published ID must have no dots or prefixes`); continue; }
  if (!e.factsChecked) { report.push(`SKIP ${e.id}: factsChecked is not true`); continue; }
  if (JSON.stringify(e.set ?? {}).includes("[ASK:")) { report.push(`SKIP ${e.id}: unanswered [ASK: …] left`); continue; }

  const draftId = `drafts.${e.id}`;
  const [published, draft] = await client.getDocuments([e.id, draftId]);
  if (published && published._type !== e.type) { report.push(`SKIP ${e.id}: type is ${published._type}, plan says ${e.type}`); continue; }
  if (draft && ledger[draftId]?.rev !== draft._rev) {
    report.push(`SKIP ${e.id}: a draft already exists that this tool didn't leave (someone is editing). Ask the user.`);
    continue;
  }

  // Base for a new draft = the current published document (so the draft starts identical to what is live).
  const base = published
    ? Object.fromEntries(Object.entries(published).filter(([k]) => !SYSTEM.has(k)))
    : { _type: e.type };
  const tx = client.transaction()
    .createIfNotExists({ ...base, _id: draftId, _type: e.type })
    .patch(draftId, (p) => {
      let q = p;
      if (e.set && Object.keys(e.set).length) q = q.set(e.set);
      if (e.unset?.length) q = q.unset(e.unset);
      return q;
    });

  if (dryRun) { report.push(`DRY  ${draftId}: set ${Object.keys(e.set ?? {}).join(", ") || "-"}; unset ${(e.unset ?? []).join(", ") || "-"}`); continue; }
  const res = await tx.commit({ autoGenerateArrayKeys: true, visibility: "sync" });
  const after = await client.getDocument(draftId);
  ledger[draftId] = { rev: after!._rev, batch: plan.batch, at: new Date().toISOString() };
  report.push(`OK   ${draftId} (tx ${res.transactionId})`);
}

if (!dryRun) { fs.mkdirSync(path.dirname(LEDGER), { recursive: true }); fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + "\n"); }
console.log(report.join("\n"));
// Forbidden here, on purpose: client.releases.publish, any "publish" action, client.delete on an
// unprefixed ID, createOrReplace on any ID.
```

Rules that go with it:
- **Dry run first**, show the output, get the user's yes for the batch, then the real run.
- `createIfNotExists` + `patch`, never `createOrReplace` (same rule as the seed).
- New documents (an FAQ document, a new structured type) also start as `drafts.<id>` with a
  deterministic, dot-free `<id>` (`faq--pricing`), so reruns hit the same draft.
- After the run, list the Studio links for review: `https://{STUDIO_HOST}.sanity.studio/` → the
  document (Studio shows unpublished changes on the document). Tell the user: "Nothing is live until
  you press Publish on each document."
- Record the batch in the project CLAUDE.md content log and, in pixel mode before sign-off, as a
  departure (`wp2next.json` `departures`).
- Scheduling: on plans with Scheduled drafts (Growth and Enterprise per the pricing page, checked
  2026-12, [pricing](https://www.sanity.io/pricing)), the client can schedule a draft in Studio.
  wp2next doesn't schedule.

---

## 8. Content Releases (plan-dependent)

Content Releases group many document changes so they publish together. UNVERIFIED: which Sanity
plans include Content Releases (not covered by the research; check the project's plan on
[pricing](https://www.sanity.io/pricing) or in the Sanity dashboard). Use them only when the user
confirms the project has Content Releases; otherwise use drafts (§7). Ask: "Does your Sanity plan
include Content Releases? If you're not sure, we'll use drafts."

What is documented (checked 2026-12,
[js-client releases](https://www.sanity.io/docs/apis-and-sdks/js-client-releases),
[drafts and versions](https://www.sanity.io/docs/content-lake/drafts)):
- A document inside a release has the ID `versions.<releaseId>.<documentId>`.
- `@sanity/client` 7.8.0+: `client.releases.create({ metadata: { title, releaseType: "undecided" } })`
  returns `{ releaseId }`; `client.createVersion({ releaseId, publishedId, baseId: publishedId })`
  copies the published document into the release.
- Release APIs need API version 2025-02-19 or later.

Recipe (one release per batch, titled `wp2next content <mode> <date>`):

```ts
const { releaseId } = await client.releases.create({ metadata: { title: `wp2next content ${plan.batch}`, releaseType: "undecided" } });
for (const e of plan.edits) {
  await client.createVersion({ releaseId, publishedId: e.id, baseId: e.id });       // documented
  await client.patch(`versions.${releaseId}.${e.id}`).set(e.set ?? {}).commit();    // UNVERIFIED, see below
}
// Never: client.releases.publish / schedule. The client publishes the release in Studio.
```

UNVERIFIED (not confirmed against Sanity docs on 2026-12-01): whether a plain patch mutation on a
`versions.*` document is accepted, or whether edits must go through the Actions API or an inline
`document` passed to `createVersion`. Test on one document first and read it back in Studio before
running a batch. For a document with no published version, pass `document: { _type, …fields }`
instead of `baseId` (documented).

---

## 9. Undo

- A wp2next draft nobody has touched (its `_rev` still matches the ledger) can be discarded: delete
  `drafts.<id>` only, after the user's yes per batch. The published document is unaffected. Never
  delete an unprefixed ID.
- A draft someone has edited since: leave it; tell the user to discard or keep it in Studio.
- A release: the client archives it in Studio; wp2next doesn't.

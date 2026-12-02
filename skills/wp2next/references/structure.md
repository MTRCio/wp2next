# Structured content: detection and migration

Used by `wp2next optimize structure` (`references/commands/optimize.md` §1, §9). It finds content
that is stored as rich text or repeated page-builder blocks but is really a list of things (people,
locations, services, testimonials, FAQs, ...), proposes Sanity document types for it, and, after
approval, moves it into those types with references. Editors then change a fact once, and the site
can emit JSON-LD per thing.

Companions (if installed, `references/companions.md`): `content-modeling-best-practices` (references
vs embedded objects, taxonomies) and `sanity-migration` (migration scripts). wp2next's rules below win
where they differ (deterministic ids with `--`, no dots, upsert not `createOrReplace`, drafts first).

## 1. Gate

- **Proposal** (detection + report): read-only, any time.
- **Changes**: pixel mode only after `parity.signedOff`; faithful and facelift may run earlier.
  The rendered pages must stay identical in pixel mode (capture diff PASS, §6 step 9). A change that
  alters what visitors see is a proposed departure (`[visual]`/`[content]`); a pure model change with
  identical rendering is tagged `[model]` and needs the user's OK but is not a departure.
- Never invent facts while restructuring. A field the old content doesn't have stays empty and goes
  on the "ask the client" list (opening hours, job salary, event end time, ...).

## 2. What to look for

| Candidate | Signals (any source) | Sanity document (key fields) | schema.org (JSON-LD) | Notes |
|---|---|---|---|---|
| Team member / staff bio | Repeated photo + name heading + role line + paragraph; role words (Director, Founder, Dr., Attorney, Partner, Manager); `mailto:` per person; a `team`/`staff`/`people` CPT; the same bio on the team page and a profile page | `teamMember`: name, slug, role, photo (`ImageData`), bio (Portable Text), email, phone, order, locations[] (ref) | `Person` (name, jobTitle, image, worksFor) | Personal emails/phones only if they are already public on the site |
| Location / office | Street address + ZIP, phone, opening hours, map embed or Maps link; NAP repeated in footer, contact page and location pages; `wpsl_stores`/`location` CPT | `location`: name, slug, address {street, city, region, postalCode, country}, phone, email, hours[] {days, opens, closes}, mapUrl, geo?, isPrimary | `LocalBusiness` (most specific subtype) per location, with `address`, `telephone`, `openingHoursSpecification`, `sameAs` | Footer and schema read the same document, so NAP stays consistent (AEO entity consistency) |
| Service / practice area | One page per service with the same section pattern; a services grid repeating each title + blurb + icon; `service` CPT | `service`: title, slug, summary, icon/image, body, order, related[] | `Service` (name, provider, areaServed) | The grid then lists references instead of copied blurbs |
| Testimonial / review | `<blockquote>` or quote marks followed by "— Name"; testimonial slider blocks; review plugin CPTs | `testimonial`: quote, author, context (company/role), rating?, source, date | None by default | Self-serving `AggregateRating`/`Review` on your own business is not eligible for review snippets: don't emit it (see `seo` command) |
| FAQ | Headings ending in "?", `<details>`/`<summary>`, Yoast/Rank Math FAQ blocks, accordion blocks | `faq`: question, answer (Portable Text), topic, order; or a `faqGroup` with items | `FAQPage` only for real, visible Q&A | Google stopped showing FAQ rich results (May 2026, see `seo` command); the markup is still a clean structure, never a promise of rich results |
| Pricing / plans | Price patterns (`$49`, "/month"), tables with plan columns, pricing-table blocks | `plan`: name, price, period, currency, features[], cta, highlighted | `Offer` / `Product` only where accurate | Prices go stale: add `reviewedAt` |
| Event | Dates with times, "register"/"RSVP"/"tickets", events plugin CPTs (`tribe_events`, ...) | `event`: title, slug, start, end, venue (ref location), description, registrationUrl, status | `Event` | Past events: keep the URL, mark ended |
| Case study / portfolio | Repeated client + challenge + result layout; `portfolio`/`project` CPT | `caseStudy`: title, slug, client, summary, body, images[], services[] (ref), results[] | `CreativeWork` / `Article` | Client names only if public already |
| Job posting | "Responsibilities", "Qualifications", "Apply", "full-time"; job plugin CPTs (`job_listing`) | `jobPosting`: title, slug, location (ref), employmentType, description, datePosted, validThrough, applyUrl | `JobPosting` | Needs real `datePosted`/`validThrough`; remove when filled |
| Download / resource | Many links to `.pdf`, `.docx`, `.zip`; resources pages | `resource`: title, file, summary, category, updatedAt | None | Keep old `/wp-content/uploads/...` file URLs working (`optimize redirects`) |
| Partner / client logo | Rows of logo images with "logo" in alt/src | `partner`: name, logo, url, order | `Organization` (only in `sameAs`/`member` contexts) | |
| Menu item | Dish name + description + price lists (restaurants) | `menuSection` with `menuItem` objects | `Menu`/`MenuItem` | |
| Opening hours | Day + time ranges repeated in header/footer/contact | field group on `location` or `siteSettings` | `openingHoursSpecification` | One source for every place hours appear |
| Reused block | Gutenberg synced pattern `<!-- wp:block {"ref":N} /-->` on several pages; identical paragraphs on 2+ pages | A document referenced from each page (e.g. `callout`, `ctaBanner`) | | Copy-paste drift: the copies often already differ; show the differences to the user |

## 3. Detection

Run the scanner (Python 3 standard library, read-only; `$PY` as in SKILL.md §1). It reads any of: the WordPress export, the rendered WP
pages, and a Sanity dataset export (after migration).

```bash
mkdir -p .wp2next/optimize
# optional, after migration: export the dataset without assets (read-only for the project).
# The Studio's own CLI runs in apps/studio, hence the ../../ paths.
$S run -- pnpm --filter @{code}/studio exec sanity dataset export production ../../.wp2next/optimize/dataset.tar.gz --no-assets --no-drafts
tar -xzf .wp2next/optimize/dataset.tar.gz -C .wp2next/optimize   # → .wp2next/optimize/<folder>/data.ndjson
$PY .wp2next/optimize/structure-scan.py --export content/wordpress-site/export.json \
  --html-dir content/rendered [--ndjson .wp2next/optimize/<folder>/data.ndjson] > .wp2next/optimize/structure-scan.json
```

Save this as `.wp2next/optimize/structure-scan.py` (scratch; not part of the site):

```python
#!/usr/bin/env python3
"""Score pages for structured-content candidates. Read-only. Prints JSON."""
import argparse, collections, hashlib, html, json, pathlib, re

SIG = {
    "phone": re.compile(r"(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b|href=[\"']tel:", re.I),
    "address": re.compile(r"\b\d{1,6}\s+[A-Za-z0-9 .'-]{2,40}\s(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct|Place|Pl|Parkway|Pkwy|Highway|Hwy)\b\.?", re.I),
    "map": re.compile(r"google\.[a-z.]+/maps|maps\.app\.goo\.gl|<iframe[^>]+maps", re.I),
    "hours": re.compile(r"\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s*(?:[-–]\s*(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?)?[:\s]+\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)", re.I),
    "price": re.compile(r"[$€£]\s?\d[\d,]*(?:\.\d{2})?(?:\s*(?:/|per)\s*(?:mo|month|year|yr|hour|hr|session))?", re.I),
    "question_heading": re.compile(r"<(?:h[2-5]|summary|dt)\b[^>]*>[^<]{5,200}\?\s*</(?:h[2-5]|summary|dt)>", re.I),
    "faq_block": re.compile(r"wp:(?:yoast/faq-block|rank-math/faq-block)|<details\b|accordion", re.I),
    "quote": re.compile(r"<blockquote\b|wp:[a-z0-9-]*/?testimonial|[\"“][^\"”]{40,600}[\"”]\s*(?:<[^>]+>\s*)*[—–-]\s*[A-Z][a-z]+", re.I),
    "role_word": re.compile(r"\b(?:founder|co-founder|ceo|cfo|coo|president|director|manager|partner|associate|attorney|counsel|dr\.|dds|dmd|md|rn|np|coordinator|specialist|lead|head of)\b", re.I),
    "card_unit": re.compile(r"<(?:img|figure)\b[^>]*>(?:(?!<h[1-6]).){0,400}?<h[3-5]\b", re.I | re.S),
    "mailto": re.compile(r"href=[\"']mailto:", re.I),
    "event_date": re.compile(r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\b", re.I),
    "event_word": re.compile(r"\b(?:register|rsvp|tickets?|webinar|workshop|venue)\b", re.I),
    "job_word": re.compile(r"\b(?:responsibilities|qualifications|apply now|full[- ]time|part[- ]time|salary|benefits package)\b", re.I),
    "table": re.compile(r"<table\b", re.I),
    "download": re.compile(r"href=[\"'][^\"']+\.(?:pdf|docx?|xlsx?|pptx?|zip)[\"']", re.I),
    "logo_img": re.compile(r"<img\b[^>]*(?:alt|src)=[\"'][^\"']*logo", re.I),
    "synced_pattern": re.compile(r"<!--\s*wp:block\s*\{\"ref\":(\d+)"),
}
CANDIDATES = {  # candidate: (signal weights, minimum score per page)
    "teamMember": ({"card_unit": 1, "role_word": 1, "mailto": 0.5}, 6),
    "location": ({"address": 3, "map": 2, "hours": 2, "phone": 1}, 5),
    "testimonial": ({"quote": 2}, 4),
    "faq": ({"question_heading": 1.5, "faq_block": 2}, 5),
    "plan": ({"price": 1, "table": 1}, 4),
    "event": ({"event_date": 1, "event_word": 1}, 4),
    "jobPosting": ({"job_word": 1.5}, 4),
    "resource": ({"download": 1}, 5),
    "partner": ({"logo_img": 1}, 5),
    "service": ({"card_unit": 1}, 6),  # a grid of cards; confirm by reading
}
CPT_HINTS = {"team": "teamMember", "staff": "teamMember", "people": "teamMember", "member": "teamMember",
             "location": "location", "office": "location", "wpsl_stores": "location", "store": "location",
             "service": "service", "practice": "service", "testimonial": "testimonial", "review": "testimonial",
             "faq": "faq", "event": "event", "tribe_events": "event", "job": "jobPosting", "job_listing": "jobPosting",
             "career": "jobPosting", "portfolio": "caseStudy", "project": "caseStudy", "case": "caseStudy",
             "resource": "resource", "download": "resource", "partner": "partner", "client": "partner", "menu": "menuSection"}

def text_of(h):
    h = re.sub(r"<(script|style|noscript|svg)\b.*?</\1>", " ", h, flags=re.S | re.I)
    return html.unescape(re.sub(r"<[^>]+>", " ", h))

def paragraphs(h):
    for m in re.finditer(r"<p\b[^>]*>(.*?)</p>", h, re.S | re.I):
        t = re.sub(r"\s+", " ", text_of(m.group(1))).strip().lower()
        if len(t.split()) >= 12:
            yield t

def pt_text(v):  # Portable Text / nested Sanity values → (html-ish text, block type list)
    out, types = [], []
    def walk(x):
        if isinstance(x, dict):
            t = x.get("_type")
            if t and t not in ("block", "span", "reference", "image", "slug"):
                types.append(t)
            if t == "block":
                style = x.get("style", "normal")
                tag = style if re.fullmatch(r"h[1-6]|blockquote", style) else "p"
                out.append(f"<{tag}>" + "".join(c.get("text", "") for c in x.get("children", []) if isinstance(c, dict)) + f"</{tag}>")
                return
            for k, val in x.items():
                if not k.startswith("_"):
                    walk(val)
        elif isinstance(x, list):
            for i in x:
                walk(i)
        elif isinstance(x, str) and len(x) > 30:
            out.append(f"<p>{html.escape(x)}</p>")
    for k, val in v.items():  # the document's own _type is not a block type
        if not k.startswith("_"):
            walk(val)
    return "\n".join(out), types

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--export"); ap.add_argument("--html-dir"); ap.add_argument("--ndjson")
    a = ap.parse_args()
    pages = {}  # key → html
    cpts, schema_types, block_types = collections.Counter(), collections.Counter(), collections.Counter()
    if a.export:
        exp = json.loads(pathlib.Path(a.export).read_text())
        for p in exp.get("posts", []):
            if p.get("status") != "publish":
                continue
            if p["type"] not in ("page", "post"):
                cpts[p["type"]] += 1
            pages[f"wp:{p['type']}:{p['slug']}"] = p.get("content") or ""
            for k, v in (p.get("meta") or {}).items():
                if k.startswith("_yoast_wpseo_schema_") and v:
                    schema_types[f"{k[len('_yoast_wpseo_schema_'):]}={v}"] += 1
    if a.html_dir:
        for f in sorted(pathlib.Path(a.html_dir).glob("*.html")):
            h = f.read_text(errors="replace")
            m = re.search(r"<main\b.*?</main>", h, re.S | re.I)
            pages[f"html:{f.stem}"] = m.group(0) if m else h
    if a.ndjson:
        for line in pathlib.Path(a.ndjson).read_text().splitlines():
            d = json.loads(line)
            if d.get("_id", "").startswith(("drafts.", "_.")) or d.get("_type", "").startswith(("sanity.", "system.")):
                continue
            h, types = pt_text(d)
            block_types.update(types)
            pages[f"sanity:{d.get('_type')}:{d.get('_id')}"] = h
    per_page, totals = {}, collections.defaultdict(lambda: {"score": 0, "pages": []})
    seen = collections.defaultdict(set)
    refs = collections.defaultdict(set)
    for key, h in pages.items():
        counts = {k: len(r.findall(h)) for k, r in SIG.items() if k != "synced_pattern"}
        for ref in SIG["synced_pattern"].findall(h):
            refs[ref].add(key)
        for para in set(paragraphs(h)):
            seen[hashlib.sha1(para.encode()).hexdigest()].add((key, para[:120]))
        hits = {}
        for cand, (weights, minimum) in CANDIDATES.items():
            score = sum(counts.get(s, 0) * w for s, w in weights.items())
            if score >= minimum:
                hits[cand] = round(score, 1)
                totals[cand]["score"] += score
                totals[cand]["pages"].append(key)
        per_page[key] = {"signals": {k: v for k, v in counts.items() if v}, "candidates": hits}
    for t, n in cpts.items():
        cand = next((v for k, v in CPT_HINTS.items() if k in t.lower()), None)
        if cand:
            totals[cand]["score"] += 10 * n
            totals[cand].setdefault("cpts", []).append(f"{t} ({n})")
    dupes = [{"pages": sorted({k for k, _ in v}), "text": next(iter(v))[1]} for v in seen.values() if len({k for k, _ in v}) > 1]
    out = {
        "candidates": sorted(({"type": k, "score": round(v["score"], 1), "pages": v["pages"][:50], "cpts": v.get("cpts", [])}
                              for k, v in totals.items()), key=lambda x: -x["score"]),
        "customPostTypes": dict(cpts), "yoastSchema": dict(schema_types),
        "sanityObjectTypes": dict(block_types.most_common(40)),
        "syncedPatterns": {ref: sorted(keys) for ref, keys in refs.items() if len(keys) > 1},
        "duplicateParagraphs": sorted(dupes, key=lambda d: -len(d["pages"]))[:50],
        "pages": per_page,
    }
    print(json.dumps(out, indent=2, ensure_ascii=False))

if __name__ == "__main__":
    main()
```

The scores only rank where to look. Then read the top pages for each candidate and confirm by eye:
is it really a list of separate things, does each item have the same fields, would an editor want to
change one in one place? Drop candidates that are one-off layouts. In Sanity, also check the page
builder for an object type used many times with the same fields (`sanityObjectTypes`), for example a
`card` block whose cards are all people.

## 4. Proposal report

Write `.wp2next/optimize/structure-<YYYY-MM-DD>.md`, one section per confirmed candidate:

```markdown
## <candidate>, e.g. Team members (12 people, 3 pages)
- Where it is now: <pages/blocks/CPT>, e.g. /about/ "team" card grid (12), /team/jane-doe/ ... profile pages
- Drift found: <copies that differ>, e.g. Jane's title differs on /about/ and her profile page
- Proposed type: `teamMember` { name, slug, role, photo, bio, email?, order }
- Ids: teamMember--<slug> (from the WP slug or a slugified name; never dots)
- References: the about-page grid becomes `members[]` refs; profile pages render the same document
- Components: <existing component reused / new one>, same markup and classes in pixel mode
- JSON-LD: Person per member, worksFor → Organization @id
- SEO/AEO benefit: <e.g. one consistent NAP per location; Person entities with jobTitle>
- Editor benefit: <e.g. change a title once>
- Questions for the client: <missing facts, e.g. which title is current>
- Tag: [model] (rendering identical) | [visual]/[content] (if anything visible changes)
- Risk and effort: <low/medium/high>; migration touches <n> documents
```

Show the summary to the user and ask per candidate: approve, change, skip. Skipped ones go to
`.wp2next/optimize/ignore.md`.

## 5. Modeling rules

- Reference vs embedded: an object used on more than one page, or edited on its own, is a document
  with references. Something that only exists inside one page stays an object in that page.
- Ids: `<type>--<slug>`, deterministic, no dots (`docId()` in `references/seed-upsert.ts`). Drafts use
  Sanity's own `drafts.` prefix on top of that id; that is the only dot allowed (so write drafts with
  createIfNotExists + patch directly: `upsert()` refuses any dot).
- Fields hold facts, not layout: no "column width" or "background color" on a `teamMember`. Layout
  stays on the page-builder block that lists the references.
- Ordering: an `order` number, or the order of the reference array on the listing block (preferred:
  editors drag to reorder).
- Every new type gets: a `preview` in Studio, a projection type in `packages/sanity/src/types.ts`, a
  `defineQuery` projection, and (if the project uses it) TypeGen output.
- Images through `ImageData` and the shared `<Img>`; no `next/image` (companion overrides).

## 6. Migration recipe (after approval)

1. Branch `wp2next/structure-<date>`; tree clean.
2. Back up the dataset: `$S run -- pnpm --filter @{code}/studio exec sanity dataset export production ../../.wp2next/optimize/backup-<date>.tar.gz`
   (gitignored folder; the command runs in `apps/studio`, hence `../../`).
3. Schema in `packages/sanity/src/schemaTypes/` (example below), registered in the index; deploy the
   Studio only after the user OKs it (`$S run -- pnpm --filter @{code}/studio run deploy`).
4. Queries and projection types: the listing block projects `members[]->{...}`. While old pages still
   hold inline copies, project both shapes so the site renders during the switch:
   `"members": coalesce(members[]->{name, role, ...}, cards[]{name, role, ...})`.
5. Components: reuse the existing card/section component; it receives the same projection type, so
   markup and CSS classes don't change. Add JSON-LD from the documents (`references/commands/seo.md`).
6. Migration script `packages/sanity/scripts/structure-<type>.ts` (template below):
   - `--dry-run` (default) prints what it would create and change; `--apply` writes.
   - Phase A: create the new documents **as drafts** (`drafts.<type>--<slug>`), using `upsert()`
     semantics (createIfNotExists + patch set). Idempotent: run twice, same counts.
   - The user reviews and publishes them in Studio (nothing on the site reads them yet).
   - Phase B: patch **page drafts** to replace inline copies with references to the now-published
     documents (a strong reference to a document that is not published yet is rejected).
   - Never publish from the script. The client publishes the pages in Studio (or one Content Release,
     if the project's plan has it) after the check in step 9.
7. Run it with the logged-in user: `pnpm --filter @{code}/studio exec sanity exec ../../packages/sanity/scripts/structure-<type>.ts --with-user-token -- --dry-run`,
   then `-- --apply` after the user approves the dry-run output.
8. `pnpm lint`, `pnpm typecheck` and `$S run -- pnpm build`.
9. Check rendering before anyone publishes: build and start a production build that reads drafts
   (temporarily set the Sanity client's `perspective: "drafts"` with a read token, on this branch
   only), capture, and diff against the pre-change capture (upgrade.md Appendix A). Pixel mode: PASS
   is required. Then remove the temporary switch.
10. After the client publishes: rebuild, capture again, run `seo parity` for the affected URLs, and
    `optimize redirects` if any URL changed (it shouldn't).
11. Record: `[model]` items in the optimize summary and CLAUDE.md "Current state"; anything visible as
    a departure (CLAUDE.md + `wp2next.json` `departures[]`).
12. Rollback: revert the branch; the backup from step 2 restores content
    (`pnpm --filter @{code}/studio exec sanity dataset import <file> production --replace`, with `<file>`
    relative to `apps/studio`, only with the user's OK).

Schema example (Sanity v3+ `defineType`; adjust fields to what the content really has):

```ts
// packages/sanity/src/schemaTypes/teamMember.ts
import { defineField, defineType } from "sanity";

export const teamMember = defineType({
  name: "teamMember",
  title: "Team member",
  type: "document",
  fields: [
    defineField({ name: "name", type: "string", validation: (r) => r.required() }),
    defineField({ name: "slug", type: "slug", options: { source: "name" }, validation: (r) => r.required() }),
    defineField({ name: "role", type: "string" }),
    defineField({ name: "photo", type: "image", options: { hotspot: true }, fields: [{ name: "alt", type: "string" }] }),
    defineField({ name: "bio", type: "array", of: [{ type: "block" }] }),
    defineField({ name: "email", type: "string", description: "Only if it is already public on the site" }),
  ],
  preview: { select: { title: "name", subtitle: "role", media: "photo" } },
});
```

Migration script skeleton (reuses the project's seed helpers):

```ts
// packages/sanity/scripts/structure-teamMember.ts
import { client, docId, slugField } from "./seed-upsert"; // the project's copy of references/seed-upsert.ts
const apply = process.argv.includes("--apply");

type Found = { slug: string; name: string; role?: string; pageId: string; key: string };
// 1. Collect the inline copies (adapt the GROQ to the block that holds them).
const found: Found[] = await client.fetch(`*[_type == "page" && defined(pageBuilder)]{
  _id, "cards": pageBuilder[_type == "cardGrid"].cards[]{_key, title, subtitle}
}`).then((pages: any[]) => pages.flatMap((p) => (p.cards ?? []).map((c: any) => ({
  slug: String(c.title).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
  name: c.title, role: c.subtitle, pageId: p._id, key: c._key,
}))));

// 2. Phase A: one draft per person (deduplicated by slug; report conflicting copies instead of guessing).
const bySlug = new Map<string, Found[]>();
for (const f of found) bySlug.set(f.slug, [...(bySlug.get(f.slug) ?? []), f]);
for (const [slug, copies] of bySlug) {
  const roles = new Set(copies.map((c) => c.role ?? ""));
  if (roles.size > 1) console.warn(`CONFLICT ${slug}: roles ${[...roles].join(" | ")}; ask the client`);
  const id = `drafts.${docId("teamMember", slug)}`; // docId() throws on dots; the drafts. prefix is added after
  const fields = { name: copies[0].name, slug: slugField(slug), role: copies[0].role };
  console.log(apply ? "upsert" : "would upsert", id, JSON.stringify(fields));
  if (apply) {
    // Same semantics as upsert() in seed-upsert.ts (which refuses dots, so it can't write drafts.<id>):
    // createIfNotExists + patch().set(), never createOrReplace.
    await client.createIfNotExists({ _id: id, _type: "teamMember" });
    await client.patch(id).set(fields).commit({ autoGenerateArrayKeys: true });
  }
}
// 3. Phase B (separate run, after the drafts are published): patch drafts of the pages so the
//    block holds references: { ...ref(docId("teamMember", slug)), _key } (ref() from seed-upsert).
```

## 7. Checks before calling it done

- Same document counts on a second `--apply` run (idempotent).
- No document id contains a dot except the `drafts.` prefix.
- Capture diff PASS (pixel) or approved departures only.
- JSON-LD validates locally (`seo` command checks) and matches visible content.
- Studio: the new types have previews, and editors can find them (desk structure updated if the
  project has a custom one).

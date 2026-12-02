# Content: audit, voice guide and rewrites

> [!NOTE]
> For people running migrations (freelancers, agencies, developers). Moving your own site? Start with [Move my site](../start/README.md).

`wp2next content` helps you clean up a site's words after (or while) moving it off WordPress. It finds
out-of-date, thin or broken content, writes a short voice guide from the site's best pages, and drafts
rewrites, image descriptions (alt text), search descriptions and FAQ sections.

Two promises:

1. **Nothing is published for you.** Every change is saved in Sanity as a draft. You (or your client)
   read it in Sanity Studio and press **Publish** when it's right. Until then the live site doesn't
   change.
2. **It doesn't make things up.** Prices, dates, names, awards, reviews, statistics and promises come
   from the existing site or from you. When a sentence needs a fact wp2next doesn't have, it asks.

Facts on this page were checked in December 2026 against the linked sources. Sanity plans and
features change; check the links before you rely on them.

## The commands

| Command | What it does | Changes anything? |
|---|---|---|
| `wp2next content audit` | Lists content problems: placeholder text, links to the old WordPress site or a development copy, out-of-date years and offers, thin or duplicate pages, images with no description, hard-to-read pages, old legal pages | No. Writes a report to `.wp2next/content/` |
| `wp2next content voice` | Writes `docs/content/voice.md`: who the site talks to, how it sounds, words to use and avoid, and a fact sheet | Only that file, after you confirm it |
| `wp2next content refresh <page>` | Rewrites the pages you pick in the site's own voice | Sanity drafts only |
| `wp2next content alt <page>` | Describes images that have no alt text | Sanity drafts only |
| `wp2next content meta <page>` | Writes missing or weak search titles and descriptions | Sanity drafts only |
| `wp2next content faq <page>` | Adds a short FAQ where visitors really ask questions | Sanity drafts only |

Run `audit` first. It tells you which pages need work and which questions to ask the business owner.

## When you can run it

- **Audit and voice**: any time, even before the new site exists (they read the WordPress export).
- **Rewrites, meta and FAQs** change what the site says.
  - If you chose **pixel parity** (the new site must match WordPress exactly), wait until you've
    signed off parity. Changing words earlier breaks the comparison.
  - **Faithful** and **facelift** projects can run them once content is in Sanity.
  - Every batch is recorded as a deliberate change ("departure") in `wp2next.json` and the project's
    `CLAUDE.md`.
- **Alt text** for images that have none can be added any time once content is in Sanity. Visitors
  don't see it, and it helps people using screen readers.
- **Legal pages** (privacy, terms, cookies, accessibility statement) are never rewritten. The audit
  tells you when they're old; the business owner or their lawyer updates them.

## Reviewing and publishing drafts

After a writing command, wp2next gives you a list of the documents it changed, with links into Studio.

1. Open each document in Studio. It shows that there are unpublished changes.
2. Read the draft. Edit anything you like; your edits are kept.
3. Press **Publish** on each document you're happy with. The site updates within a minute or so (the
   revalidate webhook set up during the migration does this).
4. Don't want a change? Discard the draft in Studio. The published page stays as it was.

wp2next never writes over a draft that someone has changed since wp2next created it. If you're
already editing a page, it skips that page and tells you.

**Scheduling**: on Sanity's Growth and Enterprise plans you can schedule a draft to publish later
(checked 2026-12, [Sanity pricing](https://www.sanity.io/pricing)). wp2next doesn't schedule
anything; you do it in Studio.

**Content Releases** (publishing many changes together) are not available on every Sanity plan.
Which plans include them is unverified here, so check your project's plan
([Sanity pricing](https://www.sanity.io/pricing)). If your project has them, wp2next can put a batch of changes into one release for you to publish. If you're
not sure, it uses drafts.

## The voice guide

`docs/content/voice.md` is a one-page guide built from the pages that already sound most like the
business. It covers:

- who the site is for and what they need from it
- how it sounds (with examples quoted from the site)
- words to use, avoid and never use
- a **fact sheet**: name, address, phone, hours, services, founding year and anything else new copy
  may mention, each with where it came from

wp2next shows you the guide before using it. Correct anything that's wrong. New copy may only use
facts from the current page or the fact sheet.

## How wp2next avoids inventing facts

- Before rewriting a page it lists every fact on it: numbers, prices, dates, names, contact details,
  awards, guarantees.
- After rewriting, a script compares the two versions and lists anything new (a price, a percentage,
  "award-winning", a name). Each one is removed or confirmed by you.
- Where a fact is missing it writes `[ASK: …]` and asks you. Nothing with an open question is saved.
- It never writes testimonials, reviews, ratings, statistics, staff bios or credentials, and never
  puts words in a real person's mouth.

## Humanizer (optional companion)

[Humanizer](https://github.com/blader/humanizer) is a free, MIT-licensed skill that edits
AI-sounding text so it reads like a person wrote it, without changing what it says. It's based on
Wikipedia's [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) guide.
wp2next runs it on every text it writes when it's installed. If it isn't, wp2next applies a short
version of the same checks itself.

It edits for human readers. It is not a tool for getting past AI detectors, and its own README says
detectors still flag most of its output.

Install (checked 2026-12, from the [Humanizer README](https://github.com/blader/humanizer#installation)):

| Where you work | Install |
|---|---|
| Claude Code 2.1.142 or newer | `/plugin marketplace add blader/humanizer`, then `/plugin install humanizer@humanizer` |
| Older Claude Code | `npx skills add blader/humanizer --global --agent claude-code` |
| Codex | `npx skills add blader/humanizer --global --agent codex` |
| Cursor and other agents | `npx skills add blader/humanizer --global --agent '*'` |
| Claude.ai or Claude Desktop | Download the repository as a ZIP and upload it as a skill in Settings |

Leave out `--global` to install it for one project only. wp2next asks before installing anything.

## FAQ sections and search

An FAQ is worth adding where visitors really ask the same questions: prices, booking, what to expect.
wp2next only uses questions you give it (or that the site, your contact form or Search Console shows
people ask), and answers only from the site's own content.

Google stopped showing FAQ rich results (the expandable questions under a search result) in May 2026
(checked 2026-12, [Google Search Central updates](https://developers.google.com/search/updates)).
FAQs still help readers and give AI search tools clear answers, but don't add them expecting a
special search listing.

## Alt text in short

Alt text describes what an image means on the page, for people who can't see it. Good alt text is
short and specific ("Dr. Patel with a patient in the treatment room", if the page names her), skips
"image of", and describes a linked image by where the link goes. Purely decorative images get empty
alt text on purpose so screen readers skip them. wp2next never guesses who someone is.

## Files

| File | What it is |
|---|---|
| `.wp2next/content/audit-<date>.md` | The audit report (and `.json`) |
| `docs/content/voice.md` | The voice guide and fact sheet |
| `.wp2next/content/plan-<date>-<mode>.json` | The exact changes wp2next will write, for review |
| `.wp2next/content/drafts-ledger.json` | Which drafts wp2next created, so it never overwrites yours |
| `.wp2next/content/export.tar.gz` | A Sanity export used by the audit. Contains all your content: don't commit it |

## Troubleshooting

- **"a draft already exists that this tool didn't leave"**: someone has unpublished edits on that
  page. Publish or discard them in Studio, then run the command again.
- **"factsChecked is not true"** or **"unanswered [ASK: …]"**: wp2next is waiting for your answer to
  a question about a fact. Answer it in chat.
- **The audit says a page is "thin"** but it's a contact or thank-you page: that's fine. Short pages
  are only a problem when they're meant to explain something.
- **Readability grade looks too high** on a legal, medical or technical page: accuracy matters more
  than a lower grade. The number is an estimate for spotting the hardest pages.
- **Changes don't show on the site**: drafts aren't live. Press Publish in Studio.

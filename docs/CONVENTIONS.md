# Authoring conventions

How the files in `docs/` are written. They are read in two places: on GitHub as plain Markdown, and
on the wp2next website, which renders the same files at build time. Every convention below reads
fine on GitHub and gives the website something it can parse. Follow them when you add or change a
page.

## Where things go

```
docs/
  README.md          index: the two tracks, glossary, FAQ, this file
  CONVENTIONS.md     this file
  glossary.md        single source for definitions and tooltips
  faq.md
  start/             track "Move my site" (site owners, plain language)
  guides/            track "Run migrations" (freelancers, agencies, developers)
  reference/         commands, config, environment variables, scripts
```

- **One set of facts, two depths.** `start/` and `guides/` may explain the same thing at different
  depths, but they must never disagree. When a fact lives in a guide, the `start/` page says it in
  plain words and links to the guide.
- **Don't duplicate the agent.** From `init` on, the agent's interview drives the work. Docs explain
  what it will ask and what to approve; they don't copy its instructions. Command pages summarize
  `skills/wp2next/references/commands/<cmd>.md` for people instead of pasting it.
- **Fixed paths.** Link to the paths in the tree above. If you move a page, fix every link to it in
  the repo in the same change.

## Voice

- **Plain language.** Short sentences, second person ("you"), no hype. On `start/` pages, assume the
  reader isn't a developer: explain every step, show exactly what to click or paste, and say what
  "it worked" looks like.
- **Precise about what is checked.** Say what wp2next verifies and what it doesn't. Write "not
  covered yet" when something isn't covered.
- **Never invent evidence.** No testimonials, named customers, client names, screenshots of client
  sites, benchmark numbers or speed and ranking results from real sites. The only track-record line
  is: "built for bulk migrations of about 45 WordPress sites", with no company or client named and
  nothing about where or for whom it was built.
- **Costs are honest.** wp2next is free; the services a site runs on may cost money. Never imply the
  whole stack is free. State real prices with a date and a source (convention 4).
- **Language: en-US.** US spelling everywhere in this repo: color, behavior, license (noun and
  verb), center, organize, optimize, gray, canceled, labeled, catalog, judgment. Official names keep
  their own spelling. `pnpm lint` runs `scripts/check-us-english.mjs`, which fails on British
  spellings; a phrase that must stay (a proper name, quoted vendor text) goes in
  `scripts/us-english-allow.txt` with a reason. This is wp2next's own rule: sites the skill builds
  keep the client's spelling.
- **Commands in prose** are written `wp2next <command>`. How to type them in each tool goes in a
  tools block (convention 1); the full forms are in [reference/commands/](reference/commands/README.md).
- **Say "your AI tool"**, not "Claude Code", when something applies to every tool. Where one tool
  must be named for everyone, name the Claude desktop app first.

## 1. Tool-specific commands

When a step differs between AI tools, put one block per tool between `<!-- tools -->` and
`<!-- /tools -->`. On GitHub every tool shows, one after another. On the website the reader picks a
tool once and only that tool's block shows, on every page.

````markdown
<!-- tools -->
**Claude desktop**
```text
/wp2next:init
```
**Claude Code (terminal)**
```text
/wp2next:init
```
**Codex**
```text
$wp2next init
```
**Cursor**
```text
/wp2next init
```
<!-- /tools -->
````

- **Assume the Claude desktop app.** Most readers use the Claude desktop app's **Code** tab on macOS
  or Windows, so it is the recommended default for site owners and always comes first. The Claude
  Code CLI in a terminal, Codex (the ChatGPT desktop app or the Codex CLI) and Cursor are
  alternatives.
- Tool labels and order are fixed: **Claude desktop**, **Claude Code (terminal)**, **Codex**,
  **Cursor**, then optionally **Other agents**. Each label is a bold line on its own, followed by its
  content. The website's ids for them are `claude-desktop`, `claude-code`, `codex`, `cursor` and
  `other`. The older label **Claude Code** is still read as `claude-code` (the terminal CLI), but new
  and edited pages use **Claude Code (terminal)**.
- When the desktop app and the terminal CLI are typed the same way (for example `/wp2next:init`),
  still give each its own block: the website shows only the reader's tool.
- Every block says the same thing; only the tool-specific details differ.
- A block may hold prose, lists, several code blocks or an os block (convention 1a), not just one
  command.
- Text outside the markers is shown to everyone.

## 1a. Operating-system-specific steps

When commands, paths, keys or menus differ between operating systems, put one block per system
between `<!-- os -->` and `<!-- /os -->`. It works like a tools block: GitHub shows every system; the
website shows the reader's system (it suggests one from the browser, and the reader can change it;
the choice is remembered, like the tool choice).

````markdown
<!-- os -->
**macOS**
```bash
mkdir -p ~/Sites
```
**Windows**
```powershell
New-Item -ItemType Directory -Force "$HOME\Sites"
```
**Linux**
```bash
mkdir -p ~/Sites
```
<!-- /os -->
````

- Labels and order are fixed: **macOS**, **Windows**, then optionally **Linux**. Website ids:
  `macos`, `windows`, `linux`. Leave **Linux** out when it is the same as macOS or not worth a
  separate block; say "Linux: as macOS" in the macOS block if that helps.
- **Windows means PowerShell 7** (`pwsh`) in Windows Terminal, unless the block says otherwise.
  Fence its commands as `powershell`. Never use `&&` in a Windows block: Windows PowerShell 5.1
  can't parse it. Put each command on its own line instead.
- Keyboard shortcuts go in os blocks too, or are written for both in one line: "Cmd+I on a Mac,
  Ctrl+I on Windows".
- Paths: write `~/Sites` in prose that is shown to everyone only when it means "your home folder" on
  every system (on Windows that is `C:\Users\<you>\Sites`); inside a Windows block write
  `$HOME\Sites` or the full `C:\Users\<you>\...` form.
- **Nesting.** An os block may sit inside one tool's section of a tools block. A tools block may not
  sit inside an os block, and blocks of the same kind never nest.
- Prefer one form that works everywhere when there is one (`pnpm …`, `git …`, `gh …`,
  `vercel …`, or a wp2next script run with Python). Use an os block only where the systems really
  differ.
- WSL (Linux inside Windows) is an advanced path documented in
  [guides/windows.md](guides/windows.md); on other pages, Windows blocks are for native Windows.

## 2. Step markers

Every page in `start/` (except the overview and `if-it-stops.md`) has a marker on the line right
under its H1:

```markdown
# Step 3: Create your accounts
<!-- step: required -->
```

Use `<!-- step: required -->` for the seven numbered steps and `<!-- step: optional -->` for pages in
`start/optional/`. The website uses them for progress and badges.

The step page template:

```markdown
# Step N: <title>
<!-- step: required -->

<one paragraph: what this step does and why>

**Time:** ~X min · **Cost:** … · **You need:** …

## Do this
1. … (exact clicks or commands; tool-specific parts in a tools block)

## You'll know it worked when
- …

## If something goes wrong
- … (link to start/if-it-stops.md or guides/troubleshooting.md)

**Next:** [Step N+1](…)
```

## 3. Glossary

[glossary.md](glossary.md) is the single source for definitions. The website turns it into
tooltips, so its format is strict:

```markdown
## Term

One-line definition, plain language, 160 characters or fewer. This paragraph is the tooltip.

Optional longer paragraphs.

Related: [Other term](#other-term), [Another](#another)
Aliases: alias one, alias two
Case: exact
Kind: product
```

- **Headings** are `## Term`, one per entry, sorted alphabetically ignoring case and leading
  punctuation (so `.env file` sorts under E).
- **The first paragraph** is the tooltip: one paragraph, at most 160 characters, no links, readable
  on its own.
- **`Related:`** links other entries by their heading anchors. **`Aliases:`** lists other spellings
  and names, separated by commas. Both lines are optional and come last, in that order.
- **`Case: exact`** (optional, after `Aliases:`) tells the website to match the term and its
  aliases only with the same capitalization. Use it for names that are also ordinary words, such as
  Local, Resend or Studio.
- **`Kind: product`** (optional, last) marks the name of a product or service the docs mention
  everywhere, such as WordPress, Vercel or GitHub. The "Move my site" pages still link its first
  use; the denser guides and reference pages don't.
- **`Kind: owner`** (optional, last, instead of `product`) marks an everyday word explained for site
  owners, such as Hosting (alias "host"). Only the "Move my site" pages link it: on the guides and
  reference pages the same word often means something technical ("host name").
- **Write for the owner.** Say what the thing does for the site owner, in everyday words, and name
  the service wp2next uses for it: "The company whose computers keep your website online… Here
  that's Vercel." Technical detail goes in the later paragraphs.
- **Disambiguators.** Text in brackets at the end of a heading, as in `Plugin (WordPress)`, separates
  two meanings of one word. The website does not match the heading itself for such entries, only
  their aliases, so give each one specific aliases (`WordPress plugin`).
- **Other pages need no markup.** The website links the first use of each term or alias on a page
  (whole words; ignoring case unless `Case: exact`), skipping headings, links and code. Tables are
  skipped too, except the first column on "Move my site" pages, where a row's first cell names the
  thing ("Hosting"). It links at most one term per paragraph, list item or table cell; a
  term it passes over there is linked at its next use. The longest name wins: once "DNS host" is
  linked, a later "DNS host" is not linked as "host". Don't hand-link terms to the glossary; just use the words consistently.
- Add an entry when a page uses a term a non-developer might not know. Keep aliases specific
  enough that they don't match everyday words.

## 4. Volatile facts

Prices, plan limits, menu names, product behavior and anything else a vendor can change carry a
date and a source: "(checked 2026-12)" next to the fact, plus a link to the page it came from. A
table or page that was checked as a whole can say so once, at its top.

If a fact could not be confirmed in the vendor's own documentation, mark it **UNVERIFIED** (or, for
steps in a provider's screens, "check in the UI") rather than leaving it out silently or stating it
as fact. When you re-check a fact, update the date.

Write the marker in capitals, as `UNVERIFIED` or `(UNVERIFIED)`, so contributors can search for it.
Readers never see the tag: the website shows each one as a small "Not yet confirmed" label in the
line (and as "not yet confirmed" in glossary tooltips). Write the sentence so it still reads with
those words in place, for example "which shell it opens isn't documented (UNVERIFIED)".

## 5. Callouts

Use GitHub-flavored alerts only, and only these three:

```markdown
> [!NOTE]
> Useful background.

> [!TIP]
> A shortcut or recommendation.

> [!WARNING]
> Something that can cost money, lose data or break the live site.
```

## 5a. Expanders

On a "Move my site" page, detail that most readers can skip (a long table, the full list of
questions, a procedure needed only at one moment) can go in an expander. Use plain HTML that GitHub
renders too, with the tags on their own lines and blank lines around the Markdown inside:

```markdown
<details>
<summary>When the AI tool asks for a key, open this</summary>

1. The AI tool gives you a command to run…

</details>
```

- **The summary says when to open it** or what is inside, in plain words. The website shows it
  closed, with the summary as the button.
- **Keep the H2 outside**, above the expander, with a sentence or two everyone reads. Links to the
  section's anchor keep working, and the page's contents list still shows it.
- **Never hide the essentials.** "Do this", "You'll know it worked when" and "If something goes
  wrong" stay visible.
- Tools and os blocks may sit inside an expander; expanders don't nest.

## 6. Links

- **Between docs:** relative links (`../guides/seo.md`, `glossary.md#dns`). The website rewrites them
  to its own URLs. Give a link words that say where it goes. If its text is only the file's path
  (`[guides/seo.md](guides/seo.md)`), the website shows the target page's title instead, so the
  site never reads like a file listing; on GitHub the path still shows.
- **Into the skill:** repo-relative paths from the doc's location, for example
  `../skills/wp2next/references/playbooks/index.md` from `docs/`.
- **Outside:** full `https://` links to the vendor's own pages wherever possible. When a source
  link's text is the bare address (`[claude.com/pricing](https://claude.com/pricing)`), the website
  shows only the root domain as the text: `claude.com`, and `chatgpt.com` for
  `learn.chatgpt.com`, with `www.` dropped. The link still goes to the
  full address; the full host and path stay in its accessible name (minus language parts such as
  `en`) and in the hover text, and the external-site mark is
  unchanged. Write the address as
  you like in the Markdown; on GitHub it shows as written. A link with real words ("Vercel's
  pricing page") is left alone. The legal pages (`apps/web/content/legal/`) are the exception: their
  addresses show in full, exactly as written, because the visible text is the approved wording.
- **Anchors** follow GitHub's rules: lowercase, spaces become hyphens, punctuation is dropped
  (`## Domain (last)` → `#domain-last`).

## 7. Inline code

Commands and file names go in single backticks: `wp2next migrate`, `.env.local`. Keyboard
shortcuts are plain text (Ctrl+V), except one that contains a backtick: that needs a code span with
double backticks and a space inside each end, so for the Terminal pane write ``` `` Ctrl+` `` ```. A
lone backtick otherwise opens a code span that swallows the rest of the paragraph. The website build lists every unbalanced backtick it finds
(set `WP2NEXT_DOCS_STRICT=1` to make any docs problem fail the build).

## 8. Tables on "Move my site" pages

Keep them to a few short columns. On phones the website shows each row as a block: the first cell
as its title, then each other cell under its column head. A column headed "What you do…" moves up
to follow the title, so put the reader's own actions in a column with that heading.

For a list where each row is a title with a short explanation, put `<!-- table: rows -->` on its
own line, with a blank line after it, right before the table. Column 1 is the title, column 2 the
explanation, and any further columns are short values (a time, a cost). The website shows each row
as the title with its explanation under it and the values at the end; on phones the values follow as
small labeled lines. GitHub ignores the comment and shows the plain table. Use it only for tables
in that shape (the step list and the cost table on the Move my site start page).

```markdown
<!-- table: rows -->

| Item | Service and notes | Typical cost |
|---|---|---|
| Hosting | **Vercel** Pro. The free plan is for personal, non-commercial sites only | $20/month |
```

## Command reference pages

Each file in `reference/commands/` describes one sub-command for people, in this shape:

```markdown
# wp2next <cmd>
<one line>

| | |
|---|---|
| Synopsis | `wp2next <cmd> [args]` (Claude desktop and Claude Code plugin: `/wp2next:<cmd>`) |
| Changes code | yes / no / … |
| Touches outside services | … (asks before each) |
| Reads | … |
| Writes | … |

## What it does
## Arguments and options
## Examples
## Related
```

The source of truth for behavior is `skills/wp2next/references/commands/<cmd>.md`. If the docs and
the skill disagree, the skill wins and the docs need fixing.

## Privacy in examples

Use placeholders in every example: `example.com`, `mysite.local`, `acme`, `GTM-XXXXXXX`. Never a
real client's domain, name, IDs, email addresses or screenshots, and never a real secret.

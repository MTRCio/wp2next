# Companion skills

> [!NOTE]
> For people running migrations (freelancers, agencies, developers). Moving your own site? Start with [Move my site](../start/README.md).

wp2next works on its own. **Companion skills** are optional add-ons, made by Sanity, Vercel, the
Next.js team, Microsoft, Resend, Paul Bakaus (Impeccable) and others, that give your AI assistant
extra know-how for parts of the job: modeling content in Sanity, writing fast React, deploying to
Vercel, sending form emails, editing copy, reviewing and redesigning a site's look, reviewing a
finished site. wp2next decides when to use each one, and its own rules win when the advice
disagrees.

You can install them during `wp2next init`, which asks first, or any time with the commands below.
`wp2next doctor` shows which ones you have.

## Do I need them?

No. They help in four places:

- **While building:** the Sanity skills and two React skills give the assistant better patterns for
  content models, rich text and components. Worth installing.
- **After the new site matches the old one:** review skills look for speed, accessibility, search and
  hosting-cost improvements. wp2next runs these through `wp2next optimize`.
- **For forms and copy:** the Resend skills help set up form emails (Resend is wp2next's default way
  to send form submissions), and Humanizer edits text that wp2next writes for you in
  `wp2next content` so it reads like a person wrote it.
- **For design:** Impeccable runs wp2next's design reviews and redesigns (`critique`, `audit`,
  `polish`, `facelift`). See [Impeccable](#impeccable-design-reviews-and-redesigns) below.

## What each one does

| Name | Made by | What it helps with | When wp2next uses it |
|---|---|---|---|
| Sanity agent toolkit | Sanity | Moving content into Sanity, content models, rich text, settings pages, SEO metadata | During the build |
| React best practices | Vercel | About 60 rules for fast React and Next.js code | During the build, and `optimize react` |
| Composition patterns | Vercel | Clean, reusable component designs | During the build |
| Vercel plugin, or the lighter `vercel-cli` skill | Vercel | Creating the Vercel project, settings, domains, deploys | Going live |
| Playwright | Microsoft | Looking at pages in a real browser | Checking pages |
| Web design guidelines | Vercel | Reviews the site's code for accessibility, focus, forms and typography issues | `optimize design`, after sign-off |
| Vercel optimize | Vercel | Finds cost and speed savings from your live site's Vercel numbers | `optimize vercel`, after launch |
| Next.js skills | Next.js team | Checking a running site for errors; trimming JavaScript; newer caching features | `optimize` and `upgrade` |
| Next.js DevTools MCP | Next.js team | Lets the assistant read errors and routes from the running dev server | Debugging |
| Resend skills (plugin includes Resend's MCP server) | Resend | Sending email from the contact form, sending-domain setup, email best practices | Building forms, going live, handing over |
| Humanizer | Independent (open source, MIT) | Removes typical AI-writing patterns from text without changing what it says | `wp2next content` (rewrites, alt text, meta descriptions, FAQs) |
| Impeccable | Paul Bakaus (independent, open source, Apache-2.0) | Design and usability critique, accessibility and layout audits, polish, full redesigns | `critique`, `audit`, `polish`, `facelift`, migration phase 10 |

Some of the Next.js tools need Next.js 16. Sites built with wp2next 1.x use Next.js 15; run
`wp2next upgrade` first (see [updating.md](updating.md)).

### Impeccable (design reviews and redesigns)

Impeccable is a design skill for AI coding assistants created by
[Paul Bakaus](https://www.paulbakaus.com). It is open source under the Apache-2.0 license
([github.com/pbakaus/impeccable](https://github.com/pbakaus/impeccable), docs at
[impeccable.style](https://impeccable.style/docs/)) and started from Anthropic's
[frontend-design skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design).
It is an independent project, not made by or affiliated with MTRC or wp2next. (checked 2026-12)

It is the companion wp2next calls on most: four sub-commands and one migration phase are built on
it. wp2next's own website, wp2next.mtrc.io, was designed and reviewed with Impeccable's critique,
audit and polish.

| wp2next command | What Impeccable does | Changes code? |
|---|---|---|
| `wp2next critique [page]` | Runs Impeccable's critique on the side and saves a design and usability report | No |
| `wp2next audit [page]` | Runs Impeccable's audit (accessibility, performance, theming, responsive layout, anti-patterns), plus its rule-based detector as a quick check | No |
| `wp2next polish [page]` | Runs Impeccable's polish on a separate branch and gives you the diff to review | Yes, on its own branch |
| `wp2next facelift` | The whole redesign: `init` writes `PRODUCT.md`, `document` writes `DESIGN.md`, critique and audit score the current site, `shape` suggests a direction (optional), then the redesign, then `polish`, `harden`, `adapt` and `optimize` | Yes |
| `wp2next migrate`, phase 10 (mobile and quality) | Runs critique and audit on the side | No |
| `wp2next doctor` | Checks that Impeccable is installed and up to date, prints the install command for your AI tool, and mentions its telemetry and design hook | No |
| `wp2next init` | The Quality question asks whether to use Impeccable; the recommended answer includes it | No |

Impeccable writes `PRODUCT.md`, `DESIGN.md` (`apps/web/DESIGN.md` in a wp2next project) and files
in `.impeccable/`. wp2next adds its own reports in `.impeccable/reports/`.

It's optional. If it isn't installed, or you said no in `init` (`quality.useImpeccable` is
`false`), each of these commands uses wp2next's built-in checklist instead. Its suggestions also go
through wp2next's process rules: design tokens only, no inline styles, shared components, and in
pixel mode no desktop change without your approval.

## Why wp2next sometimes says no to their advice

These skills are written for brand-new Next.js apps. A wp2next site is a careful copy of an existing
WordPress site, so a few common tips would break it. wp2next blocks these, and tells you so in its
reports:

- **"Use `next/image`" and "use `next/font`".** Both change how images and text are laid out, which
  breaks the pixel-for-pixel match with the old site. wp2next uses its own image component that gets
  the same speed benefits (sizes, lazy loading, a preloaded main image) without changing the layout.
- **"Add Tailwind classes", "use shadcn/ui", "run the bootstrap command".** wp2next keeps styles in
  CSS Modules with shared design tokens. Mixing approaches makes the site harder to maintain.
- **"Rewrite this title or description."** Page titles, descriptions and URLs stay the same as the
  old site unless you approve a change, so search rankings carry over.
- **"Turn on Cache Components" or "use Sanity Live".** wp2next's update method (Sanity tells the site
  when content changes) is simpler. Newer caching is available later as a separate, opt-in change.
- **"Change this Vercel setting."** wp2next lists these for you and asks before each one, because
  some change what you pay.
- **"Install Resend from the Vercel Marketplace."** That ties the Resend account to whoever's Vercel
  team installed it, which makes handing the site over hard. wp2next has the site owner create their
  own Resend account instead. ([Resend's Vercel guide](https://resend.com/docs/guides/vercel-marketplace-integration), checked 2026-12)
- **"Make this copy more persuasive."** Rewrites never add claims, numbers, prices or testimonials
  that weren't there, and every edit is saved as a draft you review and publish yourself. Humanizer
  makes text read better for people; it is not a way to hide AI use (its own docs say AI detectors
  still flag most of its output).

Before you've signed off that the new site matches the old one, review skills only
report. After sign-off, `wp2next optimize` applies safe fixes and asks about anything that changes
the look. See [Speeding up the finished site](#speeding-up-the-finished-site).

## Install

The installer for most of these is the cross-tool `skills` command, which runs on Node 24 (the toolchain baseline).

There are two kinds of commands below:

- **Terminal commands** (in `bash` blocks) run in a terminal. Your assistant can run them for you
  after asking.
- **Slash commands** (starting with `/`) are typed into a Claude Code chat. Only you can type them;
  your assistant can't. Every Claude Code plugin install has a terminal form too
  (`claude plugin install …`), so you only need the slash form if you prefer it.

### Claude Code

```bash
claude plugin install sanity@claude-plugins-official
claude plugin install playwright@claude-plugins-official
npx skills add vercel-labs/agent-skills --skill react-best-practices -g -a claude-code
npx skills add vercel-labs/agent-skills --skill composition-patterns -g -a claude-code
vercel setup skills                     # the vercel-cli skill; re-run after updating the Vercel CLI
```

If `claude plugin install` says the plugin isn't found, run
`claude plugin marketplace update claude-plugins-official` and try again. Then type `/reload-plugins`
in Claude Code (or start a new session) so the plugins load.

The same plugin installs as slash commands, if you'd rather type them in the chat:

```
/plugin install sanity@claude-plugins-official
/plugin install playwright@claude-plugins-official
/reload-plugins
```

For forms and copy:

```bash
claude plugin install resend@claude-plugins-official
claude plugin marketplace add blader/humanizer
claude plugin install humanizer@humanizer        # needs Claude Code 2.1.142 or newer
```

On an older Claude Code, install Humanizer with
`npx skills add blader/humanizer -g -a claude-code` instead.

After sign-off (for `optimize`):

```bash
npx skills add vercel-labs/agent-skills --skill web-design-guidelines -g -a claude-code
npx skills add vercel-labs/agent-skills --skill vercel-optimize -g -a claude-code
npx skills add vercel/next.js --skill next-dev-loop -g -a claude-code
npx skills add vercel/next.js --skill next-bundle-optimizer -g -a claude-code
npx add-mcp next-devtools-mcp@latest
```

Prefer the full Vercel plugin? `claude plugin install vercel@claude-plugins-official` in a terminal
(or `/plugin install vercel@claude-plugins-official` in the chat), then `/reload-plugins`.

### Codex

```bash
npx skills add sanity-io/agent-toolkit -g -a codex
codex mcp add Sanity --url https://mcp.sanity.io
npx skills add vercel-labs/agent-skills --skill react-best-practices -g -a codex
npx skills add vercel-labs/agent-skills --skill composition-patterns -g -a codex
npx skills add microsoft/playwright-cli --skill playwright-cli -g -a codex
npx skills add resend/resend-skills -g -a codex
npx skills add blader/humanizer -g -a codex
vercel setup skills
```

For `optimize`, use the same `--skill` lines as Claude Code with `-a codex`. Codex's sandbox blocks
network access and local servers by default, so approve those steps when `optimize` asks.

### Cursor

```bash
npx skills add sanity-io/agent-toolkit -g -a cursor
npx sanity@latest mcp configure
npx skills add vercel-labs/agent-skills --skill react-best-practices -g -a cursor
npx skills add vercel-labs/agent-skills --skill composition-patterns -g -a cursor
npx skills add microsoft/playwright-cli --skill playwright-cli -g -a cursor
npx skills add resend/resend-skills -g -a cursor
npx skills add blader/humanizer -g -a cursor
vercel setup skills
```

Sanity's plugin is also in the Cursor Marketplace. The Vercel plugin installs with
`npx plugins add vercel/vercel-plugin`.

### Other assistants

Use the same `npx skills add …` commands with your assistant's name after `-a` (the
[skills installer docs](https://github.com/vercel-labs/skills) list them), or leave `-a` off and pick
from the list it shows.

Full table with every command: the skill's own `references/companions.md`.

### Impeccable (any AI tool)

Impeccable has its own installer, which asks whether to install for one project or for all of them:

```bash
npx impeccable install            # outside a project
pnpm dlx impeccable install       # from inside a wp2next project
```

Claude Code plugin and Codex hook steps: [Facelift: What you need](facelift.md#what-you-need).
Every other tool: [Impeccable's docs](https://impeccable.style/docs/).

## Privacy notes

- The **Vercel plugin** runs a small check at the start of each session and sends usage telemetry
  when a skill is used. Turn telemetry off by setting `VERCEL_PLUGIN_TELEMETRY=off` in your
  environment. The lighter `vercel-cli` skill has no such hooks.
  ([Vercel plugin docs](https://vercel.com/docs/agent-resources/vercel-plugin), checked 2026-12)
- **Vercel optimize** reads your project's usage and speed numbers through your Vercel login. Its
  most detailed, page-by-page advice needs Vercel's paid Observability Plus add-on.
  ([skill source](https://github.com/vercel-labs/agent-skills/tree/main/skills/vercel-optimize), checked 2026-12)
- The **Resend plugin** connects to Resend's hosted MCP server, which you sign in to in the browser
  (no key pasted). It can read your Resend account; wp2next asks before anything that sends email or
  creates or deletes domains, keys or webhooks.
  ([Resend MCP docs](https://resend.com/docs/mcp-server), checked 2026-12)
- **Humanizer** is a set of written instructions for the assistant; it doesn't send your text anywhere
  on its own. ([source](https://github.com/blader/humanizer), checked 2026-12)
- **Impeccable** has telemetry on by default: it anonymously records which design directions were
  shown and which one was picked. Turn it off with `npx impeccable telemetry off` (or
  `pnpm dlx impeccable telemetry off` in a project), or set `DO_NOT_TRACK=1`. Its installer also
  offers a design hook that runs its detector after UI edits; `/impeccable hooks off` turns it off.
  ([Impeccable docs](https://impeccable.style/docs/), checked 2026-12)
- None of these need your passwords or keys in the chat. If one asks you to paste a token, don't.

## Speeding up the finished site

`wp2next optimize` runs the review skills on the side while you keep working:

1. It builds the site and records "before" screenshots and Lighthouse speed scores.
2. Each review skill writes a report. Nothing changes yet.
3. You see one combined list, sorted by how much each fix helps. Each item is marked:
   - **safe:** nothing visible changes;
   - **visual:** the look changes (in pixel mode, desktop changes count as a departure from the old
     site and need your OK);
   - **content:** words, titles or URLs change (always needs your OK);
   - **hosting:** a Vercel or Sanity setting (you approve each one);
   - **blocked:** conflicts with a wp2next rule, shown with the reason.
4. Approved fixes go on a separate branch. wp2next then takes "after" screenshots and proves nothing
   changed that you didn't approve, and compares speed scores. A drop in accessibility or search scores
   stops the merge.
5. You choose what to merge.

You can run one area at a time: `wp2next optimize react`, `bundle`, `caching`, `design`, `seo` or
`vercel`. Three more areas use wp2next's own checks and need no companion: `ia` (how pages are
organized and linked), `redirects` (old WordPress addresses still reach the right page) and
`structure` (turning repeated content like team members or locations into proper Sanity entries).

## Updating and removing

- Skills from the `skills` installer: `npx skills check`, then `npx skills update <name> -g -y`;
  remove with `npx skills remove <name> -g`.
- Claude Code plugins: `claude plugin update <name>@<marketplace>` in a terminal, then
  `/reload-plugins` in the chat; or `/plugin` → Installed in the chat.
- `vercel-cli` skill: run `vercel setup skills` again.
- Impeccable: `npx impeccable update` (`pnpm dlx impeccable update` in a project).
- Uninstalling wp2next leaves companion skills alone unless you ask.

## Sources (checked 2026-12)

- Sanity agent toolkit: <https://github.com/sanity-io/agent-toolkit>
- Vercel agent skills: <https://github.com/vercel-labs/agent-skills>
- Vercel plugin: <https://github.com/vercel/vercel-plugin>, <https://vercel.com/docs/agent-resources/vercel-plugin>
- `vercel setup`: <https://vercel.com/docs/cli/setup>
- Next.js skills and MCP: <https://github.com/vercel/next.js/tree/canary/skills>, <https://nextjs.org/docs/app/guides/ai-agents>, <https://nextjs.org/docs/app/guides/mcp>
- Playwright CLI skill: <https://github.com/microsoft/playwright-cli>
- `skills` installer: <https://github.com/vercel-labs/skills>
- Claude Code plugin commands: <https://code.claude.com/docs/en/plugin-marketplaces>
- Resend skills and MCP: <https://github.com/resend/resend-skills>, <https://resend.com/docs/mcp-server>
- Humanizer: <https://github.com/blader/humanizer>
- Impeccable: <https://github.com/pbakaus/impeccable>, <https://impeccable.style/docs/>; author
  <https://www.paulbakaus.com>; based on Anthropic's frontend-design skill
  <https://github.com/anthropics/skills/tree/main/skills/frontend-design>

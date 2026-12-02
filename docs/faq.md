# Frequently asked questions

Short, honest answers for site owners and for the people who build sites for them. Each answer
links to the page with the details. Prices and product facts were checked in December 2026; they
change, so follow the source links before you pay for anything.

## Is it free? What does it cost?

wp2next itself is free and open source (MIT license). The services the new site runs on are not
all free. A real business site needs at least two paid plans: your AI tool and Vercel Pro.

| Item | Typical cost (checked 2026-12) | Source |
|---|---|---|
| AI tool | Usually $20/month (Claude Pro for the Claude desktop app or Claude Code, or ChatGPT Plus for Codex), enough for upkeep. For the migration itself we recommend a plan around $100/month (Claude Max, or ChatGPT Pro for Codex): a $20 plan often runs out of usage on the rebuild. The free Claude plan does not include Claude Code, so the app's Code tab needs Pro or above. Cursor: price not confirmed, see [step 1](start/1-pick-your-ai-tool.md) | [claude.com/pricing](https://claude.com/pricing), [learn.chatgpt.com/docs/pricing](https://learn.chatgpt.com/docs/pricing) |
| Vercel (hosting) | $20/month (Pro). The free Hobby plan is for personal, non-commercial use only, which rules out a business site | [vercel.com/pricing](https://vercel.com/pricing) |
| Sanity (content) | $0 (Free) for most small sites | [sanity.io/pricing](https://www.sanity.io/pricing) |
| Resend (form emails) | $0 (Free: 100 emails a day, 3,000 a month). Not needed if your form submissions already go to another service, such as HubSpot | [resend.com/pricing](https://resend.com/pricing) |
| GitHub (code) | $0 | [github.com/pricing](https://github.com/pricing) |
| Local (WordPress copy) | $0 | [localwp.com](https://localwp.com/) |

Optional extras can add costs: a consent banner service, a paid analytics tool, a CRM plan, or more
Vercel seats ($20/month for each extra person who deploys). Your domain stays where it is.
Details by role: [guides/accounts-and-plans.md](guides/accounts-and-plans.md).

## How long does it take?

We don't publish a time estimate for the move itself, because there isn't measured data to back one
yet. The setup steps have rough times in [start/README.md](start/README.md#how-long-it-takes). What makes it
longer or shorter:

- **The size of the site** and how many kinds of page it has.
- **How it was built.** A site built with a builder that has a tested or draft playbook goes more
  smoothly than one that only has starter notes (see [What isn't supported?](#what-isnt-supported)).
- **The mode.** A facelift takes longer than pixel or faithful mode, because it needs design
  decisions and approval before the build ([guides/facelift.md](guides/facelift.md)).
- **Your answers.** The agent stops at each checkpoint for your review, and before anything that
  costs money or that other people can see.
- **Outside waits.** Verifying a sending domain for form emails can take minutes to hours. Moving a
  domain to another registrar can take up to a week, and can be blocked for 60 days after a recent
  registration or transfer ([guides/handoff.md](guides/handoff.md#domain-last)).

A migration is a long job with many steps, so pick an AI plan with generous usage limits. You don't
have to do it in one sitting: progress is saved after each phase.

## Do I need to know how to code?

No. You need to be comfortable answering an AI assistant's questions and, now and then, pasting a
command it gives you. In the Claude desktop app most of the work happens in the chat: questions
appear as clickable choices and each change as a before-and-after view. A few setup steps need
commands pasted into a terminal (the app has a Terminal pane for that). The agent writes the code;
you decide, review and approve. The site-owner track, [start/README.md](start/README.md), assumes no
coding knowledge.

It helps to have a developer on call if your site uses a page builder that wp2next only has starter
notes for, or if something needs fixing by hand.

## Will my Google rankings drop?

wp2next is built to keep everything search engines rely on, and it checks this instead of assuming
it. It can't guarantee rankings, because search engines decide those.

What it does:

- **Keeps the same addresses.** wp2next keeps WordPress's URLs, trailing slashes included. When
  every URL stays the same, Google treats the move as a hosting change
  ([Google](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes),
  checked 2026-12).
- **Redirects anything that moves** with one permanent redirect straight to the new page, never to
  the home page.
- **Compares every page before launch.** `wp2next seo parity` checks titles, descriptions, canonical
  addresses, structured data, headings, the sitemap and `robots.txt` against WordPress. Launch waits
  until each blocker is fixed or you approve it as an intended change.
- **Measures before and after.** Lighthouse runs on the old and new site; the new site's
  accessibility and SEO scores must not be lower, unless you accept a difference in writing.
- **Hides the new site until launch**, so it can't compete with the live one.

Details: [guides/seo.md](guides/seo.md).

## Can I still edit my content?

Yes. Content moves into Sanity, and you edit it in **Sanity Studio**, a website you log in to, which
replaces the WordPress admin. Changes you publish there show up on the live site.

Sanity's free plan allows up to 20 people who can edit, with two roles (Administrator and Viewer).
If you need editors who can't change settings, that's the paid Growth plan (checked 2026-12,
[sanity.io/pricing](https://www.sanity.io/pricing)). wp2next's content commands never publish for
you: suggested rewrites arrive in Studio as drafts for you to review
([guides/content.md](guides/content.md)).

## What happens to my WordPress site, email and domain?

- **WordPress:** wp2next only reads it. It works from a copy on your computer (in Local) and never
  changes your live site. The live site keeps serving visitors until the domain is switched at
  launch. wp2next doesn't cancel your WordPress hosting; when to do that is your decision.
- **Email:** your email keeps working. The recommended switch changes only the two website records
  and leaves the email records (MX, SPF, DKIM, DMARC) alone. See
  [Will my email break when I switch DNS?](#will-my-email-break-when-i-switch-dns)
- **Domain:** it stays with you. At launch it is pointed at the new site on Vercel. wp2next asks
  before every DNS change and never changes DNS without an explicit request.

Delete the WordPress copy on your computer once the project is finished: it holds everything the
live site holds ([guides/wordpress-into-local.md](guides/wordpress-into-local.md#privacy)).

## What isn't supported?

wp2next is aimed at business and marketing sites: pages, posts, menus, forms, tracking and SEO.
Some things are **not covered yet**:

- **Online shops (WooCommerce).** There is no playbook or phase for products, carts, checkout or
  orders, and wp2next deliberately never reads WooCommerce order tables.
- **Membership sites and online courses (LMS plugins).** Not covered yet. Nothing in the process
  handles logins, paid access or course progress.
- **WordPress users and comments.** wp2next never reads user accounts, comments or stored form
  entries, for privacy reasons, so they don't move to the new site. Forms themselves are rebuilt
  and send new submissions by email, and optionally to HubSpot or monday CRM.
- **More than one language.** Possible, but outside the default phases: agree the URL scheme with
  the agent before content modeling starts.

How well each way of building a WordPress site is covered (checked 2026-12, from the
[playbook index](../skills/wp2next/references/playbooks/index.md)):

| Coverage | Builders and themes |
|---|---|
| Draft playbook (used on one migration) | Gutenberg (block editor), block themes (including the no-Local REST route), PHP-template themes |
| Starter notes only (detection signals, UNVERIFIED, need contributions) | Elementor, Divi, WPBakery, Beaver Builder, Bricks, Oxygen (classic, up to 4.x), Avada |
| No playbook yet | ACF flexible-content themes, Breakdance, Thrive Architect, SiteOrigin, Visual Composer, Brizy, Zion |

Block-plugin suites that store regular blocks (Kadence Blocks, Spectra, GenerateBlocks, Stackable,
CoBlocks) start from the Gutenberg playbook. With no playbook or only starter notes, the agent
records what it learns as it goes, and `wp2next contribute` can turn those notes into a playbook for
the next person.

## Which AI tool should I pick?

| If you... | Use |
|---|---|
| Have no preference | **The Claude desktop app** (its **Code** tab), on a Mac or Windows PC. It runs Claude Code, which wp2next was built and tested with, without a terminal window. Needs a paid Claude plan: we recommend Max ($100/month) for the migration and Pro ($20/month) for upkeep afterwards |
| Prefer working in a terminal | **Claude Code (terminal)**: the same Claude Code and the same plan, typed into a terminal |
| Already pay for ChatGPT | **Codex**, in the ChatGPT desktop app or as a terminal tool. Every ChatGPT plan includes it: we recommend Pro ($100/month) for the migration and Plus ($20/month) for upkeep afterwards |
| Already use Cursor | **Cursor**. Its documentation moved during 2026 and its current plans could not be confirmed, so treat Cursor details as less certain |
| Use something else (Gemini CLI, VS Code with Copilot, Devin, OpenCode) | It probably works: wp2next runs in any tool that supports Agent Skills |

Prices checked 2026-12. Install steps, plans and sources: [guides/ai-environments.md](guides/ai-environments.md).
The site-owner version of this choice is [Step 1](start/1-pick-your-ai-tool.md).

## Who owns everything?

You do. The code is in your own GitHub repository, the site runs on your own Vercel account, the
content is in your own Sanity project, and form emails go through your own Resend account. wp2next is
MIT-licensed, so there's no license fee and no platform to stay on.

If someone builds the site for you, the recommended setup is that **you** create those accounts and
invite them in. If they build in their own accounts first, `wp2next handoff` transfers everything to
you in a safe order. Either way, the domain should always stay in the business's name. See
[guides/accounts-and-plans.md](guides/accounts-and-plans.md#who-should-own-the-accounts).

## What if it stops halfway?

Nothing is lost. Progress is saved in the project's `wp2next.json` after each phase, so you can close
your AI tool and continue later.

1. Run `wp2next status` to see which phase you're in and what comes next.
2. Run `wp2next doctor` if something seems broken. It checks your tools and logins, changes nothing,
   and tells you how to fix each problem.
3. Follow [start/if-it-stops.md](start/if-it-stops.md), or
   [guides/troubleshooting.md](guides/troubleshooting.md) for the details.
4. Still stuck? `wp2next feedback bug` drafts a GitHub issue with private details removed and posts it
   only if you say yes.

## Can my agency or freelancer do it for me?

Yes. wp2next was built for bulk migrations of about 45 WordPress sites, and it's
designed for people who rebuild sites for others. They run the migration with their own AI tool;
you keep ownership of the accounts.

Ask them to use client-owned accounts (yours, with them invited), to run `wp2next handoff` at the
end, and to give you `HANDOFF.md`, your own guide to the site. Their track starts at
[guides/README.md](guides/README.md).

## Is my data sent anywhere?

wp2next itself sends nothing without your yes.

- **The migration counter is opt-in.** After the last phase, wp2next asks once whether to count the
  finished migration. The anonymous count sends the wp2next version, mode, builder type, a page-count
  range, your AI tool, the month and a random report number: no domain, names or other client
  details. You see the exact text first. It's posted as a GitHub issue, which shows the GitHub
  account that posted it. Say no and nothing is sent
  ([guides/handoff.md](guides/handoff.md#counting-the-finished-migration)).
- **Bug reports and playbook contributions** (`feedback`, `contribute`) are scrubbed of domains,
  names, IDs, paths, emails and phone numbers, shown to you, and sent only after a yes.
- **Private data stays out.** wp2next never reads WordPress user accounts, comments, stored form
  entries or shop orders, and never prints passwords or API keys.

Your AI tool sees the files and command output it works with, under its own provider's terms. Some
optional companion skills have their own settings, for example the Vercel plugin's usage telemetry,
which you can turn off ([guides/companion-skills.md](guides/companion-skills.md#privacy-notes)).

## Can I go back to WordPress?

Before launch, there's nothing to go back from: your WordPress site is untouched and still live
while the new site is built and checked.

Soon after launch, yes: undo the DNS switch (see the next question). wp2next never changes or
deletes your WordPress site or hosting, so it stays wherever it is until you cancel it; keep paying
for it for about a month after launch for exactly this reason. Moving back to WordPress for good,
months later, isn't something wp2next has a command for: the content edited in Sanity since launch
wouldn't be in WordPress. The handover makes backups of the code, content and every DNS record
before anything moves ([guides/handoff.md](guides/handoff.md#backups)).

## Can I undo the switch?

Yes, as long as the old WordPress hosting is still running and you saved your DNS records before the
switch (the go-live steps make you do both).

- **The new site has a problem** (a page broke after a change): don't touch DNS. Roll back to the
  previous version on Vercel; that takes effect straight away.
- **You need WordPress back:** put the two website records back to the values you saved. With the
  short TTL set before launch, most visitors are back on WordPress within minutes.
- **If the whole DNS provider was changed** (new nameservers), switching back can take 24–48 hours
  again. That's one reason wp2next recommends changing only two records.

Details: [start/7-go-live.md](start/7-go-live.md#if-you-need-to-undo-the-switch) and, for the people
doing it, [guides/dns-cutover.md](guides/dns-cutover.md#12-rollback).

## Will my email break when I switch DNS?

Not if the email records are left alone, and the recommended switch leaves them alone.

Your domain's DNS holds separate records for the website and for email. Going live changes only the
website records (the apex A record and the `www` CNAME) so they point at Vercel. The email records
(MX, SPF, DKIM, DMARC) and any verification records stay exactly as they are, so Google Workspace,
Microsoft 365 or whatever you use keeps working.

Email is at risk in one case: moving the whole DNS to a new provider ("changing nameservers"). Then
every email record must be copied to the new provider **before** the switch, or email stops. Before
anything changes, you and the AI tool save a copy of every record, and after the switch you send a
test email both ways. Details: [start/7-go-live.md](start/7-go-live.md#what-actually-changes) and
[guides/dns-cutover.md](guides/dns-cutover.md#3-protect-email).

The site's own form email (Resend) uses a separate sending subdomain, so it doesn't touch your
mailbox's records either.

## How long does DNS take?

Usually minutes, sometimes a few hours, and up to 48 hours if the DNS provider itself changes
(checked 2026-12, [Vercel](https://vercel.com/docs/domains/troubleshooting)).

- **Two days before launch**, the TTL on the two website records is lowered to about 60–300 seconds.
  TTL is how long other servers may keep the old answer, so this makes the switch, and any undo, fast.
- **On launch day**, after the two records change, most visitors see the new site within minutes, up
  to the old TTL. Vercel then issues the security certificate (the padlock), usually within a few
  minutes of seeing the new records.
- **Changing nameservers** instead can take 24–48 hours, during which some visitors still see the old
  site. Keep WordPress running until it's done either way.
- **Search engines** take longer: allow about 48 hours before search data looks normal, and a Search
  Console verification record can take 2–3 days to start working.

Timeline in detail: [guides/dns-cutover.md](guides/dns-cutover.md#9-timeline).

## Does it work on Windows?

Yes. wp2next supports Windows natively: the Claude desktop app has Windows installers (x64 and ARM),
Local runs on Windows, and wp2next's own helper scripts are written in Python and Node.js, so the
same commands work in PowerShell, on a Mac and on Linux. The docs show Mac and Windows commands side
by side.

What to know:

- **Windows 11 is recommended.** The screenshot and parity checks use Playwright, which doesn't
  support Windows 10 natively (checked 2026-12, [Playwright](https://playwright.dev/docs/intro)).
- **The basic tools install with `winget`:** PowerShell 7, Git for Windows, Node.js 24, pnpm, Python
  and Chrome. [guides/windows.md](guides/windows.md) has each step.
- **No sandbox on native Windows.** Claude Code has no sandbox there (it does in WSL2), so on
  Windows your approvals are the safeguard. Keep the app in **Manual** or **Accept edits** mode.
- **The macOS Keychain secret store is Mac only.** Use a password manager, Vercel or a `.env` file
  ([guides/secrets.md](guides/secrets.md)).
- **WSL2** (Linux inside Windows) is a documented advanced path for agencies whose teams work on
  Macs. Site owners should use the native setup.

wp2next is developed on macOS, and the Windows path hasn't yet been through a full real migration,
so if something on Windows doesn't match the docs, `wp2next feedback bug` helps us fix it.

## Does it work on Linux?

Yes. The commands are the same as on a Mac, apart from installing tools with your distribution's
package manager. The Claude desktop app has a Linux beta for Ubuntu and Debian (checked 2026-12,
[desktop-linux](https://code.claude.com/docs/en/desktop-linux)), and Claude Code also runs in a
terminal. Local has a Linux version too. The macOS Keychain secret store isn't available; pick
another one ([guides/secrets.md](guides/secrets.md)).

Setup details per AI tool: [guides/ai-environments.md](guides/ai-environments.md).

## More questions

- Words you don't recognize: [glossary.md](glossary.md)
- Windows setup: [guides/windows.md](guides/windows.md)
- Something went wrong: [start/if-it-stops.md](start/if-it-stops.md) and
  [guides/troubleshooting.md](guides/troubleshooting.md)
- Ask or report a problem: [github.com/MTRCio/wp2next/issues](https://github.com/MTRCio/wp2next/issues)

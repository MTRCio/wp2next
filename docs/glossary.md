# Glossary

Plain-language definitions of the words these docs use. The website shows the first paragraph of
each entry as a tooltip the first time a term (or one of its aliases) appears on a page. The format
is described in [CONVENTIONS.md](CONVENTIONS.md#3-glossary).

## A record

A DNS record that points a name, such as `example.com`, to a server's IPv4 address. At cutover the domain's A record points to Vercel.

Copy the value Vercel shows under **Project → Settings → Domains**: it's set per project, so don't
copy one from a guide (checked 2026-12). See [guides/dns-cutover.md](guides/dns-cutover.md#5-the-vercel-records).

Related: [DNS record](#dns-record), [Apex domain](#apex-domain), [AAAA record](#aaaa-record), [CNAME record](#cname-record)
Aliases: A records
Case: exact

## AAAA record

A DNS record that points a name to an IPv6 address. Remove the domain's AAAA records at cutover: Vercel doesn't serve custom domains over IPv6.

Leftover AAAA records send some visitors to the old server (checked 2026-12,
[Vercel](https://vercel.com/docs/domains/troubleshooting)).

Related: [A record](#a-record), [DNS record](#dns-record)
Aliases: AAAA, AAAA records

## Accessibility

Whether people with disabilities can use a site, for example with a screen reader or keyboard only. WCAG is the usual standard.

WCAG (Web Content Accessibility Guidelines) sets testable rules at levels A, AA and AAA. wp2next
checks the new site against WCAG 2.2 AA in `wp2next compliance` (an automated scan plus a manual
checklist) and makes sure the new site's Lighthouse accessibility score is not lower than
WordPress's before launch. An automated scan finds many problems but not all of them.

Related: [Lighthouse](#lighthouse), [Compliance scan](#compliance-scan)
Aliases: WCAG, WCAG 2.2 AA, a11y

## AEO

Answer engine optimization: making a site easy for AI search tools (Google AI Overviews, ChatGPT, Perplexity, Copilot) to find and quote.

Google says optimizing for its AI search "is still SEO": no special files or markup are needed
beyond being indexed. `wp2next seo aeo` checks readiness and labels each suggestion with how strong
the evidence for it is. See [guides/seo.md](guides/seo.md#ai-search-aeo).

Related: [SEO](#seo), [Structured data](#structured-data)
Aliases: answer engine optimization, AI search

## Agent

An AI coding tool that reads files, runs commands and edits code for you, such as the Claude desktop app, Claude Code, Codex or Cursor. wp2next runs inside one.

You talk to the agent in plain words or with commands like `wp2next migrate`. It follows the
wp2next skill's instructions and stops to ask before anything that costs money or that other
people can see. Most site owners use the Claude desktop app. Which one to pick:
[guides/ai-environments.md](guides/ai-environments.md).

Related: [Claude desktop app](#claude-desktop-app), [Skill](#skill), [Terminal](#terminal), [Plugin (agent)](#plugin-agent)
Aliases: coding agent, AI agent

## AI tool

The app you chat with that does the rebuild: it reads your old site, builds the new one and asks before anything costs money. Usually the Claude desktop app.

You type in plain words, or a command such as `wp2next migrate`, and it follows wp2next's
instructions. Others work too: Claude Code in a terminal, Codex or Cursor. Plans and prices: see
[step 1](start/1-pick-your-ai-tool.md). The technical name is an agent.

Related: [Agent](#agent), [Claude desktop app](#claude-desktop-app), [Skill](#skill)
Aliases: AI coding tool, AI assistant, AI coding assistant

## Apex domain

The domain on its own, without `www` or any other prefix, such as `example.com`. Also called the root domain.

The apex gets an A record; `www` gets a CNAME. One of the two redirects to the other: keep whichever
the WordPress site used. See [guides/dns-cutover.md](guides/dns-cutover.md#apex-and-www).

Related: [A record](#a-record), [CNAME record](#cname-record), [Domain name](#domain-name)
Aliases: apex, root domain, naked domain

## App execution alias

A Windows shortcut name, such as `python3`, that starts an app from a terminal. Windows ships a `python3` one that may only open the Microsoft Store.

Turn the Store's Python ones off in **Settings → Apps → Advanced app settings → App execution
aliases**. The Python install manager also installs working `python.exe`/`py.exe` aliases, so
wp2next tests a Python command by running it rather than by where it lives. See
[guides/windows.md](guides/windows.md#6-python-3) and
[start/2-install-wp2next.md](start/2-install-wp2next.md).

Related: [Python](#python), [PATH](#path), [winget](#winget)
Aliases: App execution aliases, execution alias

## ARM64

The processor type in some Windows laptops (for example Snapdragon ones). Most PCs are x64 instead. Some programs ship a separate installer for each.

To see which one you have on Windows: **Settings → System → About** says "ARM-based processor" or
"x64-based processor". The Claude desktop app has a Windows on ARM installer; whether Local runs on
ARM is not confirmed (UNVERIFIED). See
[start/1-pick-your-ai-tool.md](start/1-pick-your-ai-tool.md).

Related: [Local](#local), [Claude desktop app](#claude-desktop-app)
Aliases: Windows on ARM, x64, ARM
Case: exact

## Bing Webmaster Tools

Microsoft's free dashboard showing how Bing sees your site: indexing, search traffic and problems. It can import your Search Console setup.

wp2next recommends turning on both Search Console and Bing Webmaster Tools: they are free and show
indexing problems after the move. See [guides/tracking-and-search.md](guides/tracking-and-search.md).

Related: [Search Console](#search-console), [Sitemap](#sitemap)
Aliases: Bing

## Brand guide

A private page at `/brand/` on the new site that shows your logo, colors and fonts, with files to download. It's off on the live site by default.

See [start/optional/brand-guide.md](start/optional/brand-guide.md).

Related: [Component library](#component-library)
Aliases: brand guide page, /brand/

## CAA record

A DNS record that lists which companies may issue security certificates for a domain. Most domains have none, which is fine.

If the domain has CAA records, one must allow Let's Encrypt (`0 issue "letsencrypt.org"`), or Vercel
can't issue the certificate (checked 2026-12, [Vercel](https://vercel.com/docs/domains/working-with-ssl)).

Related: [HTTPS](#https), [DNS record](#dns-record)
Aliases: CAA, CAA records

## Canonical URL

The one address a page tells search engines to treat as the "real" version when the same content is reachable at several addresses.

`wp2next seo parity` checks that each new page declares the same canonical address as the old
WordPress page.

Related: [SEO](#seo), [Redirect](#redirect)
Aliases: canonical, canonical address, rel=canonical

## Checkpoint

The check at the end of each migration phase. The agent doesn't start the next phase until it passes, and often asks for your approval.

At a checkpoint you review what was built (for example the parity report) and can ask for changes.
Progress is saved in `wp2next.json`, so you can stop at a checkpoint and continue later.

Related: [Phase](#phase), [wp2next.json](#wp2nextjson)
Aliases: checkpoints

## Claude Code

Anthropic's AI coding agent. It runs inside the Claude desktop app's Code tab or in a terminal; wp2next was built and tested with it.

Both need a paid Claude plan (Pro or above; checked 2026-12). The desktop app and the terminal
version read the same settings, skills and plugins on one computer. See
[guides/ai-environments.md](guides/ai-environments.md).

Related: [Claude desktop app](#claude-desktop-app), [Agent](#agent), [Plugin (agent)](#plugin-agent)
Aliases: Claude Code (terminal), Claude Code CLI
Kind: product

## Claude desktop app

Anthropic's Claude app for Mac and Windows. Its Code tab runs Claude Code without a terminal window; most site owners run wp2next there.

Click **Code** in the sidebar, choose **Local** and **Open folder…** to pick the project folder.
It shows wp2next's questions as clickable choices and every change as a before-and-after view. It
needs a paid Claude plan (Pro or above; checked 2026-12,
[quickstart](https://code.claude.com/docs/en/desktop-quickstart)). See
[guides/ai-environments.md](guides/ai-environments.md#claude-desktop-app).

Related: [Claude Code](#claude-code), [Agent](#agent), [Permission mode](#permission-mode), [Terminal](#terminal)
Aliases: Claude desktop, Claude app, Code tab
Kind: product

## CLAUDE.md

A notes file in your project that records the site's decisions, approved changes and known issues, so the AI tool can pick up where it left off.

wp2next fills it in during `migrate` and finishes it in phase 12. Other AI tools read it too.

Related: [wp2next.json](#wp2nextjson), [Phase](#phase)

## CLI

Command-line interface: a program you control by typing commands in a terminal, such as `gh` (GitHub), `vercel` or `sanity`.

wp2next uses the GitHub, Vercel and Sanity CLIs to create and check things in your accounts, after
you log in to each one. See [guides/mcp-and-cli.md](guides/mcp-and-cli.md).

Related: [Terminal](#terminal), [MCP server](#mcp-server)
Aliases: command-line tool, command line, CLIs

## CNAME record

A DNS record that points one name to another name instead of to an address. At cutover, `www` usually gets a CNAME pointing at Vercel.

Vercel gives each project its own CNAME value; copy it exactly from **Project → Settings →
Domains** (checked 2026-12). Some DNS hosts want a dot at the end. See
[guides/dns-cutover.md](guides/dns-cutover.md#5-the-vercel-records).

Related: [A record](#a-record), [DNS record](#dns-record), [Apex domain](#apex-domain)
Aliases: CNAME, CNAME records

## Code storage

A safe online home for your website's code and every change ever made to it, so nothing is lost and any change can be undone. Here that's GitHub.

The code lives in a repository in a GitHub account or organization that the business owns. A free
account is enough. See [guides/accounts-and-plans.md](guides/accounts-and-plans.md#github).

Related: [GitHub](#github), [Repository](#repository), [Commit](#commit)
Aliases: code hosting

## Commit

A saved snapshot of changes to the code, with a short note about what changed. A repository's history is a list of commits.

Related: [Repository](#repository), [Pull request](#pull-request)
Aliases: commits, git commit

## Companion skill

An optional add-on skill, made by Sanity, Vercel, the Next.js team and others, that gives your agent extra know-how for part of the job.

None is required. `wp2next init` offers them and installs only the ones you pick; wp2next decides
when to use each one, and its own rules win when advice disagrees. Before parity sign-off only a
few are allowed to change code. See [guides/companion-skills.md](guides/companion-skills.md).

Related: [Skill](#skill), [Impeccable](#impeccable), [Parity](#parity)
Aliases: companion skills, companions

## Compliance scan

`wp2next compliance`: a read-only check for privacy, consent, accessibility and form-consent gaps. It writes a report. It is not legal advice.

It runs against the WordPress site (as a baseline) and the new site (as a launch gate). Findings
that depend on business facts, such as revenue or regions, are marked for a human to decide. See
[guides/compliance.md](guides/compliance.md).

Related: [Accessibility](#accessibility), [Consent banner](#consent-banner), [GPC](#gpc)
Aliases: compliance, compliance check

## Component library

A private page at `/components/` on the new site that shows every building block (buttons, cards, headers) in one place, for you and the AI tool to check.

Like the brand guide, it's never linked, not shown to search engines, and off on the live site.

Related: [Brand guide](#brand-guide)
Aliases: /components/, components page

## Consent banner

The pop-up that asks visitors whether they accept cookies and tracking. The service behind it is a CMP (consent management platform).

Whether you need one depends on where your visitors are and which tags the site uses. Sites with
Google tags or ad pixels and visitors from the EU, UK or Switzerland usually do. wp2next asks during
`migrate`. See
[guides/tracking-and-search.md](guides/tracking-and-search.md#consent-banners-cmps).

Related: [Consent Mode](#consent-mode), [GPC](#gpc), [Tracking tag](#tracking-tag)
Aliases: CMP, consent management platform, cookie banner, cookie consent

## Consent Mode

Google's way for its tags to respect a visitor's cookie choice. Version 2 is needed for EU, UK and Swiss visitors when you use Google Ads or Analytics.

The consent banner passes the visitor's choice to Google's tags, which then adjust what they store
and send. Version 2 has four settings: `ad_storage`, `analytics_storage`, `ad_user_data` and
`ad_personalization`. Background: [guides/tracking-and-search.md](guides/tracking-and-search.md#consent);
setting it up in Tag Manager with a banner template:
[guides/google-tracking-setup.md](guides/google-tracking-setup.md#6-consent-mode-with-a-consent-banner-template).

Related: [Consent banner](#consent-banner), [Google Tag Manager](#google-tag-manager), [Tag Assistant](#tag-assistant)
Aliases: Google Consent Mode, Consent Mode v2, Google Consent Mode v2

## Container (GTM)

A Tag Manager box that holds one website's tags, triggers and settings. Its ID starts with `GTM-`.

`wp2next tracking` writes a container file (`docs/analytics/gtm-container.json`) that you import into
the business's own container. See
[guides/google-tracking-setup.md](guides/google-tracking-setup.md#5-import-the-wp2next-container).

Related: [Google Tag Manager](#google-tag-manager), [Tag Assistant](#tag-assistant)
Aliases: GTM container, Tag Manager container, container ID

## Content management system

The place where you edit your website's words and pictures without touching code. WordPress is one; here that's Sanity, which replaces the WordPress admin.

You log in to Sanity Studio, change a page and publish; the website shows the change within
seconds. You never need the AI tool for everyday edits.

Related: [Sanity](#sanity), [Studio](#studio), [WordPress](#wordpress)
Aliases: CMS, content editing

## Core Web Vitals

Google's measures of how a page feels to real visitors: how fast the main content appears, how quickly it responds, and whether it jumps around.

They come from real visitors' browsers, so they show up some time after launch. wp2next checks
them about 48 hours after launch, alongside Lighthouse's lab measurements.

Related: [Lighthouse](#lighthouse)
Aliases: CWV, field data

## CRM

Customer relationship management: software that keeps track of leads and customers. wp2next can copy form submissions into HubSpot or monday CRM.

Email through Resend stays the safety net: if the CRM copy fails, the lead still arrives by email.
See [guides/forms-and-crm.md](guides/forms-and-crm.md).

Related: [HubSpot](#hubspot), [monday CRM](#monday-crm), [Resend](#resend)
Aliases: customer relationship management

## Cutover

The moment the domain is switched from the WordPress site to the new site, with the checks done just before and after.

Until cutover the live WordPress site keeps serving visitors and the new site is hidden from search
engines. Usually only two DNS records change; email records stay as they are. Site owners:
[start/7-go-live.md](start/7-go-live.md). The full runbook: [guides/dns-cutover.md](guides/dns-cutover.md).

Related: [DNS](#dns), [Domain name](#domain-name), [TTL](#ttl), [noindex](#noindex)
Aliases: go-live, DNS cutover

## Data stream

The source of data inside a GA4 property: for a website, one web stream for the site's domain. It holds the Measurement ID.

Find it under Admin → **Data streams** (checked 2026-12). See
[guides/google-tracking-setup.md](guides/google-tracking-setup.md#1-create-the-ga4-account-and-property).

Related: [GA4 property](#ga4-property), [Measurement ID](#measurement-id)
Aliases: data streams, web stream

## Dataset

A separate store of content inside a Sanity project, for example `production`. Sanity's free plan allows two public datasets.

"Public" is normal for a website: the content is public anyway. A private dataset needs the paid
Growth plan (checked 2026-12, [sanity.io/pricing](https://www.sanity.io/pricing)).

Related: [Sanity](#sanity), [Schema (Sanity)](#schema-sanity)
Aliases: datasets

## DebugView

A GA4 report that shows, live, the events sent from a browser in debug mode, such as a Tag Assistant preview.

It's under Admin → Data display → **DebugView** (checked 2026-12,
[Google](https://support.google.com/analytics/answer/7201382)).

Related: [Tag Assistant](#tag-assistant), [GA4 property](#ga4-property), [Key event](#key-event)
Case: exact

## Departure

A difference from the old WordPress site that you approved on purpose, such as a fixed typo or a changed URL. It is written down so checks don't flag it again.

Approved departures are recorded in the project's `CLAUDE.md` and in `wp2next.json` (`departures`).

Related: [Parity](#parity), [wp2next.json](#wp2nextjson)
Aliases: approved departure, departures

## Deployment

One published version of the website on Vercel. Each time new code is pushed to GitHub, Vercel builds and deploys it.

Related: [Preview deployment](#preview-deployment), [Vercel](#vercel), [Next.js build](#nextjs-build)
Aliases: deployments

## DKIM

An email signature check: the sending service signs each message, and a DNS record publishes the key that proves the signature is real.

DKIM records sit at names like `selector._domainkey`. Never change them during a web cutover. Resend
adds its own (`resend._domainkey`) for the site's form email. See
[guides/dns-cutover.md](guides/dns-cutover.md#spf-dkim-and-dmarc).

Related: [SPF](#spf), [DMARC](#dmarc), [DNS record](#dns-record)
Aliases: DKIM record, DKIM key
Case: exact

## DMARC

A DNS record that tells mail servers what to do with email that fails the SPF and DKIM checks, and where to send reports.

It's a TXT record at `_dmarc`. Never change it during a web cutover. See
[guides/dns-cutover.md](guides/dns-cutover.md#spf-dkim-and-dmarc).

Related: [SPF](#spf), [DKIM](#dkim), [TXT record](#txt-record)
Aliases: DMARC record
Case: exact

## DNS

The internet's address book: it tells browsers which server answers for your domain, and tells mail servers where your email goes.

At cutover, the domain's web records are pointed at Vercel. Email records (MX, SPF, DKIM, DMARC)
stay as they are; if the nameservers move, they must be copied first or email stops working. See
[guides/dns-cutover.md](guides/dns-cutover.md).

Related: [DNS record](#dns-record), [DNS host](#dns-host), [Nameserver](#nameserver), [Cutover](#cutover)
Aliases: Domain Name System

## DNS host

The service whose nameservers answer for a domain. Often the registrar, but it can be Cloudflare, the old web host, or Vercel.

DNS records are edited at the DNS host, not necessarily where the domain was bought. To find it,
look up the domain's nameservers. See [guides/dns-cutover.md](guides/dns-cutover.md#1-find-who-hosts-dns).

Related: [Nameserver](#nameserver), [Registrar](#registrar), [DNS record](#dns-record)
Aliases: DNS provider, DNS hosting

## DNS record

One line in a domain's DNS settings, such as "send `www` to Vercel" or "send email for this domain to Google". Each has a name, type, value and TTL.

Common types: A, AAAA, CNAME, MX, TXT and CAA. Before changing anything, save a copy of every
record. See [guides/dns-cutover.md](guides/dns-cutover.md#2-copy-every-record).

Related: [DNS](#dns), [Zone file](#zone-file), [TTL](#ttl)
Aliases: DNS entry, DNS settings

## DNSSEC

A security setting that signs a domain's DNS records. If it's on, turn it off at the registrar before changing nameservers, or the domain can stop working.

Changing only records (the recommended way) doesn't need this. See
[guides/dns-cutover.md](guides/dns-cutover.md#1-find-who-hosts-dns).

Related: [Nameserver](#nameserver), [Registrar](#registrar)
Case: exact

## Domain name

Your website's address, such as `example.com`. You rent it from a registrar, usually yearly. It should belong to the business, and the move doesn't change it.

You keep paying your registrar as today. At go-live only its DNS records
change, so the address points at the new site. See [step 7](start/7-go-live.md).

Related: [Registrar](#registrar), [DNS](#dns), [Nameserver](#nameserver)
Aliases: domain

## Domain property

A Search Console property that covers a whole domain: with and without `www`, `http` and `https`. It's verified with a DNS TXT record.

wp2next recommends it because it survives the move: HTML-file and meta-tag verification break when
WordPress is replaced. Never delete the verification TXT record. See
[guides/google-tracking-setup.md](guides/google-tracking-setup.md#8-verify-the-domain-in-search-console).

Related: [Search Console](#search-console), [TXT record](#txt-record)
Aliases: Search Console Domain property, domain-level property

## .env file

A plain text file holding environment variables for a project, often including secrets. It must never be committed to the repository.

wp2next supports `.env` files as one secret store, but recommends a password manager. The agent
never prints the contents of a `.env` file. See [guides/secrets.md](guides/secrets.md).

Related: [Environment variable](#environment-variable), [Secret](#secret), [Secret store](#secret-store)
Aliases: .env, .env.local, env file

## Environment variable

A named setting given to a program from outside its code, such as `RESEND_API_KEY`. Some hold secrets; others just switch features on or off.

On the live site they are set in Vercel. Names that start with `NEXT_PUBLIC_` are visible to
visitors' browsers, so they never hold secrets.

Related: [Secret](#secret), [.env file](#env-file), [Vercel](#vercel)
Aliases: env var, env vars, environment variables

## Execution policy

A PowerShell setting that decides which scripts may run. Set it once to RemoteSigned for your user, so tools like npm and pnpm can start.

The command is `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`. See
[guides/windows.md](guides/windows.md#2-allow-powershell-scripts-execution-policy).

Related: [PowerShell](#powershell), [Windows Terminal](#windows-terminal)
Aliases: PowerShell execution policy, Set-ExecutionPolicy

## Export (WordPress)

Copying content out of WordPress into files, for example a database export, or wp2next's snapshot of every page's content and finished HTML.

wp2next only reads WordPress; exporting never changes the WordPress site. See
[guides/wordpress-into-local.md](guides/wordpress-into-local.md).

Related: [WordPress](#wordpress), [Local](#local)
Aliases: WordPress export, database export

## Facelift mode

The migration mode that keeps your content, pages and URLs but gives the site a new visual design.

It takes longer than pixel or faithful mode, because it needs design decisions and the client's
approval before the build. It uses the Impeccable design skill. See
[guides/facelift.md](guides/facelift.md).

Related: [Faithful mode](#faithful-mode), [Parity](#parity), [Impeccable](#impeccable)
Aliases: facelift

## Faithful mode

The migration mode that keeps the same content, structure and look, with small cleanups allowed and no pixel-by-pixel checks.

Pick it when the look is fine but the old theme has quirks not worth copying.

Related: [Facelift mode](#facelift-mode), [Parity](#parity)
Aliases: faithful

## fnm

A small, free tool that installs Node.js and switches to the right version for each project automatically.

wp2next's Mac setup uses it to install Node.js 24. On Windows, the setup installs Node.js 24 with
winget instead, and fnm is optional. Use one way of installing Node.js, not two. See
[start/2-install-wp2next.md](start/2-install-wp2next.md) and [guides/windows.md](guides/windows.md#4-nodejs-24).

Related: [Node.js](#nodejs), [Homebrew](#homebrew), [winget](#winget)
Case: exact

## Form emails

The emails your website sends when a visitor fills in a form, so their message reaches your inbox. Here a service called Resend sends them.

Resend's free plan is plenty for a contact form. If your forms already send to another service,
such as a CRM, you may not need it. See [guides/forms-and-crm.md](guides/forms-and-crm.md).

Related: [Resend](#resend), [Sending domain](#sending-domain), [CRM](#crm)
Aliases: form email, form notifications

## GA4 property

The place in Google Analytics that holds one website's data. Use one property per site, in an account the business owns.

A property has one or more data streams; the website's stream gives the Measurement ID. See
[guides/google-tracking-setup.md](guides/google-tracking-setup.md#one-property-per-site-in-the-right-account).

Related: [Google Analytics](#google-analytics), [Data stream](#data-stream), [Measurement ID](#measurement-id)
Aliases: GA4 properties, Analytics property, Google Analytics property

## Git

The free tool that records every change to a project's code, so you can see what changed and go back. GitHub stores Git projects online.

Related: [GitHub](#github), [Commit](#commit), [Repository](#repository)
Kind: product

## Git Bash

A small Linux-style command window that comes with Git for Windows. On Windows, Claude Code runs its commands in it when it's installed.

Without Git for Windows, Claude Code uses PowerShell instead (checked 2026-12,
[setup](https://code.claude.com/docs/en/setup)). wp2next recommends installing it. See
[guides/windows.md](guides/windows.md#3-git-for-windows-and-the-github-cli).

Related: [Git](#git), [PowerShell](#powershell), [Shell](#shell)
Aliases: Git for Windows

## GitHub

The service that stores the site's code and its history. It's free for what wp2next needs.

The repository should live in an account or organization the business owns. See
[guides/accounts-and-plans.md](guides/accounts-and-plans.md#github).

Related: [Repository](#repository), [Commit](#commit), [Pull request](#pull-request)
Aliases: GitHub organization, GitHub org
Kind: product

## GitHub issue

A public note on a GitHub project reporting a bug or asking a question. `wp2next feedback bug` drafts one for you and posts it only if you say yes.

Never put passwords, keys or private details in an issue.

Related: [GitHub](#github)
Aliases: GitHub issues

## Google Analytics

Google's free tool that counts visits and actions on a site. The current version is GA4.

It's part of the Google stack wp2next proposes by default (with Tag Manager and Search Console);
you can pick another analytics tool instead. See
[guides/tracking-and-search.md](guides/tracking-and-search.md).

Related: [Google Tag Manager](#google-tag-manager), [Search Console](#search-console), [Consent Mode](#consent-mode)
Aliases: GA4, GA, Google Analytics 4

## Google Tag Manager

Google's free tool for adding and managing tracking tags in one place instead of in the site's code.

wp2next can generate a Tag Manager import file for the new site (`wp2next tracking`). See
[guides/tracking-and-search.md](guides/tracking-and-search.md#tag-manager-or-direct) and, step by
step, [guides/google-tracking-setup.md](guides/google-tracking-setup.md).

Related: [Container (GTM)](#container-gtm), [Tracking tag](#tracking-tag), [Google Analytics](#google-analytics)
Aliases: GTM, Tag Manager

## GPC

Global Privacy Control: a signal a visitor's browser can send meaning "don't sell or share my data". Some US state laws require sites to honor it.

The compliance scan reloads pages with the signal on and checks that ad pixels stop.

Related: [Consent banner](#consent-banner), [Compliance scan](#compliance-scan)
Aliases: Global Privacy Control

## Gutenberg

WordPress's built-in block editor, where pages are made of blocks (paragraph, image, columns). wp2next has a playbook for it.

Related: [Page builder](#page-builder), [Playbook](#playbook), [Theme](#theme)
Aliases: block editor, WordPress blocks

## Handoff

Passing the finished site, its accounts and its keys to the business that owns it, in a safe order. `wp2next handoff` walks through it.

It ends with `HANDOFF.md`, the client's own guide to the site, and removing the builder's access
after the agreed support period. See [guides/handoff.md](guides/handoff.md).

Related: [Secret](#secret), [Domain name](#domain-name)
Aliases: handover, hand-off

## Hidden prompt

A Terminal prompt that doesn't show what you type or paste, used to enter a private key safely. Nothing appearing while you paste is normal.

wp2next's `secrets.py put` command shows it as `Value for … (hidden)`. See
[start/6-run-migrate.md](start/6-run-migrate.md#entering-a-private-key).

Related: [Secret](#secret), [Secret store](#secret-store), [Terminal](#terminal)
Aliases: hidden prompts

## Homebrew

The usual free installer for command-line tools on a Mac. You type `brew install` and a tool's name.

Source: [brew.sh](https://brew.sh).

Related: [Terminal](#terminal), [PATH](#path)
Aliases: brew

## Honeypot

A hidden form field that people never see but spam bots fill in. Messages with it filled in are dropped, so you get less spam without a puzzle.

Related: [Webhook](#webhook)
Aliases: honeypot field

## Hosting

The company whose computers keep your website online, so visitors can reach it at any hour. Today that's your WordPress host; here that's Vercel.

Keep the old WordPress hosting until the new site has been live and checked for a few weeks. See
[guides/dns-cutover.md](guides/dns-cutover.md#14-when-to-cancel-the-old-hosting).

Related: [Vercel](#vercel), [DNS host](#dns-host), [Registrar](#registrar)
Aliases: host, web host, web hosting, WordPress host, WordPress hosting
Kind: owner

## Hosts file

A small system file on your computer that points names such as `mysite.local` at your own machine. Local adds its sites' names there.

On Windows it is `C:\Windows\System32\drivers\etc\hosts`; on a Mac and in Linux, `/etc/hosts`. See
[guides/windows.md](guides/windows.md).

Related: [Local](#local), [Hosting](#hosting)
Aliases: Windows hosts file, hosts entries, hosts entry

## HTTPS

The secure version of a web address, shown by a padlock in the browser. It needs an SSL certificate, which Vercel provides for your domain.

Related: [Domain name](#domain-name), [DNS](#dns)
Aliases: SSL, SSL certificate, TLS, padlock

## HubSpot

A CRM that wp2next can copy form submissions into, alongside the email that Resend sends.

See [guides/forms-and-crm.md](guides/forms-and-crm.md#hubspot).

Related: [CRM](#crm), [Resend](#resend)
Aliases: HubSpot CRM

## Impeccable

A free, open-source design skill for AI tools, made by Paul Bakaus. wp2next uses it for design reviews, audits, polish and facelifts.

Creator: [Paul Bakaus](https://www.paulbakaus.com). Source:
[github.com/pbakaus/impeccable](https://github.com/pbakaus/impeccable); docs:
[impeccable.style/docs](https://impeccable.style/docs/). It's licensed under Apache-2.0 and started
from Anthropic's
[frontend-design skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design). It's
an independent project, not made by or affiliated with MTRC or wp2next; wp2next uses it as a
companion skill (checked 2026-12).

Where wp2next uses it:

- `wp2next critique` and `wp2next audit` run its critique and audit as side processes and write a
  report; `audit` also runs its automatic detector first. Neither changes code.
- `wp2next polish` runs its polish pass on a separate branch and gives you a diff to review.
- `wp2next facelift` is built on it from start to finish: `PRODUCT.md`, `apps/web/DESIGN.md`, the
  baseline reviews, the new direction, and the finishing passes.
- `wp2next migrate` runs its critique and audit in phase 10.
- `wp2next doctor` checks that it's installed and up to date, and the `init` interview asks whether
  to use it (`quality.useImpeccable`).

It's optional: each of these has a built-in checklist when Impeccable is missing or switched off,
and wp2next's own build rules win over its suggestions. Install and privacy notes:
[Impeccable in the companion skills guide](guides/companion-skills.md#impeccable-design-reviews-and-redesigns).

Related: [Companion skill](#companion-skill), [Facelift mode](#facelift-mode)
Case: exact

## Key event

An action in GA4 that counts as a result for the business, such as a form sent. You mark which events are key events.

wp2next's lead event is `generate_lead`. Marking a new event needs the Marketer role or above;
marking an existing one needs Editor (checked 2026-12,
[Google](https://support.google.com/analytics/answer/13128484)). See
[guides/google-tracking-setup.md](guides/google-tracking-setup.md#key-events-mark-what-counts-as-a-lead).

Related: [GA4 property](#ga4-property), [Google Analytics](#google-analytics)
Aliases: key events

## Lighthouse

A free tool from Google, built into Chrome, that scores a page for speed, accessibility, best practices and SEO.

wp2next measures the WordPress site early and the new site before launch. The launch gate: no
page's Accessibility or SEO score is lower than WordPress's, unless you accept the difference in
writing.

Related: [Core Web Vitals](#core-web-vitals), [Accessibility](#accessibility)
Aliases: Lighthouse score

## Line endings

The invisible characters at the end of each line of text. Windows and Macs write them differently, which can make files look changed when they aren't.

Every wp2next project includes a `.gitattributes` file that keeps them the same (LF) on every
computer.

Related: [Git](#git), [Repository](#repository)
Aliases: .gitattributes, CRLF

## Local

A free app that runs a copy of a WordPress site on your own computer. wp2next reads the site from that copy, never from the live site.

Source: [localwp.com](https://localwp.com/). If you can't get a copy, wp2next can read a simple
public site through WordPress's REST API instead, with some limits. See
[guides/wordpress-into-local.md](guides/wordpress-into-local.md).

Related: [WordPress](#wordpress), [Export (WordPress)](#export-wordpress)
Aliases: Local by Flywheel, LocalWP, Local site
Case: exact

## MCP server

A connector that lets your agent talk to a service (Vercel, Sanity, GitHub) directly. MCP stands for Model Context Protocol.

They are optional: the command-line tools do the same jobs. See
[guides/mcp-and-cli.md](guides/mcp-and-cli.md).

Related: [CLI](#cli), [Agent](#agent)
Aliases: MCP, MCP servers, Model Context Protocol

## Measurement ID

The ID of a GA4 web data stream, starting with `G-`. wp2next asks for it when it sets up tracking.

Find it under Admin → **Data streams** → the stream → **Stream details** (checked 2026-12).

Related: [Data stream](#data-stream), [GA4 property](#ga4-property)
Aliases: GA4 Measurement ID, G- ID

## MIT license

A short open-source license: anyone may use, change and share the software for free, including for business, with no warranty.

wp2next is released under it.

Aliases: MIT license, MIT

## monday CRM

monday.com's CRM. wp2next can add form submissions to a monday board, alongside the email that Resend sends.

See [guides/forms-and-crm.md](guides/forms-and-crm.md#mondaycom).

Related: [CRM](#crm), [Resend](#resend)
Aliases: monday.com

## MX record

A DNS record that says which servers receive email for a domain. Changing or losing it stops email arriving.

A web cutover never needs to change it. Google Workspace uses `smtp.google.com` (or the older
`aspmx` set); Microsoft 365 gives each business its own value (checked 2026-12). See
[guides/dns-cutover.md](guides/dns-cutover.md#3-protect-email).

Related: [DNS record](#dns-record), [SPF](#spf), [DKIM](#dkim), [DMARC](#dmarc)
Aliases: MX, MX records, mail record
Case: exact

## Nameserver

The servers that hold a domain's DNS records. Switching nameservers moves all DNS to a new provider, so every record must be copied first.

Vercel's nameservers are `ns1.vercel-dns.com` and `ns2.vercel-dns.com`. wp2next recommends keeping
the current nameservers and changing only two records; a nameserver change can take 24–48 hours to
reach everyone (checked 2026-12, [Vercel](https://vercel.com/docs/domains/troubleshooting)). See
[guides/dns-cutover.md](guides/dns-cutover.md#4-choose-how-to-switch).

Related: [DNS](#dns), [DNS host](#dns-host), [Domain name](#domain-name), [Propagation](#propagation)
Aliases: nameservers, name server, name servers

## Next.js

The framework the new website is built with. It's based on React; wp2next uses Next.js 16.

Related: [React](#react), [Next.js build](#nextjs-build), [Vercel](#vercel)
Aliases: Next 16, Next.js 16
Kind: product

## Next.js build

Turning the site's code into the optimized version that runs in production. wp2next compares pages against this build, not the development preview.

The command is `next build` (then `next start` to serve it). Vercel runs the same build on every
deployment.

Related: [Next.js](#nextjs), [Deployment](#deployment), [Parity](#parity)
Aliases: production build, next build

## Node.js

The program that runs JavaScript tools on your computer. wp2next projects use Node.js 24; install 24 by number, not "the latest LTS".

Node.js 26 became the active long-term support version on 2026-10-28, so an installer's "LTS"
choice now gives 26 (checked 2026-12, [nodejs.org](https://nodejs.org/en/about/previous-releases)).
Install 24 with fnm or nvm on a Mac, or `winget install --id OpenJS.NodeJS.24 -e` on Windows. See
[start/2-install-wp2next.md](start/2-install-wp2next.md) and
[guides/quick-start.md](guides/quick-start.md).

Related: [pnpm](#pnpm), [fnm](#fnm)
Aliases: Node, Node 24, Node.js 24
Kind: product

## noindex

An instruction telling search engines not to list a page. The new site is noindex until launch, so it can't compete with the live site.

The private `/brand/` and `/components/` pages stay noindex for good.

Related: [robots.txt](#robotstxt), [Cutover](#cutover), [SEO](#seo)
Aliases: no-index, X-Robots-Tag

## Page builder

A WordPress plugin or theme for designing pages visually, such as Elementor, Divi or WPBakery. Each stores content its own way.

wp2next's support differs by builder: some have tested or draft playbooks, others only starter
notes. See [faq.md](faq.md#what-isnt-supported).

Related: [Playbook](#playbook), [Gutenberg](#gutenberg), [Theme](#theme)
Aliases: page builders, WordPress builder

## Parity

How closely the new site matches the old one, measured page by page. In pixel mode, desktop pages must match the old site to the pixel.

Parity is checked on the production build at several screen widths. When it matches, you sign it
off; until then nothing that changes the look is allowed. In facelift mode parity means the same
content, not the same look.

Related: [Facelift mode](#facelift-mode), [Faithful mode](#faithful-mode), [Departure](#departure), [Checkpoint](#checkpoint)
Aliases: pixel parity, pixel mode, parity sign-off, content parity, parity gate

## PATH

The list of folders your terminal searches when you type a command. "Command not found" often means a tool's folder isn't on it.

Related: [Shell](#shell), [Homebrew](#homebrew)
Case: exact

## Permalink

The permanent web address of a WordPress page or post, set in WordPress under Settings > Permalinks. wp2next keeps the same addresses.

Related: [Redirect](#redirect), [WordPress](#wordpress)
Aliases: permalinks

## Permission mode

How much the Claude app asks before it acts: Manual asks before each edit and command; Accept edits and Auto ask less.

Pick it in the row under the message box. Start in **Manual**; never use **Bypass permissions** for
wp2next (checked 2026-12, [desktop reference](https://code.claude.com/docs/en/desktop)). See
[guides/ai-environments.md](guides/ai-environments.md#permissions).

Related: [Claude desktop app](#claude-desktop-app), [Agent](#agent)
Aliases: permission modes, Accept edits, Bypass permissions

## Phase

One of the 12 stages of `wp2next migrate`, from reading the old site to handover. Each ends with a checkpoint.

The phases are tracked in `wp2next.json`; `wp2next status` shows where you are.

Related: [Checkpoint](#checkpoint), [wp2next.json](#wp2nextjson)
Aliases: phases

## phpMyAdmin

A web tool many hosts offer for looking at and exporting a WordPress site's database.

Related: [SFTP](#sftp), [Export (WordPress)](#export-wordpress)

## Playbook

Notes on migrating one kind of WordPress site (a builder or theme type): how to recognize it, where its content lives, and its traps.

Status: tested (two or more migrations), draft (one), or stub (detection signals only, needs
contributions). `wp2next contribute` turns your notes into a new playbook. See
[skills/wp2next/references/playbooks/index.md](../skills/wp2next/references/playbooks/index.md).

Related: [Page builder](#page-builder), [Gutenberg](#gutenberg)
Aliases: playbooks

## Plugin (agent)

A package that adds commands and skills to an agent. In the Claude desktop app and Claude Code, the wp2next plugin makes commands like `/wp2next:init` appear.

In the Claude app you add plugins under **Customize → Plugins** or with **+ → Add plugins** in the
Code tab. See [guides/ai-environments.md](guides/ai-environments.md#install-wp2next).

Related: [Skill](#skill), [Agent](#agent), [Claude desktop app](#claude-desktop-app)
Aliases: Claude Code plugin, Claude plugin

## Plugin (WordPress)

An add-on installed in WordPress that adds features: forms, SEO, cookie banners, page builders and more.

wp2next looks at your active plugins in its first phase to decide what the new site needs.

Related: [WordPress](#wordpress), [Page builder](#page-builder)
Aliases: WordPress plugin, WordPress plugins

## Plugin marketplace

A list of plugins, usually a GitHub repository, that you add to Claude once so you can install the plugins it holds. wp2next's is `MTRCio/wp2next`.

In the Claude app you add one under **Customize → Plugins → Add → Add marketplace**; in Claude Code
in a terminal, with `/plugin marketplace add`. See
[start/2-install-wp2next.md](start/2-install-wp2next.md) and
[guides/ai-environments.md](guides/ai-environments.md#install-wp2next).

Related: [Plugin (agent)](#plugin-agent), [Claude desktop app](#claude-desktop-app)
Aliases: Add marketplace, plugin marketplaces

## pnpm

The tool that installs a JavaScript project's building blocks (packages). wp2next projects pin pnpm 11.10.0.

Install it with `npm install -g pnpm@11.10.0` after Node 24.

Related: [Node.js](#nodejs)
Aliases: pnpm 11

## Portable Text

Sanity's format for rich text (headings, paragraphs, links, lists) stored as structured data rather than HTML.

wp2next converts WordPress page and post content into it.

Related: [Sanity](#sanity), [Schema (Sanity)](#schema-sanity)
Aliases: rich text

## PowerShell

The command window language on Windows. wp2next's Windows commands are for PowerShell 7, run inside Windows Terminal.

Windows also includes the older Windows PowerShell 5.1, which can't run commands joined with `&&`.
Install PowerShell 7 with `winget install --id Microsoft.PowerShell --source winget`. See
[guides/windows.md](guides/windows.md#1-windows-terminal-and-powershell-7).

Related: [Windows Terminal](#windows-terminal), [Execution policy](#execution-policy), [Shell](#shell)
Aliases: PowerShell 7, pwsh, Windows PowerShell

## Preview deployment

A private, temporary version of the site on its own Vercel address, made for each change so you can check it before it goes live.

Related: [Deployment](#deployment), [Vercel](#vercel)
Aliases: preview deployments, preview URL

## Production (Vercel)

The live version of the site on Vercel, the one your domain shows. A redeploy rebuilds it so new settings take effect.

Related: [Deployment](#deployment), [Preview deployment](#preview-deployment), [Vercel](#vercel)
Aliases: Production environment, Vercel Production, redeploy

## Propagation

The time a DNS change takes to reach everyone, while other servers still hold the old answer. It depends on the records' TTL.

A record change usually lands within minutes, up to the old TTL. A nameserver change can take 24–48
hours (checked 2026-12, [Vercel](https://vercel.com/docs/domains/troubleshooting)). Keep the old site
running until it's done. See [guides/dns-cutover.md](guides/dns-cutover.md#9-timeline).

Related: [TTL](#ttl), [DNS](#dns), [Nameserver](#nameserver)
Aliases: DNS propagation

## Pull request

A proposed set of changes to the code that someone reviews before it's merged. wp2next uses one when you contribute a playbook.

Related: [Commit](#commit), [Repository](#repository), [GitHub](#github)
Aliases: PR, pull requests

## Python

A programming language. wp2next's helper scripts are written in it. Macs get Python 3 with Apple's command line tools; Windows needs it installed.

On Windows, install it with the Python install manager from python.org; wp2next then runs it as
`py -3` (the `python3` command there is only a shortcut and may open the Microsoft Store). The agent
uses the first of `python3`, `python` or `py -3` that works. See
[guides/windows.md](guides/windows.md#6-python-3).

Related: [CLI](#cli), [Xcode command line tools](#xcode-command-line-tools)
Aliases: Python 3, Python install manager
Case: exact

## React

The JavaScript library for building user interfaces that Next.js is built on. wp2next projects use React 19.

Related: [Next.js](#nextjs)
Aliases: React 19
Kind: product

## Redirect

A rule that sends visitors and search engines from an old address to a new one. A 301 (permanent) redirect keeps search rankings with the page.

wp2next keeps WordPress's URLs where it can. When an address changes, it needs one permanent
redirect straight to the new page, never to the home page. Next.js answers 308, which Google treats
the same as 301 ([Google](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes),
checked 2026-12).

Related: [SEO](#seo), [Canonical URL](#canonical-url)
Aliases: 301, 301 redirect, 308, permanent redirect, redirects

## Registrar

The company you pay to keep your domain name, usually once a year. You keep the one you have. It's often where your DNS settings are changed too.

Moving the domain to another registrar (a transfer) is a separate job from the cutover; don't do both
at once. A domain can't be transferred again for 60 days after a transfer or new registration
(checked 2026-12, [Vercel](https://vercel.com/docs/domains/troubleshooting)).

Related: [Domain name](#domain-name), [DNS host](#dns-host), [DNSSEC](#dnssec)
Aliases: domain registrar, registrars

## Repository

The folder of code and its full history, stored on GitHub. Each site wp2next builds has its own.

Related: [GitHub](#github), [Commit](#commit)
Aliases: repo, repos, git repository

## Resend

An email service that sends the website's form submissions to the business. It's wp2next's default form destination.

The free plan allows 100 emails a day and 3,000 a month, plenty for a contact form (checked
2026-12, [resend.com/pricing](https://resend.com/pricing)). See
[guides/forms-and-crm.md](guides/forms-and-crm.md#resend-email).

Related: [CRM](#crm), [Webhook](#webhook)
Aliases: Resend email
Case: exact

## REST API

A way for programs to read a site's public content over the web. WordPress has one built in, which wp2next can use when there's no copy in Local.

Related: [Local](#local), [WordPress](#wordpress)
Case: exact

## robots.txt

A small file at the root of a site telling search engine crawlers which parts they may visit. It can also block specific AI crawlers.

`wp2next seo parity` compares it with WordPress's. Before launch the new site's file blocks all
crawlers on purpose.

Related: [noindex](#noindex), [Sitemap](#sitemap), [SEO](#seo)
Aliases: robots file

## Sanity

The service that stores the new site's content and gives editors a place to change it. It replaces the WordPress admin.

Its free plan fits most small business sites (checked 2026-12,
[sanity.io/pricing](https://www.sanity.io/pricing)). See
[guides/accounts-and-plans.md](guides/accounts-and-plans.md#sanity).

Related: [Studio](#studio), [Dataset](#dataset), [Schema (Sanity)](#schema-sanity), [Content management system](#content-management-system)
Aliases: Sanity project, Sanity org
Kind: product

## Schema (Sanity)

In Sanity, the definition of each type of content (page, post, team member) and its fields. In SEO, "schema" can also mean structured data.

Related: [Sanity](#sanity), [Structured data](#structured-data)
Aliases: content model, Sanity schema

## Search Console

Google's free dashboard showing how Google indexes your site, which searches find it, and any problems. You submit the sitemap there after launch.

Moving to a new domain also uses its Change of Address tool. See
[guides/tracking-and-search.md](guides/tracking-and-search.md#google-search-console).

Related: [Bing Webmaster Tools](#bing-webmaster-tools), [Sitemap](#sitemap)
Aliases: Google Search Console, GSC

## Secret

A private value that unlocks an account or service, such as an API key, token or password. It must never appear in code, chat or logs.

wp2next stores secrets in a secret store you choose and never prints them. If one shows up by
accident, it tells you to replace (rotate) it. See [guides/secrets.md](guides/secrets.md).

Related: [Secret store](#secret-store), [Environment variable](#environment-variable), [.env file](#env-file)
Aliases: secrets, API key, API keys, access key

## Secret store

Where wp2next keeps your secrets: a password manager like 1Password or Bitwarden, a secrets service, the macOS Keychain, Vercel, or a `.env` file.

The safest default is the password manager you already use. See [guides/secrets.md](guides/secrets.md).

Related: [Secret](#secret), [.env file](#env-file)
Aliases: password manager, secret manager, secrets manager

## Sending domain

The domain your form emails are sent from, such as `example.com`. Resend checks it with DNS records so the emails aren't marked as spam.

See [guides/forms-and-crm.md](guides/forms-and-crm.md#resend-email).

Related: [Resend](#resend), [DNS](#dns)
Aliases: sending domains

## SEO

Search engine optimization: making sure search engines can find, understand and rank your pages. A move must not lose what the old site had.

`wp2next seo parity` compares every page with the old site before launch; `seo audit` checks
health after launch. See [guides/seo.md](guides/seo.md).

Related: [AEO](#aeo), [Redirect](#redirect), [Sitemap](#sitemap), [Structured data](#structured-data)
Aliases: search engine optimization, SEO parity

## Session (Claude)

One conversation in the Claude desktop app's Code tab, with its own chat history and project folder. You start a new one for each task or project.

You pick the folder (**Local → Open folder…**) and the permission mode when you start it. Plugins and
skills you add appear in sessions started afterwards. See [start/5-run-init.md](start/5-run-init.md)
and [start/6-run-migrate.md](start/6-run-migrate.md).

Related: [Claude desktop app](#claude-desktop-app), [Permission mode](#permission-mode)
Aliases: new session, Code session, Code tab session

## SFTP

A secure way to copy files to and from a web host. Many hosts give you an SFTP login alongside a file manager.

Related: [phpMyAdmin](#phpmyadmin)
Aliases: FTP

## Shell

The program inside a terminal that runs the commands you type: zsh on a Mac, PowerShell on Windows.

Every Mac since 2019 uses zsh; its settings file is `~/.zshrc`. On Windows, wp2next's commands are
written for PowerShell 7. Agents may use their own shell: Claude Code uses Git Bash on Windows when
Git for Windows is installed.

Related: [Terminal](#terminal), [PATH](#path), [PowerShell](#powershell), [Git Bash](#git-bash)
Aliases: zsh, bash, ~/.zshrc

## Site Shell

Local's button that opens a command window already connected to the site's database. On Windows it opens the old Command Prompt (cmd.exe).

On Windows, quote with double quotes there, not single quotes. See
[guides/wordpress-into-local.md](guides/wordpress-into-local.md).

Related: [Local](#local), [Terminal](#terminal)
Aliases: Open site shell
Case: exact

## Sitemap

A file listing every page on the site, so search engines can find them all. It usually lives at `/sitemap.xml`.

Related: [robots.txt](#robotstxt), [Search Console](#search-console)
Aliases: XML sitemap, sitemap.xml

## Skill

A folder of written instructions an agent reads and follows to do a specialized job. wp2next is a skill.

Any agent that supports Agent Skills can run it ([agentskills.io](https://agentskills.io)).

Related: [Agent](#agent), [Companion skill](#companion-skill), [Plugin (agent)](#plugin-agent)
Aliases: agent skill, Agent Skills, skills

## SPF

A DNS record listing the servers allowed to send email for a domain. A domain may have only one SPF record (it starts `v=spf1`).

If a service needs adding, combine it into the one record with `include:`. Never change it during a
web cutover. See [guides/dns-cutover.md](guides/dns-cutover.md#spf-dkim-and-dmarc).

Related: [DKIM](#dkim), [DMARC](#dmarc), [TXT record](#txt-record)
Aliases: SPF record, Sender Policy Framework
Case: exact

## Structured data

Hidden code on a page (usually JSON-LD) that tells search engines facts like the business name, address, or that a page is an article.

`wp2next seo parity` checks the new pages keep it. Fake self-review star markup some WordPress
plugins add is dropped on purpose.

Related: [SEO](#seo), [AEO](#aeo), [Schema (Sanity)](#schema-sanity)
Aliases: JSON-LD, schema markup, schema.org

## Studio

Sanity Studio: the website where editors log in to change the site's content, replacing the WordPress admin.

It's hosted by Sanity at an address ending in `.sanity.studio`. Changes made by wp2next's content
commands arrive there as drafts; nothing goes live until someone presses Publish.

Related: [Sanity](#sanity), [Content management system](#content-management-system)
Aliases: Sanity Studio
Case: exact

## sudo

A command that runs another command with administrator rights. wp2next's setup never needs it; don't add it to fix a "permission denied" error.

Related: [Shell](#shell)
Case: exact

## Tag Assistant

Google's tool for testing tags before you publish them. Tag Manager's Preview button opens it.

It shows which tags fired on each page and the consent state, and turns on debug mode so events also
appear in GA4's DebugView (checked 2026-12, [Google](https://support.google.com/tagmanager/answer/6107056)).
See [guides/google-tracking-setup.md](guides/google-tracking-setup.md#preview-with-tag-assistant).

Related: [Google Tag Manager](#google-tag-manager), [DebugView](#debugview), [Container (GTM)](#container-gtm)
Aliases: Google Tag Assistant, GTM Preview

## Terminal

A window where you type commands: Terminal on a Mac, Windows Terminal on Windows, or the Terminal pane inside the Claude app.

In the Claude desktop app's Code tab, open the Terminal pane with `` Ctrl+` `` (Mac and Windows). It opens
in the project folder. Most wp2next steps don't need it.

Related: [CLI](#cli), [Agent](#agent), [Shell](#shell), [Windows Terminal](#windows-terminal)
Aliases: command prompt, Terminal pane, Terminal app

## Theme

The part of a WordPress site that controls its look and page templates. Block themes and classic (PHP template) themes store things differently.

Related: [Page builder](#page-builder), [Gutenberg](#gutenberg), [WordPress](#wordpress)
Aliases: WordPress theme, block theme, PHP template theme

## Tracking tag

A small piece of code from an analytics or ad service that records visits and actions. Ad tags are often called pixels.

wp2next lists the tags your WordPress site uses and asks which to keep. See
[guides/tracking-and-search.md](guides/tracking-and-search.md#extra-tags).

Related: [Google Tag Manager](#google-tag-manager), [Consent banner](#consent-banner)
Aliases: tracking tags, tracking pixel, ad pixel, pixels

## TTL

Time to live: how many seconds other servers may keep a copy of a DNS record before checking again. It decides how fast a change reaches everyone.

Lower it to about 60–300 seconds a day or two before the cutover, then raise it again (for example
to 3600) about a week later. See [guides/dns-cutover.md](guides/dns-cutover.md#9-timeline).

Related: [Propagation](#propagation), [DNS record](#dns-record)
Aliases: time to live
Case: exact

## TXT record

A DNS record that holds text. It's used to prove you own a domain (Search Console, Microsoft 365) and for email checks (SPF, DKIM, DMARC).

Keep every verification TXT record when DNS changes; removing one can undo the verification. See
[guides/dns-cutover.md](guides/dns-cutover.md#8-verification-records).

Related: [DNS record](#dns-record), [SPF](#spf), [Domain property](#domain-property)
Aliases: TXT, TXT records, verification record
Case: exact

## User config

Your saved wp2next defaults (accounts, roles, naming, secret store), written by `wp2next init`. It holds no secrets.

It lives at `~/.config/wp2next/config.json` (or under `$XDG_CONFIG_HOME`). A project's
`wp2next.json` overrides it. See [reference/config.md](reference/config.md).

Related: [wp2next.json](#wp2nextjson)
Aliases: config.json, wp2next config

## Vercel

The service that hosts the new website. A business site needs the Pro plan ($20/month); the free Hobby plan is for personal, non-commercial use.

Prices checked 2026-12 ([vercel.com/pricing](https://vercel.com/pricing)). See
[guides/accounts-and-plans.md](guides/accounts-and-plans.md#vercel).

Related: [Deployment](#deployment), [Preview deployment](#preview-deployment), [Next.js](#nextjs)
Aliases: Vercel Pro, Vercel Hobby, Vercel team, seat
Kind: product

## Vercel Marketplace

Vercel's store of add-on services you can connect to a Vercel team. wp2next suggests signing up for Resend directly instead, so it isn't tied to the team.

Related: [Vercel](#vercel), [Resend](#resend)

## Webhook

An automatic message one service sends to another when something happens. Sanity uses one to refresh the site after an edit; forms can post to one.

Related: [Sanity](#sanity), [CRM](#crm)
Aliases: webhooks

## Windows Terminal

The Windows app that holds command tabs, such as PowerShell. It comes with Windows 11; wp2next's Windows steps use it.

Open it from the Start menu. Set PowerShell 7 as its default profile. See
[guides/windows.md](guides/windows.md#1-windows-terminal-and-powershell-7).

Related: [PowerShell](#powershell), [Terminal](#terminal), [winget](#winget)
Case: exact

## winget

Windows' built-in command for installing apps, like an app store you type into: `winget install` and a package name.

It's included in Windows 11 as part of App Installer. wp2next's Windows setup uses it for PowerShell
7, Git, Node.js 24 and other tools. See [guides/windows.md](guides/windows.md#native-windows-recommended).

Related: [Windows Terminal](#windows-terminal), [PowerShell](#powershell), [Homebrew](#homebrew)
Aliases: Windows Package Manager
Case: exact

## WordPress

The popular CMS your current site runs on. wp2next only reads it; it never changes your WordPress site.

Related: [Local](#local), [Theme](#theme), [Plugin (WordPress)](#plugin-wordpress), [Content management system](#content-management-system)
Aliases: WP
Kind: product

## Worktree

A second working copy of a Git project, in its own folder, so an AI tool can work on a change without touching your main copy. It needs Git.

The Claude desktop app can run a session in its own worktree; that's why it may say "Git is
required" on Windows until Git for Windows is installed. See
[guides/windows.md](guides/windows.md#3-git-for-windows-and-the-github-cli) and
[start/if-it-stops.md](start/if-it-stops.md).

Related: [Git](#git), [Git Bash](#git-bash), [Session (Claude)](#session-claude)
Aliases: worktrees, Git worktree

## wp-content

The WordPress folder that holds your themes, plugins and uploaded images. Together with the database, it makes up your site.

Related: [WordPress](#wordpress), [Theme](#theme)
Case: exact

## wp2next.json

The file in each new site's repository that records its settings and migration progress. It holds IDs, never secrets.

It's what lets you stop and continue a migration later. A value here overrides the same value in
your user config. See [reference/config.md](reference/config.md).

Related: [User config](#user-config), [Phase](#phase), [Departure](#departure)
Aliases: project config

## WSL

Windows Subsystem for Linux: a full Linux system inside Windows. wp2next runs natively on Windows; WSL2 is an advanced option for agencies.

The WSL2 path needs mirrored networking so Linux can reach
Local's database on Windows, and plugins aren't available in the Claude app's WSL sessions (checked
2026-12). Claude Code's sandbox works in WSL2 but not on native Windows. See
[guides/windows.md](guides/windows.md#wsl2-advanced).

Related: [PowerShell](#powershell), [Windows Terminal](#windows-terminal)
Aliases: Windows Subsystem for Linux, WSL2, WSL 2
Case: exact

## Xcode command line tools

Apple's free developer tools for the Mac, installed with `xcode-select --install`. They include Git and Python 3.

Related: [Git](#git), [Python](#python)
Aliases: command line tools, Apple's command line tools

## Zone file

A file with all of a domain's DNS records together, exported from the DNS host. It's your backup before the cutover.

Some DNS hosts, such as Cloudflare, can export one; for others, take screenshots of every record.
See [guides/dns-cutover.md](guides/dns-cutover.md#2-copy-every-record).

Related: [DNS record](#dns-record), [DNS host](#dns-host)
Aliases: zone export, DNS zone

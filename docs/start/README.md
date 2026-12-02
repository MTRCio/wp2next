# Move my site

This track is for site owners: you have a WordPress site and you want it moved to a modern setup
that you own. You don't need to be a developer. You do need to copy a few commands into a terminal
and answer an AI tool's questions. It works on a Mac or a Windows PC; every step shows the commands
for both. We assume you use the Claude desktop app (its **Code** tab), the recommended tool, but the
pages also cover Claude Code in a terminal, Codex and Cursor.

wp2next is a free, open-source skill: a set of instructions an AI coding tool follows. The AI tool
rebuilds your site with Next.js (the website code), Sanity (where you edit content, instead of the
WordPress admin) and Vercel (hosting), with the code stored on GitHub. Every account is yours.

The AI tool does the rebuild in 12 phases. It stops at each checkpoint, and it asks before it creates
anything that costs money or that other people can see.

## The seven steps

Do these in order. You do steps 1 to 4 yourself, with these pages. The AI tool does steps 5 to 7: it
asks the questions and waits for your yes, and these pages tell you what to expect.

<!-- table: rows -->

| Step | What you do | Time (approx.) |
|---|---|---|
| [1. Pick your AI tool](1-pick-your-ai-tool.md) | Install the Claude desktop app (recommended) or another AI tool, and get a plan | 15 min |
| [2. Install wp2next](2-install-wp2next.md) | Install the basic tools, then wp2next | 30–60 min |
| [3. Create accounts](3-create-accounts.md) | GitHub, Vercel, Sanity and Resend, then log in from the terminal | 45 min |
| [4. Copy your WordPress site](4-copy-your-wordpress-site.md) | Get a copy running in Local on your computer | 30 min to 2 hours |
| [5. Save your settings (init)](5-run-init.md) | Answer about 15 questions to save your defaults | 20 min |
| [6. Rebuild your site (migrate)](6-run-migrate.md) | Answer questions about your site, then approve each step of the rebuild. Most of the time goes here | Varies; see below |
| [7. Go live](7-go-live.md) | Final checks, then point your domain at the new site, then wait for DNS (usually minutes to hours; up to 48 hours if the DNS provider changes) | A few hours |

If the AI tool stops partway, see [If it stops](if-it-stops.md).

## Optional extras

Things you can add during or after the move: a password manager for your keys, analytics and ad
tags, a cookie consent banner, sending form leads to a CRM, a new design, a compliance scan
(recommended), a brand guide page, and counting your finished migration. Each one is explained in a
line or two in [Optional extras](optional/README.md), so you can decide whether you need it.

## What it costs

wp2next itself is free (MIT license). The services the new site runs on are not all free: a business
site needs at least two paid plans, the AI tool and hosting. Prices (checked 2026-12) change, so follow
the links before you pay.

<!-- table: rows -->

| Item | Service and notes | Typical cost |
|---|---|---|
| wp2next | Open source, MIT license ([GitHub](https://github.com/MTRCio/wp2next)) | $0 |
| AI tool | **Claude** Pro or **ChatGPT** Plus (for Codex) is enough for upkeep. For the migration itself we recommend about $100/month: a $20 plan often runs out partway through the rebuild. More in [step 1](1-pick-your-ai-tool.md) ([claude.com/pricing](https://claude.com/pricing), [learn.chatgpt.com/docs/pricing](https://learn.chatgpt.com/docs/pricing)) | Usually $20/month |
| Hosting | **Vercel** Pro. The free plan is for personal, non-commercial sites only ([vercel.com/pricing](https://vercel.com/pricing)) | $20/month |
| Content editing | **Sanity** Free fits most small sites; Growth is $15 per editor a month ([sanity.io/pricing](https://www.sanity.io/pricing)) | Usually $0 |
| Form emails | **Resend** Free covers 100 emails a day. Not needed if your form submissions already go to another service, such as HubSpot ([forms and CRM](../guides/forms-and-crm.md)) | Usually $0 |
| Code storage | **GitHub** Free, as a personal account or an organization ([github.com/pricing](https://github.com/pricing)) | $0 |
| Site copy | **Local** runs a copy of your WordPress site on your computer ([localwp.com](https://localwp.com/)) | $0 |
| Domain name | You keep your domain and pay your registrar as today | No change |

So a typical small business site costs about $40 a month while you build it (AI tool plus Vercel
Pro; Cursor: price not confirmed, see [step 1](1-pick-your-ai-tool.md)), and $20 a month for Vercel Pro afterwards if you stop the AI plan. With the
$100 AI plan we recommend for the migration, the build months come to about $120. Optional extras, such as a
paid password manager, analytics tool or cookie banner, can add to that. Details by plan are in
[Accounts and plans](../guides/accounts-and-plans.md).

## How long it takes

There are no measured timings for a whole move yet, so we don't publish an estimate for it (see the
[FAQ](../faq.md#how-long-does-it-take)). The setup times in the table are a rough guide, not a promise:

- **Steps 1 to 4 (setup):** about two to four hours if you're starting with nothing installed. Most
  of it is waiting for downloads and creating accounts.
- **Steps 5 to 7 (the move):** depends on your site. It takes longer for a large site, a site built
  with a page builder, a site in more than one language, or a new design (facelift). You spend most
  of that time waiting while the AI tool works, and checking its results at each pause.
- **Waiting you can't speed up:** new DNS records usually reach everyone within minutes to hours (up to 48 hours if the DNS
  provider itself changes), and search
  engine data about 48 hours after launch (checked 2026-12, see
  [Tracking and search](../guides/tracking-and-search.md)).

You can stop at any checkpoint and come back later. Progress is saved in the new project.

## What isn't covered

Coverage varies by how your WordPress site was built. Sites built with the block editor (Gutenberg),
block themes and classic PHP themes have playbooks (instructions for that kind of site) that have
been used on a real migration. Elementor, Divi, WPBakery,
Beaver Builder, Bricks, Oxygen and Avada have starter playbooks only, so expect more checking. A site
in two or more languages is outside the default phases. See the [playbook
index](../../skills/wp2next/references/playbooks/index.md) and the [FAQ](../faq.md).

Ready? Start with [Step 1: Pick your AI tool](1-pick-your-ai-tool.md).

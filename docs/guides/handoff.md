# Handing a site over to the client

> [!NOTE]
> For people running migrations (freelancers, agencies, developers). Moving your own site? See the [plain-language version](../start/7-go-live.md).

When the new site is live, the business that owns it should be able to run it without the person who
built it. This guide explains how that handover works, for the **maker** (the freelancer, agency or
developer who built the site) and for the **client** (the business that owns it).

`wp2next handoff` walks you through the steps below one at a time. It asks before every action in an
outside account, tells you where to click, checks the result and records progress in `wp2next.json`.
At the end it writes `HANDOFF.md`, the client's own guide to the site.

Facts and menu names were checked in December 2026. Providers change their screens. Where we could not
confirm a step in the provider's own documentation, we say **check in the UI**: look for the option,
and if it's not where we say, search the provider's help pages.

## Which handover do you need?

This depends on the `ownership` choice you made in `wp2next init` (see
[accounts-and-plans.md](accounts-and-plans.md)).

| You chose | What the handover is |
|---|---|
| **Client owns, you're invited** (`client-owned`) | Short. Everything is already in the client's accounts. You check they're admin everywhere, replace the keys you created, write the guide and remove your own access when support ends. |
| **You own now, transfer later** (`maker-owned-transfer-later`) | The full transfer. Code, hosting, content, tracking and domain move to the client's accounts, keys are replaced, then your access is removed. |
| **You own and run it** (`maker-owned`) | Nothing moves. You give the client the access they need, write the guide, and agree an exit plan. We still recommend the client owns their domain, Google accounts and ad accounts. |

## Before you start (client)

The client creates these accounts in the business's name. A shared business address like
`web@yourbusiness.com` is better than one person's email. Then the client invites the maker.

| Account | Why | Invite the maker as |
|---|---|---|
| Domain registrar | You must own your web address | Not needed, unless they're doing the transfer for you |
| [Vercel](https://vercel.com) team on **Pro**, with a payment card | Hosts the site. Hobby is for personal, non-commercial use only. | Member or Owner |
| [Sanity](https://www.sanity.io/manage) organization | Holds the content | Administrator (or a role that can receive projects) |
| [GitHub](https://github.com) organization (free) | Holds the code | Owner |
| A Google account for the business, if the site uses Google services | Google Analytics, Tag Manager, Search Console, Ads (only the ones the site uses) | Each service invites people separately (below) |
| A password manager vault (1Password, Bitwarden, Keeper …) | Keeps the site's keys | Shared vault member |
| Cookie banner and analytics services, if the site uses them | So the bills and data are yours | Admin |
| [Resend](https://resend.com), opened directly on resend.com (not through Vercel) | Sends the website's form emails from your domain | Member, removed after handover |
| HubSpot or monday.com, if form leads go there | Your CRM. For monday, also a separate member account for the website (not a person's login) | HubSpot: user with "Developer tools access"; monday: board member |

Costs (checked 2026-12): Vercel Pro is $20/month and includes one deploying seat. Each extra Owner or
Member costs $20/month, and Viewers are free ([Vercel Pro plan](https://vercel.com/docs/plans/pro-plan)).
Once the maker is removed you stop paying for their seat. Sanity's Free plan fits most small sites
([Sanity pricing](https://www.sanity.io/pricing)).

**Keep at least two admins on every account.** Some services delete or lock an account that is left
with none. Google Tag Manager deletes it.

## The order, and why

1. **The client creates accounts and invites the maker.** Nothing moves yet.
2. **Backups.** Code, content, DNS records, the Tag Manager container, and a list of key names.
3. **Accounts that don't affect the live site:** analytics, Tag Manager, Search Console, Bing, ad
   accounts, the cookie banner, forms.
4. **Sanity project** to the client's organization.
5. **GitHub repository** to the client's organization, then install the Vercel app there.
6. **Vercel project** to the client's team, reconnect GitHub, redeploy.
7. **Domain last.** It's the slowest step, it can be locked for 60 days, and mistakes take email down
   too.
8. **Replace the keys** the maker created, and update them in Vercel.
9. **Final checks.** The site, editing, forms, analytics and email.
10. **Remove the maker's access** after the agreed support period.

Following this order means the site never goes offline.

## Step by step

### Backups

The maker saves these to a folder outside the code repository, then gives the client a copy:
- the full code history (a git bundle)
- a Sanity content export (`sanity dataset export`)
- every DNS record. **Include email records (MX, SPF, DKIM, DMARC)** and verification records.
- an export of the Tag Manager container
- the names of every key. Never the values.

### Google Analytics 4

- Add the client: Admin → **Account** → Access Management → **+** → Add users → **Administrator**.
- If the property is in the maker's account, move it: Admin → Property → **Property details → Move
  property**. You need admin or editor rights on both accounts. Data and settings move with it, and
  the measurement ID (`G-…`) stays the same, so the site needs no change.
- A move is blocked if the property is linked to Ad Manager, the two accounts are in different Google
  Marketing Platform organizations, or the client's account already has 50 properties.
- Sources (checked 2026-12): [add users](https://support.google.com/analytics/answer/9305788),
  [move a property](https://support.google.com/analytics/answer/9305872)

### Other analytics (HubSpot, Plausible, Fathom, Matomo, PostHog, Vercel Analytics)

- **Vercel Analytics** moves with the Vercel project.
- For the others, invite the client as owner or admin, or move the site to the client's account if the
  product offers it. **Check in the UI**: we didn't confirm each product's transfer steps.
- If the client starts a fresh account instead, the site ID changes and a developer must update the
  site.
- **HubSpot forms:** see [Forms](#forms) below for the key and the form IDs. Also check who gets
  HubSpot's "new submission" emails: it should be the client's people, not the maker.

### Google Tag Manager

- There's no "transfer" button. Owning a container means being an **Administrator** of its account.
- Admin → Account → **User Management** → **+** → add the client as **Administrator**, with **Publish**
  on the container. The client then removes the maker later.
- If the container must live in the client's own account, they can import the backup into a new
  container (**check in the UI**). The container ID changes, so the site needs a small update and a
  redeploy.
- Source (checked 2026-12): [GTM user permissions](https://support.google.com/tagmanager/answer/6107011)

### Search Console and Bing

- **Search Console.** Best: the client verifies with their own DNS record and becomes a "verified
  owner". Quick: Settings → **Users and permissions** → Add user → **Owner**.
  ([Google help](https://support.google.com/webmasters/answer/7687615), checked 2026-12)
- **Bing Webmaster Tools.** **User management** → add the client as **Administrator**. The client must
  sign up for Bing Webmaster Tools first. ([Bing help](https://www.bing.com/webmasters/help/how-to-add-users-to-your-site-account-d5d00364),
  checked 2026-12)

### Ad accounts

The client should **own** every ad account and pay its bills. The maker gets partner or manager access
(all checked 2026-12):

- **Google Ads:** the client's account links to the maker's manager (MCC) account, and the client can
  remove that link at any time: Admin → **Access and security → Managers**.
  ([help](https://support.google.com/google-ads/answer/7456532))
- **Meta:** the client's business portfolio owns the ad account, Pixel and Page, and gives the maker
  **Partner** access in Business Settings. ([help](https://www.facebook.com/business/help/1717412048538897))
- **LinkedIn:** the client's Campaign Manager account → **Manage access** → add the maker. The client
  stays the billing admin. ([help](https://www.linkedin.com/help/lms/answer/5753))
- **Microsoft Ads:** the client creates the account and accepts the maker's link request. An account
  the maker created under their own login **can't be unlinked later**, so avoid that.
  ([help](https://help.ads.microsoft.com/apex/index/3/en/52083/))
- **TikTok, Pinterest, Reddit, X, Snap:** same idea. **Check in the UI.**

### Cookie banner (consent management)

- The banner's account (Termly, CookieYes, Cookiebot, Usercentrics, OneTrust, Osano, iubenda, Enzuzo …)
  should belong to the client. Add the client as owner, or move the site to their account. **Check in
  the UI**: each vendor does this differently.
- If the client opens a new account, the banner's ID changes. A developer updates the site, and visitors
  see the banner again.
- A WordPress-only banner plugin, such as Complianz, can't come along. It should have been replaced
  during the migration.

### Forms

Every form on the site posts to the site itself, which then sends the message to one or more
places: an email through Resend (the default, and the safety net), and optionally HubSpot, monday.com
or a webhook. Full setup guide: [forms-and-crm.md](forms-and-crm.md).

- **Resend (email):** the Resend account should already be the client's, opened directly at
  resend.com. (An account created through the Vercel Marketplace belongs to whoever's Vercel team
  installed it, so it can't simply be handed over.) If it isn't the client's yet, the client opens one,
  adds the sending address's domain (for example `send.yourdomain.com`; this adds a few DNS records
  under that subdomain, copied exactly from the Resend dashboard, that don't touch your normal email) and creates a **sending-only** key. The maker stores the key
  without seeing it, then deletes the old key. Check the form emails go to the client's people.
- **HubSpot:** the site uses a HubSpot **service key**. The client's HubSpot super admin creates a new
  one (or uses **Rotate**, which keeps the old key working for 7 days) and picks how often it rotates
  itself: every 3, 6 or 12 months. Write down who owns it. If the HubSpot account itself changes, the
  form IDs change too and a developer updates the site (checked 2026-12,
  [HubSpot service keys](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys)).
- **monday.com:** the site's monday token must belong to an account the business owns that is only
  for the website, not to the maker or an employee. If that person's account is ever switched off, the
  form stops reaching monday (the email still arrives). If it isn't set up that way yet, the client
  creates that account, adds it to the leads board, and its token replaces the old one.
- **Webhook** (Zapier, Make, a CRM …): if the automation is in the maker's account, the client rebuilds
  it in theirs and the new webhook URL is stored.

### Brand files and the private pages

wp2next builds two pages that are not linked anywhere and are hidden from search engines:
- `/components/`, a catalog of the site's building blocks for developers;
- `/brand/`, a brand guide made from your logo, colors and fonts.

Both are **off on the live site** unless you ask for them, and always on in preview builds. A developer
switches them with the Vercel settings `WP2NEXT_BRAND_ROUTE` and `WP2NEXT_COMPONENTS_ROUTE` (`on` or
`off`) and a redeploy. Turn the brand guide on only once its sign-off list
(`docs/brand-signoff.md` in the repo) allows it, for example once your font licenses are confirmed.

Your **original logo and brand files** are handed back to you directly (a file share or your password
manager), never through a public link. The brand guide only offers files generated from them.

### Sanity (content)

1. Make the client an **Administrator** of the project first (sanity.io/manage → project → **Members**).
   You can't leave a project where you're the only Administrator. On the Free plan, people who publish
   content are Administrators too; the Editor role needs Growth
   ([roles](https://www.sanity.io/docs/user-guides/roles), checked 2026-12).
2. Move the project: sanity.io/manage → project → **Settings** → organization or transfer option → the
   client's organization. **Check in the UI**: Sanity's pages describe this in two different places.
3. From that day the client's organization pays; the maker's is refunded the rest of the month. Moving
   at the start of a billing month keeps it simple.
   ([Sanity billing](https://www.sanity.io/docs/platform-management/projects-organizations-and-billing),
   checked 2026-12)
4. Afterwards, check that editing still works, the site still updates when you publish, and the
   editing app's address hasn't changed. Keys and settings should survive the move, but **check in the
   UI**.

### GitHub (code)

1. Repository → **Settings → Danger Zone → Transfer** → the client's organization.
2. Issues, history, Actions secrets, webhooks and deploy keys move with it, and old links redirect.
   Moving a private repository to a free account removes branch protection.
   ([GitHub docs](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository),
   checked 2026-12)
3. Right away, a client organization **Owner** installs the **Vercel GitHub app** on the organization
   and gives it access to the repository (**check in the UI**). Without it, pushes stop deploying.

### Vercel (hosting)

1. Prerequisites: the maker is an Owner of their own team and a member of the client's team, and the
   client's team is on Pro with a card.
2. Project → **Settings → General** → **Transfer Project** → the client's team → review → **Transfer**.
   It takes from seconds to ten minutes and the site stays up.
3. What moves: deployments, environment variables, domains, Git connection, Web Analytics, Speed
   Insights. **What doesn't move: integrations** (re-add them, Sanity's included), Edge Config, Blob
   stores, logs and usage history.
4. Afterwards, reconnect Git if needed (Project → **Settings → Git**), push a commit to check it deploys,
   and check that deploy hooks still exist (**check in the UI**).
   ([Vercel docs](https://vercel.com/docs/projects/transferring-projects), checked 2026-12)

### Domain (last)

Three cases:
- **The registration stays where it is.** Make sure the client owns that registrar login and is the
  registrant contact.
- **Move it to the client's registrar.** Unlock it, get the transfer (EPP) code, start the transfer at
  the client's registrar. It can take up to a week. Rules can block a transfer for **60 days** after
  registration, a previous transfer or a change of owner
  ([ICANN FAQ](https://www.icann.org/resources/pages/name-holder-faqs-2017-10-10-en), checked 2026-12;
  recent rule changes not confirmed).
- **Bought on Vercel.** Team **Domains** → ⋯ → **Move** to the client's team. DNS records are kept.
  ([Vercel docs](https://vercel.com/docs/domains/working-with-domains/transfer-your-domain), checked 2026-12)

If the DNS host changes, copy **every** record first, email included, and check them before switching.
The full runbook (records, email, checks, rollback) is in [DNS cutover](dns-cutover.md).

### Keys and passwords

The maker created some keys while building: Sanity tokens, the key that lets Sanity refresh pages, the
form keys (Resend, and HubSpot or monday if used). At handover each one is **replaced** with a new one stored in the client's password manager
and in Vercel. The old one is then deleted. The maker's tools generate and store new keys without
printing them.

- Never send a key by email, chat or Slack.
- If the client needs a key that can't be regenerated, use the password manager's share link with an
  expiry: 1Password item sharing, Bitwarden Send or Keeper One-Time Share
  ([1Password](https://support.1password.com/share-items), [Bitwarden](https://bitwarden.com/help/create-send.md),
  [Keeper](https://docs.keeper.io/user-guides/sharing/one-time-share), checked 2026-12).
- The maker also cancels their own Vercel and GitHub access tokens that touched the project, and
  regenerates the Vercel "Protection Bypass for Automation" secret if one was made for scans of preview
  deployments.

See [secrets.md](secrets.md) for how wp2next stores keys.

### Final checks

- The site loads on its domain, and the sitemap and robots file look right.
- Edit something in Sanity Studio: it shows on the site within seconds.
- Send one real message through each form. It arrives by email, and in HubSpot or monday if used.
- `/components/` shows "not found" on the live site; `/brand/` too, unless you chose to share it.
- A visit shows in analytics. A test lead is recorded.
- The cookie banner shows, and declining blocks tracking.
- Email on the domain still works.

### Removing the maker's access

After the support period (wp2next stores the date as `handoff.supportUntil`), run
`wp2next handoff cleanup`. Before each removal it confirms the client is admin. Then it walks through
every service: Vercel, Sanity, GitHub, Tag Manager, Analytics, Ads links, Search Console, Bing, the
cookie banner, Resend, HubSpot, monday, registrar, password manager.

In **Search Console**, also delete the maker's verification (the file, tag or DNS record they used).
Otherwise they could verify again. First check the record isn't also used by Merchant Center or Google
Workspace.

## For the client: what you get

`HANDOFF.md`, at the top of your code repository. It covers:
- what you own, who the admins are, and what each account costs
- where everything lives
- how to edit content in Sanity Studio
- how code changes go live, and how to undo a bad release
- where form messages go, who owns each forms account and key, and when keys rotate
- your brand files: what was handed back, and what still needs sign-off
- your analytics, tags and cookie banner
- where your keys are kept (names only)
- who to call, and until when
- a short routine-care list, with the domain renewal date
- a record of every handover step and its date

Your first week:
1. Sign in to every account in section 1 of `HANDOFF.md` with your own login.
2. Make sure there's a second admin on each.
3. Put the domain renewal date in your calendar.
4. Edit a page in Studio and publish it, so you know it works.

## Running it with wp2next

| Command | What it does |
|---|---|
| `wp2next handoff plan` | Shows your tailored list of steps. Changes nothing. |
| `wp2next handoff` | Starts or continues where you left off. |
| `wp2next handoff github` | Runs or redoes one step (the step names are in the plan). |
| `wp2next handoff docs` | Writes or refreshes `HANDOFF.md`. |
| `wp2next handoff cleanup` | Removes the maker's access, after the support period. |
| `wp2next report` | Optional: counts the finished migration (see [below](#counting-the-finished-migration)). |

Run `wp2next compliance` on the live domain before the handover (after launch, so tracking and the
cookie banner are really on). It's a read-only scan for missing privacy notices, cookie-banner gaps and
accessibility issues, and `HANDOFF.md` links its report. It is not legal advice.

`HANDOFF.md` also records which wp2next version built the site, when the client signed off that the
new site matches the old one, and any intentional differences, so a later developer knows where things
stand.

## Counting the finished migration

wp2next keeps a public count of finished migrations for its website. Taking part is optional and
never automatic.

**When it's asked.** Once, when the last migration phase (12, Handover) passes its checkpoint. That
is usually just before you run `wp2next handoff`, while you still have the project open. You can
answer later instead: run `wp2next report` at any time, before or after the handover, in the
project's folder. Your answer is saved in `wp2next.json` and you won't be asked again.

**What counts as finished.** `wp2next report` first checks that all 12 phases are done, the live
domain answers (not a Vercel preview address), parity was signed off (or the site is a facelift),
and the latest `wp2next seo parity` run has no blockers. If anything fails, it tells you what and
sends nothing.

**The three answers.**

| Answer | What is sent |
|---|---|
| Count anonymously (recommended) | wp2next version, mode, builder type (for example Gutenberg or Elementor), a page-count range, your AI tool, the month, and a random report number. No domain, name, IDs or other client details |
| Count and list in the showcase | The same, plus the site's display name and domain, so it can appear on the website's showcase. **Only with the client's permission** |
| No | Nothing |

You always see the exact text before it's sent, and it goes only after your yes. It's sent once;
running `report` again won't send a duplicate.

**Asking the client about the showcase.** The site is the client's, so listing it publicly is their
call, not yours. Ask during the handover, in writing (an email reply is enough), and keep the answer
with your project notes. If they're unsure, choose the anonymous count; it still helps. If they later
want the listing removed, open an issue on
[github.com/MTRCio/wp2next](https://github.com/MTRCio/wp2next/issues) (or reply on the original
report) and the maintainers take it down.

**How it's sent.** For now, as a GitHub issue on the wp2next repository, posted with the GitHub CLI
(`gh`). A GitHub issue always shows the GitHub account that posted it, so "anonymous" means *no client
details*, not *no identity*. Without `gh`, wp2next prints the text and a link so you can post it
yourself. Later, the website will accept the anonymous count directly; that route is off unless
`report.endpoint` is set in your settings.

## Common problems

| Problem | Likely cause | Fix |
|---|---|---|
| Pushes stopped deploying after the GitHub move | The Vercel GitHub app isn't installed on the client's organization | Org Owner installs it, then reconnect in Vercel → Settings → Git |
| Studio edits don't show on the site | The refresh key in Vercel and the Sanity webhook don't match | Set the same new value in both, redeploy |
| Form messages stopped | The forms key or address was replaced but not redeployed | Redeploy in Vercel; send a test message |
| Email stopped after a DNS change | MX/SPF/DKIM records weren't copied | Restore them from the DNS backup |
| Tag Manager account disappeared | It was left with no admin | Always add the client as admin before removing anyone |
| Can't remove yourself from Sanity | You're the only Administrator | Make the client Administrator first |

Back to the [quick start](quick-start.md)

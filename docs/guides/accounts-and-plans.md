# Accounts and plans


The new site lives on three services:

- **GitHub** stores the code.
- **Vercel** hosts the website.
- **Sanity** stores the content and gives editors a place to change it.

Most sites also need somewhere for **form submissions** to go. wp2next recommends **Resend**, which
emails each submission to the business. If the business uses a CRM, submissions can also be copied
to **HubSpot** or **monday.com**. Those accounts are covered in [Forms: Resend, HubSpot,
monday.com](#forms-resend-hubspot-mondaycom) below.

Before you create anything, decide **who owns each account**. Moving things between owners later is
possible, but it is extra work and some settings don't move.

Prices and limits were checked in December 2026. They change, so check the linked pages before you
pay.

## Who should own the accounts?

wp2next asks this during `init` and saves it as `ownership` in your config. There are three models:

| Model | What it means | Good for |
|---|---|---|
| **client-owned** (recommended) | The business that owns the website owns the GitHub org, Vercel team and Sanity org. The person building it is invited in. | Almost everyone building for someone else. The client never depends on you to keep their site online, and there's nothing to transfer at the end. |
| **maker-owned-transfer-later** | You build in your own accounts, then hand everything over at launch. | When the client can't set up accounts yet, or you want to show a finished preview before they commit. Plan the transfer from day one. |
| **maker-owned** | You own and host the site for the client long term. | Agencies that sell hosting and maintenance as a service. Put this in your contract. |

If you're the site owner doing this yourself, "client-owned" just means you own everything.

Whichever you pick, the **domain name and DNS should stay with the business**. Never move a client's
domain into your own registrar account.

### Plan the handoff from day one

Even with client-owned accounts, someone will eventually hand the site over: to the client, to their
next developer, or to their in-house team. It goes smoothly when you set things up for it at the start:

- Create Google Analytics, Tag Manager, Search Console, ad accounts and the consent-banner (CMP) account
  under the **client's** login, with you invited as an admin. Several of these can't change owner
  later; you can only add the client and remove yourself.
- Keep the project's secrets in one namespace in your secret store, so they can be shared and then
  rotated in one go.
- Write down every account, who owns it and who has access as you create it. `wp2next handoff` turns
  that into `HANDOFF.md` at the end.

The full transfer runbook, in a safe order, is in [handoff.md](handoff.md).

## GitHub

Source: [github.com/pricing](https://github.com/pricing) (checked 2026-12)

| | Free | Team | Enterprise |
|---|---|---|---|
| Price | $0 | $4/user/month | $21/user/month |
| Private repositories | Unlimited | Unlimited | Unlimited |
| Actions minutes (private repos) | 2,000/month | 3,000/month | 50,000/month |
| Branch protection on private repos | No | Yes | Yes |

The Free plan is enough for a wp2next site.

### Personal account or organization?

- A **personal account** is you. Repos are at `github.com/your-name/...`.
- An **organization** ("org") is a shared space with its own name and members. It's free to create.

**Use an organization if you build for anyone but yourself.** You can add and remove people without
handing over your personal account, and the client can own the org from the start.
Create one at [github.com/organizations/plan](https://github.com/organizations/plan).

Upgrade an org to Team only if you want rules such as "every change needs a review" on private repos.

### Vercel needs approval in organizations

Vercel deploys your site by watching the GitHub repo through the **Vercel GitHub App**. In an
organization:

- The app must be installed **on the organization**. If you aren't an org Owner, GitHub sends your
  request to the Owners, and nothing deploys until one of them approves it. Ask the client's GitHub
  owner to approve it early.
- If the app has access to "Only select repositories", a new repo is invisible to Vercel until you add
  it. Use **Adjust GitHub App Permissions** on Vercel's import screen.
- To import an org repo into Vercel you must be an org Owner, or a Member with Write, Maintain or Admin
  access to the repo. Outside collaborators can't import.

Source: [vercel.com/docs/git/vercel-for-github](https://vercel.com/docs/git/vercel-for-github)

## Vercel

Source: [vercel.com/pricing](https://vercel.com/pricing), [vercel.com/docs/plans/pro-plan](https://vercel.com/docs/plans/pro-plan) (checked 2026-12)

| | Hobby | Pro | Enterprise |
|---|---|---|---|
| Price | $0 | $20/month, includes 1 deploying seat and $20 of usage | Custom |
| Commercial use | **Not allowed** | Allowed | Allowed |
| Extra people who deploy | Not possible | $20/month each | Custom |
| Read-only viewers | None | Unlimited and free | Custom |
| If you go over the included usage | That feature pauses, usually for 30 days | Billed as you go, with an alert at $200 | Contract |
| Team members | No | Yes | Yes |
| Free domain | No | One first-year domain on some endings (.co, .app, .studio and others) | — |

### Hobby is for personal sites only

Vercel's terms say Hobby is for "personal or non-commercial use". A business website needs **Pro**,
and that includes your own business's site, not only sites you build for clients. Hobby is fine for
trying wp2next on a demo site. wp2next warns you when a business site is set to Hobby.

There's a 14-day Pro trial. It ends early if you hit the trial's usage limits, and if you don't add a
payment method the team drops back to Hobby and its members are removed.

### Avoid surprise seats

In a Pro team, Vercel can automatically add anyone who pushes code to a connected private repo as a
paid $20/month seat. Turn this off: in the team's **Settings → Members**, set **Automatically add
private repository committers as Developers** to **Off**. An Owner then approves each new member.

Invite clients as **Viewers**. Viewer seats are free and can see and comment on previews.

## Sanity

Source: [sanity.io/pricing](https://www.sanity.io/pricing) (checked 2026-12)

| | Free | Growth | Enterprise |
|---|---|---|---|
| Price | $0 | $15/seat/month | Custom |
| Seats (people who can edit) | 20, can't add more | Up to 50 | Custom |
| Datasets | 2, public only | 2, public or private | Custom |
| Roles | 2 (Administrator, Viewer) | 5 (adds Editor, Developer, Contributor) | Custom |
| Documents | 10,000 | 25,000 | Custom |
| API CDN requests | 1M/month | 1M/month, then $1 per 250k | Custom |
| Bandwidth | 100 GB/month | 100 GB, then $0.30/GB | Custom |
| When you hit a limit | **Blocked**: the live site stops getting content until next month | Billed as you go | Contract |

### Which Sanity plan?

**Free fits most small business sites**: public pages, one to three editors, fewer than 10,000
documents. A "public" dataset is normal for a website, because the content is public anyway.

Choose **Growth** if you need any of these:

- A private dataset (for example, content that must not be readable without a login)
- Editors who can't change settings (the Editor and Contributor roles)
- No risk of the site losing content because a free limit was hit
- More than 20 editors

Things to know:

- On Growth, every user who isn't a Viewer is a paid seat.
- Downgrading from Growth to Free makes private datasets public, and upgrading again does not make them
  private. It also turns non-admins into Viewers.
- Sanity's pages don't say whether commercial use is allowed on Free. We couldn't confirm it either way.

### Sanity through the Vercel Marketplace

Since February 2026 you can also add Sanity from the Vercel Marketplace
([vercel.com/marketplace/sanity](https://vercel.com/marketplace/sanity), checked 2026-12). It offers
two setups:

- **Create a new Sanity account.** Vercel creates the Sanity account and project from your Vercel
  login, and Sanity is billed on your Vercel invoice: Free or Growth, with Enterprise through Sanity
  ([sanity.io/vercel-cms](https://www.sanity.io/vercel-cms), checked 2026-12).
- **Link an existing Sanity account.** It connects a project you already have, and billing stays
  with Sanity.

Either way it adds the project ID, the dataset and a read and a write token to the Vercel project as
environment variables ([Sanity's guide](https://www.sanity.io/docs/developer-guides/vercel-integration),
checked 2026-12).

wp2next doesn't use it, and we suggest you don't add it to a wp2next site:

- **It saves little.** wp2next still creates the Studio deploy token, the webhook secret, the CORS
  origins and the API version itself. The integration's names for the Studio's variables differ from
  the ones wp2next uses, and connecting it to a project that already has variables with the same
  names stops with an error ([Vercel CLI docs](https://vercel.com/docs/cli/integration), checked
  2026-12).
- **It puts a write token in Vercel** for every environment, and the Vercel CLI copies it to your
  computer with `vercel env pull`. wp2next keeps write tokens in your secret store instead (see
  [secrets.md](secrets.md)).
- **Removing it deletes your content.** For a project billed through Vercel, uninstalling the
  integration in Vercel deletes the Sanity project, and plan changes happen only in Vercel
  ([Sanity: projects and billing](https://www.sanity.io/docs/platform-management/projects-organizations-and-billing),
  checked 2026-12).
- **It doesn't hand over.** Integrations stay behind when a Vercel project moves to another team
  ([Vercel: transferring projects](https://vercel.com/docs/projects/transferring-projects), checked
  2026-12), and neither company documents a way to move a Vercel-billed Sanity project into a
  client's own Sanity organization or onto direct Sanity billing.

We'll look at it again as the integration changes.

## Forms: Resend, HubSpot, monday.com

Every form on the new site posts to the site's own `/api/contact` route, which sends it to the
places listed in `forms.destinations` (asked in `init` and `migrate`). Email through Resend comes first
and is the safety net: if a CRM copy fails, the lead still arrives by email. Full setup, DNS records,
key scopes and testing: [forms-and-crm.md](forms-and-crm.md).

### Resend (email, recommended)

Source: [resend.com/pricing](https://resend.com/pricing) (checked 2026-12)

| | Free | Pro | Scale |
|---|---|---|---|
| Price | $0 | $20/month | from $90/month |
| Emails | 100 a day, 3,000 a month | 50,000 a month, no daily cap | 100,000 a month and up |
| Sending domains | 3 | see pricing page | see pricing page |

**Free is enough for a contact form** on almost any small business site. Move to Pro only if the site
sends more than 100 emails on a busy day.

- **Who owns it:** the business. The client signs up at [resend.com](https://resend.com), then either
  gives you access to the account or creates the domain and key themselves while you guide them.
- **Don't install Resend through the Vercel Marketplace for a client site.** That ties the Resend
  account to whichever Vercel team installed it, and removing the integration deletes the account's
  domains and keys (checked 2026-12,
  [Resend: Vercel Marketplace](https://resend.com/docs/guides/vercel-marketplace-integration)).
- **Domain:** emails are sent from a subdomain of the business's domain (for example
  `forms@send.example.com`). Adding it means adding three DNS records (under that subdomain, copied from the Resend dashboard) where the domain is managed,
  so you need DNS access or someone who has it. The business's normal email (Google Workspace,
  Microsoft 365) is not affected.
- **Key:** a "sending access" key restricted to that one domain. It goes into your secret store as
  `RESEND_API_KEY`, never into code or chat. See [secrets.md](secrets.md).

### HubSpot (optional CRM copy)

- **Who owns it:** the business's existing HubSpot account. wp2next never creates one.
- **Credential:** a HubSpot **service key**. Since 26 October 2026 HubSpot no longer lets you create
  the older "private apps", so service keys are the way in for new setups; they are still marked
  public beta (checked 2026-12,
  [HubSpot: service keys](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys)).
  Only a super admin, or a user with "Developer tools access", can create one.
- **Scopes:** `forms`, plus `crm.objects.contacts.write` when a form should create contacts directly.
- **Billing:** a HubSpot form submission makes the person a *marketing* contact, which counts toward
  HubSpot's marketing-contact billing; writing through the CRM API makes a *non-marketing* contact.
  `migrate` asks which one each form should use (newsletter forms default to the form route).
  Source: [HubSpot: default marketing statuses](https://knowledge.hubspot.com/records/default-marketing-statuses-for-created-contacts)
  (checked 2026-12).
- **Plans:** which HubSpot plans include service keys is not stated on the pages we checked
  (UNVERIFIED, 2026-12). HubSpot publishes API limits for Free/Starter, Professional and Enterprise
  accounts ([usage guidelines](https://developers.hubspot.com/docs/developer-tooling/platform/usage-guidelines)),
  and a contact form uses a tiny fraction of them.
- **Key in the secret store:** `HUBSPOT_SK`. Form GUIDs are not secret and go in `wp2next.json`.

### monday.com (optional CRM copy)

- **Who owns it:** the business's monday.com account. Use a dedicated member user (for example
  "Website forms") that can only see the leads board, never your personal login: if that person
  leaves and the user is deactivated, the form integration stops.
- **Credential:** that user's personal API token (avatar → Developers → API token). It goes into your
  secret store as `MONDAY_API_TOKEN`. Board, group and column IDs are not secret and go in
  `wp2next.json`.
- **Plans:** free accounts have API access, limited to 200 calls a day; paid plans allow more
  (checked 2026-12, [monday.com: rate limits](https://developer.monday.com/api-reference/docs/rate-limits)).
  Which monday CRM seats include the API is not confirmed (UNVERIFIED). Guests and viewers can't use
  the API.

## Recommended setups by role

These are our recommendations, based on the plans above. They aren't official advice from GitHub,
Vercel or Sanity.

Pick the ownership model first; the accounts follow from it. Your own organization or team is only
used for maker-owned work.

### Site owner (it's your own business site)

| Service | Pick |
|---|---|
| GitHub | Your personal account is fine. A free organization in your business's name is better if a contractor or employee will ever work on the code. |
| Vercel | Your own Pro team ($20/month). |
| Sanity | Free, in your own organization |
| Forms | Resend Free in your own account; add HubSpot or monday.com only if you already use them |
| Ownership | client-owned (you are the client, so you own everything) |
| Secrets | The password manager you already use. See [secrets.md](secrets.md). |

### Freelancer (building for one client at a time)

| Service | client-owned (recommended) | maker-owned-transfer-later |
|---|---|---|
| GitHub | The client's free organization, with you as a member | Your own free organization; transfer the repo at launch |
| Vercel | The client's own Pro team, with you invited as a member | Your Pro team, with the client as a free Viewer; transfer the project at launch (the client's team needs Pro) |
| Sanity | Free, in the client's organization, with you as Administrator | Free, in your organization; transfer the project at launch |
| Resend | The client's own account (Free) | Still the client's own account. We found no documented way to move a Resend account or domain to a new owner (UNVERIFIED, 2026-12), so don't create one for them |
| HubSpot, monday.com | The client's account; the client creates the key or token, or invites you to | Same |

### Agency (many clients, a team of builders)

| Service | client-owned (recommended) | maker-owned-transfer-later, or maker-owned (you sell hosting) |
|---|---|---|
| GitHub | The client's free organization, with your builders invited as members | A free agency organization. Upgrade to Team ($4/user) only if you need required reviews on private repos |
| Vercel | The client's own Pro team, with your builders invited. The client pays Vercel directly | One agency Pro team; clients are free Viewers. Turn off automatic committer seats |
| Sanity | Free (or Growth) in the client's organization, with you as Administrator | Free per client project in your organization; Growth where a client needs editor roles or private data |
| Resend | The client's own account | The client's own account. Don't send a client's form mail through an agency Resend account: the client's domain and its DNS records would live in your account |

With client-owned, `wp2next handoff` only has to remove your access and hand over the documents. With
the other two models it also transfers the repo, the Vercel project and the Sanity project. If you
started in your own accounts by mistake, tell `handoff` so it uses the transfer steps.

## Handing a site over to the client

If you chose maker-owned-transfer-later, here's a summary of the transfer at launch. The full,
step-by-step version (in the order that avoids downtime, with Google, DNS, CMP and secrets) is in
[handoff.md](handoff.md), and `wp2next handoff` walks you through it.

**GitHub repository.** In the repo, go to **Settings → Danger Zone → Transfer**. You need admin rights
on the repo, and permission to create repos in the client's org. The org can't already have a repo with
the same name. Transferring to a personal account sends an invite that must be accepted within one day.
Issues, pull requests, the wiki, secrets, webhooks and deploy keys move with the repo, and old URLs
redirect. Afterwards, update your local copy with `git remote set-url origin <new-url>`. Moving a
private repo to a Free account removes branch protection.
Source: [docs.github.com: Transferring a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)

**Vercel project.** Project → **Settings → General → Transfer Project**. You must be an Owner of
your team and a member of the client's team, and the client's team needs a payment method. Domains,
environment variables and the Git link move; integrations (including Sanity's) do not, so re-add
them. After a GitHub transfer, check the Vercel project is still connected to the repo (checked
2026-12, see [handoff.md](handoff.md) for sources).

**Sanity project.** Sanity projects can be moved to another organization from
[sanity.io/manage](https://www.sanity.io/manage). Check that API tokens, CORS origins and the webhook
still work afterwards. Details in [handoff.md](handoff.md).

**Secrets.** Move the project's secrets into the client's secret store, then rotate (replace) any token
you created, so your old copy stops working. See [secrets.md](secrets.md).

**Forms.** Resend, HubSpot and monday.com should already be the client's accounts. At handoff the
client rotates each key or token you used (`RESEND_API_KEY`, `HUBSPOT_SK`, `MONDAY_API_TOKEN`) and
removes your access. Details in [forms-and-crm.md](forms-and-crm.md) and [handoff.md](handoff.md).

**Tracking and consent.** Google Tag Manager and Search Console have no "transfer ownership" button:
add the client as an administrator, then remove yourself. See
[tracking-and-search.md](tracking-and-search.md) and [handoff.md](handoff.md).

## Next steps

- Install and log in to the tools: [mcp-and-cli.md](mcp-and-cli.md)
- Plan the transfer: [handoff.md](handoff.md)
- Back to the [quick start](quick-start.md)

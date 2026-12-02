<!-- wp2next: Template for HANDOFF.md, the guide the client keeps. `wp2next handoff docs` fills it in
(references/commands/handoff.md → `docs`). Fill rules:
- Replace every {PLACEHOLDER}. Unknown values: write "Not set yet: ask <who>".
- Keep only the sections for this site's ownership model, marked [client-owned], [transfer] or
  [maker-owned]. Delete the markers and the sections that don't apply.
- Delete rows for services the site doesn't use (for example no CMP, no ads, no Resend).
- Never write a secret value. Key names and where they live only.
- Plain language. The reader is the business owner or an office manager, not a developer.
- Delete every wp2next comment, this one included. -->
# {DISPLAY_NAME}: website handover

This guide is for the people who run {DISPLAY_NAME}. It explains what you own, where everything
lives, how to update the site, and who to call. Keep it with your business records, and update it when
people or accounts change.

| | |
|---|---|
| Live site | https://{DOMAIN} |
| Edit content (Sanity Studio) | https://{STUDIO_HOST}.sanity.studio |
| Launched | {LAUNCH_DATE} |
| Handed over | {HANDOFF_DATE} |
| Support from {MAKER_NAME} until | {SUPPORT_UNTIL} |

## 1. What you own

Your business owns these accounts, and your people are the administrators. Nobody, including the
person who built the site, can lock you out of them.

<!-- wp2next: one row per service in use. "Your admins" = names the user gave. Cost = plan + link,
with (checked YYYY-MM). -->
| Service | What it does | Account / owner | Your admins | Plan and cost |
|---|---|---|---|---|
| Domain registrar ({REGISTRAR}) | Your web address, {DOMAIN}. **Renews {DOMAIN_RENEWAL_DATE}.** | {REGISTRAR_ACCOUNT} | {ADMINS} | {PLAN} |
| DNS ({DNS_HOST}) | Points {DOMAIN} at the website and email | {DNS_ACCOUNT} | {ADMINS} | {PLAN} |
| Vercel | Hosts the website | Team `{VERCEL_TEAM}` | {ADMINS} | Pro, {PRICE} (checked {CHECKED_MONTH}, https://vercel.com/pricing) |
| Sanity | Stores your content and runs the editing app | Organization {SANITY_ORG_NAME}, project `{SANITY_PROJECT_ID}` | {ADMINS} | {SANITY_PLAN} (checked {CHECKED_MONTH}, https://www.sanity.io/pricing) |
| GitHub | Stores the website's code and its history | `{GITHUB_OWNER}/{REPO_NAME}` | {ADMINS} | {PLAN} |
| {ANALYTICS_PROVIDER} | Visitor statistics | {ANALYTICS_ACCOUNT} | {ADMINS} | {PLAN} |
| Google Tag Manager | Loads analytics and ad tags without code changes | Container `{GTM_ID}` | {ADMINS} | Free |
| Google Search Console | How Google sees and indexes your site | `{GSC_PROPERTY}` | {ADMINS} (verified owner) | Free |
| Bing Webmaster Tools | The same for Bing | {DOMAIN} | {ADMINS} | Free |
| {CMP_PROVIDER} | Cookie and consent banner | {CMP_ACCOUNT} | {ADMINS} | {PLAN} |
| {FORMS_SERVICE} | Delivers contact-form messages | {FORMS_ACCOUNT} | {ADMINS} | {PLAN} |
| {AD_PLATFORM} | Advertising; {MAKER_NAME} has partner access only | {AD_ACCOUNT} | {ADMINS} | Pay as you go |
| {PASSWORD_MANAGER} | Keeps the site's keys and passwords | Vault "{VAULT_NAME}" | {ADMINS} | {PLAN} |

**[maker-owned]** {MAKER_NAME} owns and runs the hosting accounts (Vercel, Sanity, GitHub) under your
agreement dated {AGREEMENT_DATE}. You own: {CLIENT_OWNED_LIST}. You have this access: {CLIENT_ACCESS}.
See section 9 for what happens if you leave.

Good habits:
- Keep at least **two admins** on every account, so one person leaving never locks you out.
- Use a business email address (for example `web@{DOMAIN}`), not a personal one, as the owner.
- Never share a login. Invite each person with their own account.

## 2. Where everything lives

| Thing | Where |
|---|---|
| Pages, posts, images, menus, site settings | Sanity Studio: https://{STUDIO_HOST}.sanity.studio |
| The website code | https://github.com/{GITHUB_OWNER}/{REPO_NAME} |
| Hosting, deployments, domain settings | https://vercel.com/{VERCEL_TEAM}/{VERCEL_PROJECT} |
| Contact-form messages | {FORMS_DESTINATION} (for example the inbox `{FORMS_TO_SUMMARY}`) |
| Visitor statistics | {ANALYTICS_URL} |
| Tag Manager container | https://tagmanager.google.com (container `{GTM_ID}`) |
| Search Console | https://search.google.com/search-console (property `{GSC_PROPERTY}`) |
| Cookie banner settings | {CMP_URL} |
| Keys and passwords for the site | {PASSWORD_MANAGER}, vault "{VAULT_NAME}" (see section 7) |
| Copy of the old WordPress site | {WP_ARCHIVE_LOCATION} |
| Backups made at handover | {BACKUP_LOCATION} |
| Technical notes for developers | `CLAUDE.md` and `docs/analytics/README.md` in the code repository |

## 3. How to edit content

1. Go to https://{STUDIO_HOST}.sanity.studio and sign in with your own Sanity account. If you can't,
   ask an admin to invite you: sanity.io/manage → project → Members → Invite.
2. Pick the type on the left (Pages, Posts, Site settings …), then the item.
3. Make your change. Sanity saves drafts as you type.
4. Click **Publish**. The live site updates within a few seconds. If a change hasn't appeared after a
   minute, reload the page. Every page also refreshes on its own at least once an hour.

Tips:
- Images: upload in the image field and always fill in the **alt text**, a short description for people
  who can't see the image.
- A page's address (slug) is part of its link. Changing it breaks old links unless a developer adds a
  redirect. Ask first.
- To undo, open the item's history (the clock icon) and restore an earlier version.
- Content types you can edit: {EDITABLE_TYPES}.
- Changes that need a developer (section 4): new page layouts or block types, the header and footer
  structure, forms, tracking, redirects, and anything about how the site looks. {DEVELOPER_ONLY_EXCEPTIONS}

## 4. How changes to the site's code go live

You only need this when a developer changes the code.

- Every change pushed to the `main` branch on GitHub goes live automatically through Vercel, usually
  within a few minutes.
- Other branches get a private **preview** link first, so you can check a change before it goes live.
- **To undo a bad release:** Vercel → project → **Deployments** → choose the last good production
  deployment → its ⋯ menu → promote or roll back to it. Check the exact label in Vercel.
- Settings such as form recipients live in Vercel → project → **Settings → Environment Variables**.
  Changing one needs a redeploy (Deployments → ⋯ → Redeploy).

## 5. Contact forms

| Form | Sends to |
|---|---|
| {FORM_NAME} | {RECIPIENTS} |

Messages are delivered by {FORMS_SERVICE}. {FORMS_CHANGE_HOW}
<!-- wp2next: resend → "To change who receives them, change FORMS_TO in Vercel's environment
variables and redeploy." webhook → "To change who receives them, edit the automation in <service>." -->
The form has built-in spam protection. If messages stop arriving, check spam folders first, then call
support (section 8).

## 6. Analytics, tracking and privacy

- Visitor statistics: {ANALYTICS_PROVIDER} ({ANALYTICS_URL}).
- Tags loaded: {TAG_LIST}. They're managed in {TAG_MANAGER_OR_CODE}.
  <!-- wp2next: gtm → "Google Tag Manager, so a marketer can add or change tags without a developer.
  Test with Preview before you Publish." none → "directly in the site code; changes need a developer." -->
- Cookie banner: {CMP_PROVIDER} {CMP_NOTE}. Any new tag must respect the banner. Ask whoever adds it to
  confirm it waits for consent.
- Search: {SEARCH_ENGINES_CONNECTED} (sitemap: https://{DOMAIN}/sitemap.xml).
  <!-- wp2next: list only the engines enabled in tracking.searchConsole (google → "Google Search
  Console is connected", bing → "Bing Webmaster Tools is connected"); none → "No search console is
  connected; ask your developer to verify the site." -->
- Compliance check: {COMPLIANCE_REPORT_LINK_OR_NONE}. This is not legal advice. Have your own adviser
  review your privacy policy, cookie policy and terms.

## 7. Keys and passwords (secrets)

The website uses a few private keys, for example to let Sanity refresh pages and to send form
messages. **This document never contains their values.**

- Where they're kept: {PASSWORD_MANAGER}, {VAULT_OR_NAMESPACE}. The live copies the website uses
  are in Vercel → Settings → Environment Variables. Vercel can't display them again, so the password
  manager holds the copy you can read.
- Names: {SECRET_KEY_NAMES}.
- Last replaced (rotated): {ROTATION_DATE}. Every key the builder created was replaced at handover.
- Never send a key by email or chat. To share one, use your password manager's share feature with an
  expiry date.
- If a key may have leaked, ask a developer to replace it in both the password manager and Vercel, then
  redeploy.

## 8. Who to call

| For | Contact | Until |
|---|---|---|
| Website support (included) | {MAKER_NAME}, {MAKER_CONTACT} | {SUPPORT_UNTIL} |
| After that | {AFTER_SUPPORT_CONTACT} | |
| Domain and email | {REGISTRAR_OR_IT_CONTACT} | |
| Hosting outage | https://www.vercel-status.com | |
| Content system outage | Sanity's status page (linked at the bottom of sanity.io) | |

Support includes: {SUPPORT_SCOPE}.

If the site is down:
1. Check the Vercel and Sanity status pages above.
2. If a release just went out, roll back (section 4).
3. Check that the domain hasn't expired (registrar).
4. Call support with the time it started and what you see.

## 9. Exit plan [maker-owned]

<!-- wp2next: maker-owned only. Delete for the other models. -->
If you want to take over the hosting accounts yourself, {MAKER_NAME} will transfer the GitHub
repository, the Vercel project and the Sanity project to accounts you create, and replace every key.
The steps are in the wp2next guide `docs/guides/handoff.md` ("You own now, transfer later"). Notice period
and cost: {EXIT_TERMS}. The keys currently live in {MAKER_SECRET_STORE}: {SECRET_KEY_NAMES}.

## 10. Routine care

| When | What |
|---|---|
| Monthly | Glance at Search Console for errors. Check that form messages still arrive. |
| Every 6 months | Review who has access to each account in section 1 and remove people who've left. |
| Yearly | Renew the domain ({DOMAIN_RENEWAL_DATE}). Have a developer update the site's software (Next.js security releases) and replace the keys in section 7. |
| When staff change | Add the new person to each account; remove the old one; update this file. |

## 11. Handover record

<!-- wp2next: from wp2next.json handoff.checklist, with dates from this run. Before the support period
ends, ACCESS_REMOVED_DATE reads "Planned after <supportUntil>". -->
| Step | Done | Notes |
|---|---|---|
| Your accounts created, builder invited | {DATE} | |
| Backups made | {DATE} | {BACKUP_LOCATION} |
| Analytics, Tag Manager, Search Console, Bing: you are admin | {DATE} | |
| Ad accounts: you own them, builder has partner access | {DATE} | |
| Cookie banner and forms accounts: yours | {DATE} | |
| Sanity project moved to your organization | {DATE} | |
| GitHub repository moved to your organization | {DATE} | |
| Vercel project moved to your team, redeployed | {DATE} | |
| Domain in your registrar account | {DATE} | |
| Keys replaced and stored in your password manager | {DATE} | |
| Final checks passed (site, editing, forms, analytics, email) | {DATE} | |
| Builder's access removed | {ACCESS_REMOVED_DATE} | |
| Open items | | {OPEN_ITEMS} |

# Step 7: Go live
<!-- step: required -->

The AI tool runs three final checks, then you switch your domain to the new site; until then your
visitors still see WordPress. Usually only the two website records change, your email settings aren't
touched, and the AI tool asks before every change.

**Time:** a few hours of work over about two days, then minutes to hours for the switch to reach everyone (see [How long the switch takes](#how-long-the-switch-takes)) · **Cost:** nothing new, but keep your old WordPress hosting for about a month so you can undo the switch · **You need:** [step 6](6-run-migrate.md) done, and the login for wherever your domain's DNS is managed (or the person who has it, on hand on launch day)

## Do this

> [!WARNING]
> **Change only the two website records.** Moving your whole DNS to another company ("changing
> nameservers") stops your email unless every email record is copied over first. See
> [What actually changes](#what-actually-changes).

1. **Find out who controls your DNS.** It's usually the company where you bought the domain, your old
   web host, or Cloudflare. You told the AI tool who controls it in step 6; if that isn't you, ask
   that person to be available on launch day. To see where it is, ask the AI tool ("Who hosts the DNS
   for example.com?"), or check yourself:

<!-- os -->
**macOS**

Open the **Terminal** app and type, with your own domain:
```bash
dig NS example.com +short
```
In the Claude desktop app you can instead type it in the Code tab's prompt box with `!` in front:
`!dig NS example.com +short` (commands after `!` run in your own shell; checked 2026-12,
[Claude desktop docs](https://code.claude.com/docs/en/desktop)).

**Windows**

Open **Windows Terminal** (PowerShell) and type, with your own domain:
```powershell
Resolve-DnsName example.com -Type NS
```
In the Claude desktop app you can instead type it in the Code tab's prompt box with `!` in front:
`!Resolve-DnsName example.com -Type NS` (commands after `!` run in PowerShell on Windows; checked
2026-12, [Claude desktop docs](https://code.claude.com/docs/en/desktop)). Avoid the app's Terminal
pane for this: which shell it opens on Windows isn't documented (UNVERIFIED), and in Git Bash
`Resolve-DnsName` doesn't exist.
<!-- /os -->

   The answer names the company. `vercel-dns.com` means Vercel, `cloudflare.com` means Cloudflare;
   anything else is usually your domain company or old host. No terminal? Type your domain at
   [dns.google](https://dns.google) and choose `NS`.

2. **Save a copy of every record.** With the AI tool, export or screenshot the whole list of DNS
   records and keep it somewhere safe, away from your old host. This copy is your safety net: it's
   how you undo the switch, and how you fix your email if a record goes missing. Make it **before
   any record is added or changed**, including the Search Console TXT record (see
   [Analytics and tags](optional/analytics-and-tags.md#6-verify-your-domain-with-google-search-console):
   always add a new TXT record, never edit the one starting `v=spf1`).

3. **Turn tracking on, still hidden.** The AI tool switches on your analytics and consent banner on
   the new site's private Vercel address only. Your domain still shows WordPress. (If you use Google
   Tag Manager and WordPress uses the same container, it tells you before publishing, because that
   changes WordPress's tags too.) You approve each step.

4. **Pass the three launch checks.** The AI tool runs them with tracking on, so they test the site as
   visitors will get it:

   | Check | What it looks at | It passes when |
   |---|---|---|
   | **A. Compliance** | Privacy and cookie pages, whether trackers wait for consent, privacy signals (GPC), accessibility (WCAG 2.2 AA), consent wording on forms | No high-severity finding is open, or you accept each remaining one in writing. Not legal advice; see [Compliance scan](optional/compliance-scan.md) |
   | **B. Lighthouse** | Accessibility and SEO scores of every page, compared with your WordPress site | No page scores lower than WordPress did, or you accept each drop in writing. Speed is reported but doesn't block launch |
   | **C. SEO parity** | Every old page address, title, description, social preview, structured data, sitemap and `robots.txt`, compared with WordPress | No open blocker, or each difference is a change you approved |

The AI tool runs them for you during this phase. You can re-run them yourself any time:

<!-- tools -->
**Claude desktop**

In the Code tab, open a session on your site's project folder and type in the prompt box:
```text
/wp2next:compliance
/wp2next:seo parity all
```
**Claude Code (terminal)**
```text
/wp2next:compliance
/wp2next:seo parity all
```
**Codex**
```text
$wp2next compliance
$wp2next seo parity all
```
**Cursor**
```text
/wp2next compliance
/wp2next seo parity all
```
<!-- /tools -->

Fix what they find with the AI tool, or approve it as an intended change. Details:
[SEO and AI search](../guides/seo.md) and [Compliance](../guides/compliance.md).

5. **Two days before launch: shorten the wait.** Each DNS record has a "TTL", the time other
   computers may remember it. The person who controls DNS lowers it on the two website records to
   60 seconds. Some providers don't allow 60; use their lowest, and then the switch and any undo take
   up to that long. The two days are there so the old, longer TTL runs out everywhere first; after
   that the switch, and an undo if you need one, reaches everyone in minutes instead of hours.
   Nothing visible changes yet.

6. **Let search engines in and add your domain.** The AI tool makes the new site visible to search
   engines and adds your domain to the Vercel project. You approve it. Vercel then shows the exact
   records to use. Always copy them from there: they can differ between projects (checked 2026-12,
   [Vercel](https://vercel.com/docs/domains/set-up-custom-domain)).

7. **Switch the two website records** (launch day, at a quiet time). Stop editing WordPress from now
   on. You, or whoever controls DNS, change:
   - the record for your bare domain (`example.com`, often shown as `@`): an **A** record, to the
     address Vercel shows;
   - the record for `www`: a **CNAME** record, to the name Vercel shows. Copy it exactly, including a
     dot at the end if there is one.

   Give both the same short TTL as in step 5 (60 seconds, or the lowest the provider allows): new
   records often get the provider's default, which can be an hour or more. Remove any other A or
   AAAA records on those two names. If your DNS is on Cloudflare, set both records to **DNS only**
   (gray cloud). Leave every other record alone. The AI tool tells you the
   exact values and checks them with you. Full details for whoever does it:
   [DNS cutover](../guides/dns-cutover.md).

8. **Wait for the padlock.** Vercel creates your site's security certificate (the padlock) by itself,
   usually within a few minutes of the records being right (checked 2026-12,
   [Vercel](https://vercel.com/docs/domains/working-with-ssl)). For those few minutes a visitor
   could see a warning, which is why you switch at a quiet time. Some people keep seeing the old
   site for a while until their computer's memory of the old record expires. That's normal, and it's
   why WordPress stays running.

9. **Check after launch.** The AI tool checks that every old page address answers or redirects once
   to its new URL, runs the compliance scan and Lighthouse again on your real domain, submits your
   sitemap to Search Console, and asks you to:
   - open the live site, accept the cookie banner (if there is one) and send one test form message,
     so you can see the visit and the lead arrive in your analytics;
   - **send an email to your business address from a personal one (Gmail, for example), and reply
     to it**, so you know email works both ways.

   To check the records yourself:

<!-- os -->
**macOS**

In the **Terminal** app (or in the Claude app's prompt box, one line at a time with `!` in front),
with your own domain:
```bash
dig A example.com +short          # should show the address Vercel gave you
dig MX example.com +short         # your email records: the same as in your saved copy
curl -IL https://example.com      # the last response should say 200
```
**Windows**

In **Windows Terminal** (PowerShell), or in the Claude app's prompt box one line at a time with `!`
in front (for example `!Resolve-DnsName example.com -Type A`), with your own domain:
```powershell
Resolve-DnsName example.com -Type A     # should show the address Vercel gave you
Resolve-DnsName example.com -Type MX    # your email records: the same as in your saved copy
curl.exe -IL https://example.com        # the last response should say 200
```
<!-- /os -->

   Or ask the AI tool: "Check that example.com points at Vercel and that my email records haven't
   changed."

10. **Come back after a few days** (Search Console data takes days to appear). Check Search
    Console's Pages and Sitemaps reports, and Bing if you chose it. Run the after-launch checkup (`seo audit`) a few days in, then monthly or after big
    content changes.

<!-- tools -->
**Claude desktop**

In the Code tab, open a session on your site's project folder and type:
```text
/wp2next:seo audit
```
**Claude Code (terminal)**
```text
/wp2next:seo audit
```
**Codex**
```text
$wp2next seo audit
```
**Cursor**
```text
/wp2next seo audit
```
<!-- /tools -->

11. **About a week later,** if all is well, the person who controls DNS puts the TTL back to what it
    was (often 3600 seconds, one hour).

12. **After about a month, cancel the old hosting** (see [below](#when-to-cancel-your-old-hosting)).

13. **Decide on the two last offers.**
    - **Handover notes.** If someone built the site for you, they run `handoff`: it moves anything
      still in their accounts to yours, replaces the keys they created, writes `HANDOFF.md` (your
      guide to the site) and removes their access. If you did it yourself and own every account, it's
      short: you can just have it write `HANDOFF.md`. See [Handing a site over](../guides/handoff.md).
    - **Count your migration.** Once, the AI tool asks whether to add your finished move to wp2next's
      public counter: anonymously (no domain, names or IDs), listed in the showcase (only with the
      site owner's permission), or not at all. You see the exact text before anything is sent, and
      "no" means nothing is sent. See [Count your migration](optional/count-your-migration.md).

To start the handover notes (`handoff`) yourself:

<!-- tools -->
**Claude desktop**

In the Code tab, open a session on your site's project folder and type:
```text
/wp2next:handoff
```
**Claude Code (terminal)**
```text
/wp2next:handoff
```
**Codex**
```text
$wp2next handoff
```
**Cursor**
```text
/wp2next handoff
```
<!-- /tools -->

## What actually changes

Your domain has a list of settings called DNS records. Think of them as signposts. One signpost says
where your website lives; others say where your email goes, and some prove to Google and other
services that the domain is yours.

Going live changes **only the website signposts**, so they point at Vercel instead of your old host.
Everything else stays exactly as it is. You don't move your domain to another company, and you don't
touch your email settings.

> [!WARNING]
> **Your email keeps working as long as its records are left alone.** Before anything changes, you and
> the AI tool save a copy of every record. The recommended way to switch only edits the two website
> records, so your email records (MX, SPF, DKIM, DMARC) aren't touched at all. If someone suggests
> moving your whole DNS to Vercel or another provider ("changing nameservers"), every email record has
> to be copied over **first**, or your email stops. When in doubt, choose the two-record switch.

### How long the switch takes

The work is a few minutes two days before launch, then the checks and the switch on launch day.
After the switch, allow from a few minutes to a few hours for it to reach everyone (up to 48 hours if
the DNS provider itself changes), and a few days for Search Console data (checked 2026-12,
[DNS cutover](../guides/dns-cutover.md), [Tracking and search](../guides/tracking-and-search.md)).

## If you need to undo the switch

You can. Because WordPress is still running and you saved every record:

- **Something is wrong with the new site** (a page broke after a change): don't touch DNS. Ask the AI
  tool to roll back to the previous version on Vercel; that takes effect straight away.
- **You need WordPress back:** the person who controls DNS restores every record that was changed
  or deleted on your bare domain and `www` (A, AAAA and CNAME) from your saved copy, and removes the
  new ones. Most visitors are back on WordPress within the TTL set on the new records (step 7), so
  within minutes if that was 60 seconds.
- **If WordPress and the new site share a Tag Manager container,** re-publish the previous container
  version, or WordPress keeps the new site's tags (Versions → the pre-launch version → Publish; path
  UNVERIFIED, check in the UI).
- If you moved your whole DNS provider instead (changing nameservers), switching back can take up to
  48 hours. Another reason to prefer the two-record switch.

## When to cancel your old hosting

Not straight away. Keep it for about a month (at least 2–4 weeks) after the switch, so you can undo
it. Before you cancel:

- **Check what else that company does for you.** If your old host is also where you bought the
  domain, where your DNS lives, or your email provider, canceling the hosting could take those with
  it. Move them first, one at a time, and only then cancel. Moving your DNS away from the old host is
  a nameserver change, the kind most likely to break email: follow
  [DNS cutover → When to cancel the old hosting](../guides/dns-cutover.md#14-when-to-cancel-the-old-hosting).
- **Check nothing else still runs there**, such as a shop or a second site on a subdomain.
- **Take a final backup**: your WordPress files and database (the Local copy from step 4 is a good
  start), the uploads folder, and your saved DNS records. Keep it somewhere other than the old host
  for at least 6–12 months.

Moving your domain to a different domain company is a separate job. Don't do it at the same time as
going live; if you want it, do it weeks later. It can be blocked for 60 days after you bought or last
moved the domain (checked 2026-12, [Vercel](https://vercel.com/docs/domains/troubleshooting)).

## You'll know it worked when

- Your domain shows the new site, with the padlock (HTTPS), with and without `www`.
- Old addresses from Google results open the right page, not an error or the home page.
- Email works both ways, and a test form message arrives.
- Your analytics shows your own visit in its real-time view.
- `status` shows all 12 phases done.

## If something goes wrong

- **Email stopped after the DNS change.** A mail record was lost, almost always because the whole
  DNS was moved. Put the missing records back from your saved copy. See
  [DNS cutover → Protect email](../guides/dns-cutover.md#3-protect-email).
- **Form messages stopped.** The sending records for your form email (Resend) were lost in the move.
  Put them back from your saved copy or the Resend dashboard.
- **The site doesn't show yet, or some people still see WordPress.** DNS changes take time to reach
  everyone. Wait, then check again. If it's still wrong after a few hours, ask the AI tool to check
  the records.
- **A security warning instead of the padlock, for more than an hour.** Ask the AI tool to check the
  domain in Vercel. Common causes: Cloudflare's orange cloud still on, or an old record left behind.
  See [DNS cutover → Common problems](../guides/dns-cutover.md#common-problems).
- **A check won't pass and you think it's wrong.** Ask the AI tool to explain the finding. You can
  accept a finding in writing, and it's recorded with the date.
- **Analytics shows nothing.** Turn off ad blockers and accept the cookie banner, then try again. See
  [Troubleshooting → Tracking and search](../guides/troubleshooting.md#tracking-and-search).
- More: [If it stops](if-it-stops.md), [Troubleshooting](../guides/troubleshooting.md).

**Next:** you're live. Optional extras you might want now: [Optional extras](optional/README.md).

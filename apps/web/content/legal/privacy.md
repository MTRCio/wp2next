# Privacy policy

Effective date: December 1, 2026

> **In short:** The Site uses Google Analytics to understand how it is used. In the EU/EEA, the UK and Switzerland, it loads only if you accept. Elsewhere, it is on unless you turn it off through "Cookie settings" in the footer or your browser sends a Global Privacy Control signal. The Site runs no advertising trackers. Your choices on the Site stay in your own browser. Our hosting provider keeps standard server logs. The wp2next software sends nothing to us unless you choose to send a "migration completed" report, which does not include your name, domain, or client data unless you also ask to be listed as a showcase. We do not sell your personal information.

## 1. Who we are and what this policy covers

This policy is published by MTRC LLC ("MTRC," "we," "us"), a Florida limited liability company. It explains what information we collect through https://wp2next.mtrc.io (the "Site"), through the optional report feature of the wp2next software (the "Software"), and when you email us or follow links to GitHub.

The Software runs on your own computer, inside your own AI coding tool, and works with your own accounts (for example GitHub, Vercel, Sanity, Resend, your domain or DNS provider, your WordPress host, and your AI tool vendor). What those vendors collect is covered by their own privacy policies, not this one. MTRC does not receive your site content, client data, account credentials, or AI conversations. The only exception is the optional showcase details (a display name and domain) described in section 5, which are sent only if you choose to be listed.

This policy is a notice of our practices.

## 2. What we collect, why, and how long

| What | Where it comes from | Why | How long |
|---|---|---|---|
| Your chosen AI tool, computer system (OS), and which "Move my site" steps you marked done | Stored in your browser's localStorage, on your device only | To remember your choices on the Site | Until you click "Reset progress" or clear site data. Never sent to MTRC. |
| Your analytics choice (accept or reject), the date you made it, and whether your browser was sending Global Privacy Control at the time | Stored in your browser's localStorage, on your device only, when you click a button in the analytics banner | To remember your analytics choice | Until you change it or clear site data. Never sent to MTRC. |
| Your country, as estimated by Vercel from your IP address | Read by the Site on your visit, if you have not made an analytics choice yet | To decide whether to ask for your consent before analytics loads (see section 6) | Not stored by the Site. Vercel's server logs still apply. |
| Pages you visit, how you arrived, your browser and device type, your approximate location, and the Site events listed in section 6, linked to a random identifier in the `_ga` cookies (set for wp2next.mtrc.io only) | Google Analytics, when analytics is on for you (see section 6) | To understand how the Site is used and improve it | 14 months |
| IP address, user agent, requested URL, time of request | Server logs kept by Vercel, our hosting provider | To deliver and protect the Site | As set by Vercel's log retention |
| Migration report (see section 5) | Sent by the Software only if you opt in | To count completed migrations | As long as the counter runs (reports contain no personal information) |
| Salted, one-way hash of the sender's IP address combined with the day | Computed by the report endpoint. The report endpoint does not store the IP address (Vercel's server logs still apply). | To prevent duplicate or abusive report submissions | 24 hours |
| Optional showcase details: display name and domain | Sent only if you choose to be listed | Manual review for a possible showcase listing | Until you ask us to remove it |
| Anything you put in an email to us | You | To reply to you | 2 years |

localStorage is a storage feature built into your browser. Unlike a cookie, it is not sent to our servers with your requests.

## 3. Tracking services

**Active today: Google Analytics 4, loaded through Google Tag Manager.** Section 6 explains when it loads, the cookies it sets, and how to turn it off. The Site loads no advertising trackers.

**Hosting.** Vercel hosts the Site and processes standard request data in its server logs, as described in section 2, under Vercel's own privacy policy.

**What the Software sends.** The Software sends MTRC only the optional report described in section 5, and only if you opt in. It sends nothing else to MTRC.

**Search Console.** We use Google Search Console, a tool for site owners that reports on Google search data. Search Console does not add any tracking code or cookies to the Site.

**Vendors involved:**

- Vercel: hosting and server logs.
- GitHub: hosts the wp2next repository, issues, and discussions.
- Microsoft 365: receives email you send us.
- Google: Google Analytics 4 and Google Tag Manager, when analytics is on for you (see section 6), and Search Console as described above.

## 4. How we protect information

We keep the information we collect to a minimum and take reasonable steps to protect it. No website, server, or internet transmission is completely secure, so we cannot guarantee the security of information you send us.

## 5. The optional migration report

When a migration finishes, the Software can ask whether you want to send a report to the Site's `/api/report` endpoint. The report is designed not to identify you. It sends nothing unless you say yes. The report contains only:

- schema version
- a random report ID
- wp2next version
- migration mode
- source builder type
- a page-count range (for example, 11–50 pages)
- AI tool family
- month

It does not contain your domain, names, or client data.

To prevent duplicate or abusive submissions, the report endpoint computes a salted, one-way hash of the sender's IP address combined with the day, and stores only that hash. The endpoint does not store the IP address. Like any request to the Site, the report request still appears in Vercel's standard server logs (see section 2).

**Showcase (optional).** If you choose to be listed as a showcase and confirm that you have your client's permission, the report also includes a display name and domain. A report with showcase details is not anonymous. These details are stored for manual review and are never published automatically.

The public completed-migration count also includes public GitHub issues labeled `migration-completed`.

## 6. Analytics

- Google Analytics 4 is loaded through Google Tag Manager, in its own Google Analytics property, separate from MTRC's other properties. Its cookies are set for wp2next.mtrc.io only, so the identifier in them is not shared with MTRC's other websites.
- If you are in the European Union, the European Economic Area, the United Kingdom, or Switzerland, nothing from Google Analytics or Google Tag Manager loads until you agree through the consent banner. If you do not agree, it does not load. If we cannot tell where you are, we treat you the same way.
- Everywhere else, analytics is on by default. You can turn it off at any time through the "Cookie settings" link in the Site footer.
- With analytics on, Google Analytics sets cookies such as `_ga` and `_ga_<ID>` to measure visits and how pages are used. These cookies hold a random identifier, not your name or email address. Google Analytics keeps user-level and event-level data for 14 months.
- Besides page views, the Site reports three events to Google Analytics: copying the install command on the home page, following a link to GitHub, and opening step 1 of "Move my site."
- Google signals and ads personalization are turned off for this property. We do not use analytics data for advertising.
- Your analytics choice is stored in your browser's localStorage, not in a cookie (see section 2).
- You can change your choice at any time through the "Cookie settings" link in the Site footer, and you can also use Google's browser opt-out add-on. If you turn analytics off after it has loaded, the Site stops sending data to Google right away and deletes the Google Analytics cookies it set.
- Google processes this data under Google's own privacy policy.
- We honor Global Privacy Control (GPC) signals as an opt-out. If your browser sends GPC, analytics stays off unless you turn it on yourself through "Cookie settings," and the Site footer shows whether the signal was honored.

## 7. GitHub and email

Links to the repository, issues, and discussions take you to GitHub, which has its own privacy policy. Anything you post on GitHub is public.

If you email us, we receive what you send, such as your email address and message, and use it to reply.

## 8. Sale and sharing of personal information

We do not sell personal information. We do not share personal information for cross-context behavioral advertising. We honor Global Privacy Control signals as an opt-out of analytics, as described in section 6.

**Do Not Track.** The Site does not respond to browser "Do Not Track" signals, because there is no common standard for them. We honor Global Privacy Control instead, as described in section 6.

## 9. Children

The Site is not directed to children under 13, and we do not knowingly collect personal information from them. If you believe a child has sent us personal information, contact us at legal@mtrc.io and we will take steps to delete it.

## 10. International visitors

MTRC is based in the United States. Vercel serves the Site from a global network, so request data may be processed in the United States and other countries.

## 11. Your choices and requests

- Clear what the Site stores in your browser by clicking "Reset progress" or clearing site data.
- Turn analytics on or off at any time through the "Cookie settings" link in the Site footer.
- You can choose not to send the migration report. Nothing is sent unless you say yes.
- To withdraw a showcase request, email legal@mtrc.io with the display name and domain you sent.
- To ask about, access, or delete information we hold about you, email legal@mtrc.io. We may need to confirm your request before acting on it. We cannot identify you from a report without showcase details.

We will respond within 45 days. You may use an authorized agent; we may ask for proof that the agent has your permission. We will not treat you differently for making a privacy request.

## 12. Third-party services

The Site links to, and the Software works with, services MTRC does not control. Their privacy practices are their own. MTRC is not responsible for how those services collect, use, or protect your information. Please read their policies before you use them.

## 13. Changes to this policy

We may update this policy. When we do, we will change the effective date at the top. If a change materially affects how we use information, such as turning on analytics, we will post a notice on the Site before the change takes effect.

## 14. Contact

MTRC LLC
legal@mtrc.io

# Compliance checklist (manual items, state-law table, industry triggers)

Used by `wp2next compliance` (`references/commands/compliance.md`). The automated part lives in
`scripts/compliance-scan.mjs`; this file is the part a person has to answer or check.

**Not legal advice.** This is a gap checklist for builders. It flags things to ask about and fix; it
never decides whether a business is "compliant". Facts below were checked 2026-12. Rows marked
**UNVERIFIED** come from secondary sources or background knowledge: say so when you quote them, and
never present them as settled law.

Detection key: **A** = the scan finds it · **A+H** = the scan finds it, a person confirms ·
**H** = a person (or a lawyer) has to answer.

---

## 1. Questions to ask first (they decide which rules apply)

Record the answers in `wp2next.json` (`compliance.regions`, `compliance.industry`) and in the
project CLAUDE.md "Compliance notes". Never guess them.

| Question | Why it matters | Config |
|---|---|---|
| Where are visitors and customers? US only, EU/EEA, UK, Switzerland, Canada, other | EU/UK/CH need opt-in consent before non-essential cookies; Canada (CASL) needs opt-in for marketing email | `compliance.regions`: `us`, `us-<state>` (e.g. `us-ca`), `eu-uk` (EEA, UK, Switzerland), `canada`, `other` |
| Industry | Sector rules (health, legal, finance, real estate, age-restricted, education, nonprofit, kids) | `compliance.industry` (§8 values, or `["none"]`) |
| Annual revenue, and how many people's data the site collects per year | US state privacy laws switch on at revenue or volume thresholds (§3) | none (CLAUDE.md note only) |
| Does the site run ad pixels, and does the business "sell or share" data? | Ad pixels count as "sharing" under CCPA; triggers the opt-out link and GPC | none |
| Are phone numbers from forms used for marketing calls or texts? | TCPA written consent, 10DLC wording | none |
| Do form emails go onto a marketing list, and which tool sends the emails? | CAN-SPAM (US), CASL (Canada), GDPR/PECR (EU/UK) | none |
| Is the client a state or local government body? An EU business with 10+ staff or over €2M turnover selling to consumers? | DOJ Title II rule; European Accessibility Act | none |
| Where do form submissions go, who reads them, how long are they kept? | Privacy policy accuracy; data minimization | none |

---

## 2. Privacy and consent

| Check | Applies when | Detection |
|---|---|---|
| Privacy policy exists, linked in the footer of every page and next to every form | Always. CalOPPA requires a conspicuous policy for commercial sites collecting personal data from California residents (citation **UNVERIFIED**) | A |
| Policy names every tracker and vendor that actually loads | Always | A+H (scan diffs the tracker inventory against the policy text) |
| Cookie policy or declaration, plus a "Cookie settings" link that reopens the banner | EU/UK/CH audience; good practice everywhere | A (presence), H (accuracy) |
| No non-essential cookies or tracking requests before consent | EU/UK/CH visitors | A (fresh browser, German locale, cookie jar read before any click) |
| Google Consent Mode v2 default set before any Google tag, with all four parameters (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`) | Google Ads or GA4 with EEA/UK/CH traffic | A (dataLayer order) |
| Banner choices are honored: Accept, Reject and Settings each change which tags fire | Any site with a banner | H (Tag Assistant or the network tab) |
| "Do Not Sell or Share My Personal Information" link, or "Your Privacy Choices" with the icon ([11 CCR §7015](https://www.law.cornell.edu/regulations/california/11-CCR-7015)) | Business covered by CCPA that sells or shares data; ad pixels count as sharing | A (link text), H (is the business covered?) |
| Global Privacy Control honored: ad pixels stop when the browser sends `Sec-GPC: 1` / `navigator.globalPrivacyControl` | Covered businesses in the states marked GPC = Yes in §3. California also requires showing whether the signal was honored, since 1 Jan 2026 | A (scan reloads with GPC on and compares) |
| Business identity and contact details (name, address, email or phone) | EU/UK sites (Impressum-style rules, **UNVERIFIED**), e-commerce, and the CAN-SPAM postal address | A+H |
| Consumer request process (access, delete, correct, opt out) works and is described | Covered by a US state law, or GDPR | H |

**CMP migration.** WordPress-only consent plugins stop working at cutover: Complianz, Cookie Notice,
GDPR Cookie Compliance (Moove), Real Cookie Banner, Borlabs Cookie and Site Kit's consent API
(each one's WP-only status **UNVERIFIED** except Complianz). Before cutover: export the policy text into
Sanity, export consent records if the client needs proof of consent, and pick a SaaS CMP
(`tracking.cmp.provider`). Visitors will see the banner again after cutover because the consent
cookie name changes. Tell the client this is expected. CMP signatures the scan uses are
**UNVERIFIED**; confirm the detected provider and ID with the client.

Google-certified CMPs (Termly, CookieYes, Cookiebot, Usercentrics, OneTrust, Osano, iubenda, Enzuzo,
Complianz) are required for personalized AdSense/Ad Manager/AdMob ads in the EEA, UK and Switzerland.
A site running only GA4 and a Google Ads conversion tag still needs Consent Mode v2 signals
([Google CMP list](https://support.google.com/admanager/answer/13554116), checked 2026-12).

---

## 3. US comprehensive state privacy laws

Most small businesses fall **below** these thresholds; Texas and Nebraska have no volume threshold
but exempt SBA-defined small businesses. Thresholds count consumers in that state per year unless
noted. Source: [Enzuzo state-law tracker (Sep 2026)](https://www.enzuzo.com/blog/us-state-privacy-laws),
cross-checked against [MultiState (Oct 2026)](https://www.multistate.us/insider/2026/10/28/twenty-four-states-now-have-comprehensive-consumer-privacy-laws).
These are secondary sources: verify each threshold against the statute before telling a client
they are in or out. Checked 2026-12.

| State | Effective | Main threshold (or smaller count + share of revenue from selling data) | Honor GPC | Status |
|---|---|---|---|---|
| California (CCPA/CPRA) | 2020 / 2023 | Revenue over $26.625M, or 100k consumers bought/sold/shared, or 50%+ of revenue from selling/sharing | Yes | |
| Virginia | 2023-01-01 | 100k; or 25k + over 50% | No | |
| Colorado | 2023-07-01 | 100k; or 25k + any sale revenue | Yes | |
| Connecticut | 2023-07-01 | 35k; from 2026-07-01 also any sensitive-data processing or sale | Yes | |
| Utah | 2023-12-31 | $25M revenue **and** 100k; or 25k + over 50% | No | |
| Texas | 2024-07-01 | No threshold; SBA small businesses exempt (still need consent to sell sensitive data) | Yes | |
| Oregon | 2024-07-01 | 100k; or 25k + 25% | Yes (2026) | |
| Florida | 2024-07-01 | Only $1B+ big-tech companies | No | |
| Montana | 2024-10-01 | 25k; or 15k + 25% | Yes | |
| Delaware | 2025-01-01 | 35k; or 10k + 20% | Yes | **UNVERIFIED**: an Oct 2026 report says the thresholds were lowered (10k / 5k) |
| Iowa | 2025-01-01 | 100k; or 25k + 50% | No | |
| Nebraska | 2025-01-01 | No threshold; SBA small businesses exempt | Yes | |
| New Hampshire | 2025-01-01 | 35k; or 10k + 25% | Yes | |
| New Jersey | 2025-01-15 | 100k; or 25k + any sale revenue | Yes | |
| Tennessee | 2025-07-01 | $25M revenue **and** 175k | No | |
| Minnesota | 2025-07-31 | 100k; or 25k + 25% | Yes | |
| Maryland | 2025-10-01 | 35k; or 10k + 20% | Yes | |
| Indiana | 2026-01-01 | 100k; or 25k + 50% | No | |
| Kentucky | 2026-01-01 | 100k; or 25k + 50% | No | |
| Rhode Island | 2026-01-01 | 35k; or 10k + 20% | No | |
| Louisiana | 2027-01-01 ([Hunton](https://www.hunton.com/privacy-and-cybersecurity-law-blog/louisiana-enacts-comprehensive-consumer-privacy-law)) | **UNVERIFIED** | **UNVERIFIED** | **UNVERIFIED** thresholds and GPC |
| Oklahoma | 2027-01-01 | 100k; or 25k + 50% | No | |
| Alabama | 2027-05-01 | 25k; under 500 employees exempt unless selling data | Yes | |
| Vermont | 2028-01-01 ([NatLawReview](https://natlawreview.com/article/green-mountain-state-joins-state-privacy-effective-2028?amp)) | 35k; or 3k sensitive / 3k sold | **UNVERIFIED** | **UNVERIFIED** GPC |

Health-data laws with **no threshold** (ask separately when the site touches health):
Washington My Health My Data Act, which lets consumers sue directly (still in force unchanged:
**UNVERIFIED**), and Nevada SB 370.

---

## 4. Terms and notices

| Check | Applies | Detection |
|---|---|---|
| Terms of Use page | No general legal requirement; effectively needed for e-commerce, user content or arbitration clauses | A (presence), H (content) |
| Copyright notice with the current year | Good practice | A |
| Accessibility statement: target level, known issues, contact for reporting barriers, date | Good practice; effectively required for EU services under the EAA | A (presence), H (content) |

---

## 5. Accessibility

Legal status (checked 2026-12):
- **ADA Title III (private businesses, US):** no DOJ web regulation for private businesses; courts
  are split. Treat WCAG 2.2 AA conformance as the defense. (Case-law details and lawsuit volumes:
  **UNVERIFIED**.)
- **DOJ Title II rule (state and local government, WCAG 2.1 AA):** compliance dates pushed back by an
  interim final rule of 20 Apr 2026 to about April 2027 (populations of 50k+) and April 2028 (smaller
  entities and special districts) ([Federal Register](https://www.federalregister.gov/documents/2026/04/20/2026-07663/extension-of-compliance-dates-for-nondiscrimination-on-the-basis-of-disability-accessibility-of-web)).
  The exact day (24 vs 26 April) is **UNVERIFIED**. Only matters for public-entity clients.
- **European Accessibility Act:** applies since 28 Jun 2025 to consumer e-commerce and other listed
  services in the EU. Service microenterprises (under 10 staff and up to €2M turnover or balance
  sheet) are exempt ([CCPC guidance](https://www.ccpc.ie/business/enforcement/accessibility/european-accessibility-act-guidelines-for-microenterprises/)).
  The standard is EN 301 549, which tracks WCAG 2.1 AA (**UNVERIFIED**).
- wp2next targets **WCAG 2.2 AA** (`quality.wcag`), a superset of 2.1 AA.

Automated: axe-core via Playwright with tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`. It only
sees the page as loaded (banner open, menus closed). Automated tools catch only part of WCAG (a
commonly quoted 30–40% of success criteria, **UNVERIFIED**). The rest is manual:

- [ ] Keyboard only: menus, consent banner, modals, forms. No traps, logical order, skip link.
- [ ] Visible focus indicator; focus not hidden behind a sticky header (2.4.11); focus returns after a modal closes.
- [ ] Screen reader pass (VoiceOver and NVDA): landmarks, heading outline, link purpose, alt text that means something, form errors announced.
- [ ] Captions and transcripts for video and audio; audio description where needed.
- [ ] Contrast on images, gradients and hover/focus states (axe often cannot compute these).
- [ ] Forms: visible labels, error identification and suggestions, no redundant entry, accessible authentication with no puzzle (3.3.7, 3.3.8). reCAPTCHA v2 image challenges fail this.
- [ ] `prefers-reduced-motion` respected; nothing autoplays over 5 seconds without a pause control.
- [ ] Targets at least 24×24 px (2.5.8); a non-drag alternative for dragging (2.5.7).
- [ ] Content reflows at 320 px wide and at 200% text zoom.
- [ ] Accessibility statement published and accurate.

`wp2next audit` (impeccable) covers the design-side accessibility review; `compliance` covers the
legal-risk side. Run both before launch.

---

## 6. Forms and marketing

| Check | Applies | Detection |
|---|---|---|
| **CAN-SPAM**: honest headers and subject, physical postal address, working unsubscribe honored within 10 business days (wording **UNVERIFIED**) | Any commercial email. US law is opt-**out**; Canada (CASL) and EU/UK (GDPR/PECR) need opt-**in** | A (sign-up forms: separate, unchecked consent box), H (the emails themselves) |
| **TCPA**: prior express **written** consent for autodialed or prerecorded marketing calls and texts | Forms that collect a phone number used for marketing | A+H (tel field → consent wording, unchecked box) |
| FCC one-to-one consent rule | **Vacated** (11th Cir., *IMC v. FCC*, 24 Jan 2025) and formally removed ([Goodwin](https://www.goodwinlaw.com/en/insights/blogs/2025/09/the-fcc-issues-final-rule-formally-eliminating-the-one-to-one-consent-requirement)). The "revoke-all" opt-out rule is waived until 31 Jan 2027 ([Troutman](https://www.troutman.com/insights/fcc-revises-tcpa-revocation-of-consent-rules-that-were-set-to-go-into-effect-in-january/)). State "mini-TCPA" laws (FL, OK, MD) **UNVERIFIED** | H |
| **SMS 10DLC** opt-in wording on the form: program name, message frequency, "Msg & data rates may apply", STOP/HELP, privacy and terms links (exact carrier wording **UNVERIFIED**) | Business texting over US long codes | A (text next to phone fields) |
| reCAPTCHA / Turnstile / hCaptcha disclosure. reCAPTCHA: visible badge, or the text "This site is protected by reCAPTCHA and the Google Privacy Policy and Terms of Service apply" (wording **UNVERIFIED**). Name the service in the privacy policy | When used | A |
| Privacy link and a one-line purpose statement next to every form | Always (notice at collection) | A |
| Where submissions go, who can read them, retention, encryption; no personal data in a public Sanity dataset | Always | H |

---

## 7. Security hygiene

All automated, on the preview or production URL (skipped on `localhost` / `.local`):
- HTTPS only; `http://` redirects to `https://`; HSTS `max-age` at least one year. Vercel defaults:
  **UNVERIFIED**, check the headers.
- Headers from `next.config` `headers()`: `Content-Security-Policy` (allowing the CMP, GTM and
  analytics hosts; start in Report-Only), `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and
  `frame-ancestors` or `X-Frame-Options`.
- No mixed content (`http:` requests on an HTTPS page; usually hardcoded WP content links).
- First-party cookies `Secure`, session cookies `HttpOnly`, `SameSite` set.
- Third-party script inventory: host, purpose, consent-gated or not, named in the policy.

---

## 8. Industry triggers (`compliance.industry`)

Values match `scripts/config.py`. `["none"]` = asked, nothing applies; `[]` = not asked yet. Ask when
a value is set, or when the site's content suggests one that isn't. All are **H**; the scan only adds
the industry items to the report's manual checklist, plus the health-page pixel check.

| Value | Ask about |
|---|---|
| `health` | HIPAA and a BAA with every vendor that sees patient data; no ad pixels or session replay on appointment, patient-portal or condition pages (the scan flags these paths). The HHS tracking bulletin's theory for unauthenticated pages was vacated in *AHA v. Becerra* (N.D. Tex., 20 Jun 2024) and HHS dropped its appeal ([MoFo](https://mofo.com/resources/insights/240930-a-mofo-privacy-minute-q-a-hhs-withdraws)); authenticated pages, appointment and symptom forms are still a risk, plus the FTC Health Breach Notification Rule and WA/NV health-data laws. Activity in 2025–2026 **UNVERIFIED** |
| `legal` | State bar advertising rules (ABA Model Rules 7.1–7.3); "Attorney Advertising" label where required (e.g. New York); contact forms say no attorney-client relationship is formed |
| `finance` | GLBA privacy notice and FTC Safeguards Rule; Equal Housing Lender logo and NMLS ID (SAFE Act) for lenders; Reg Z / Reg DD trigger-term disclosures in ads |
| `real-estate` | Equal Housing Opportunity logo or slogan (HUD guidance; 24 CFR 109/110 cite **UNVERIFIED**); broker license number and state brokerage disclosures (e.g. Texas IABS); MLS/IDX attribution |
| `alcohol-cannabis` (incl. vape) | Age gate (21+): alcohol by industry code, cannabis by state law; state shipping and advertising limits |
| `education` | FERPA; Section 504 for federally funded schools; COPPA for K-12 |
| `nonprofit` | State charitable-solicitation disclosures on donation pages; 501(c)(3) deductibility wording; donor privacy |
| `kids` | COPPA: child-directed site, or actual knowledge of under-13 users. Amended FTC rule compliance date about 22 Apr 2026 (**UNVERIFIED**) |

---

## 9. Severity and the pre-launch gate

- **High:** a tracker fires without consent where consent is required; GPC ignored where it must be
  honored; a form lacks needed TCPA consent; a critical axe violation; tracking on health pages.
- **Medium:** a required link missing; the policy doesn't match the trackers; security headers
  missing; serious axe violations.
- **Low / info:** good practice (terms, copyright year, accessibility statement) and scan limits.

`needs-human` findings depend on business facts. A high `needs-human` finding is closed either by a fix
or by a written decision from the client (e.g. "not covered by CCPA: revenue under threshold, under
100k consumers", with who decided and the date) in the project CLAUDE.md "Compliance notes". The
pre-launch gate (phase 10/12) passes when every high finding is fixed or has such a decision. The
gate says "no open high findings", never "compliant".

---

## 10. Disclaimer (put in every report and summary)

> This report is generated by an automated scan plus a general checklist. It is provided for
> informational purposes only and is **not legal advice**. It does not establish an attorney-client
> relationship. Laws differ by jurisdiction, change often, and depend on facts about your business
> that this tool cannot verify, such as revenue, data volumes, audience and industry. Automated scans
> cannot detect every compliance or accessibility issue. Consult a qualified attorney before relying
> on this report or making compliance decisions.

# Consent banner
<!-- step: optional -->

A consent banner (also called a CMP) is the pop-up that asks visitors whether the site may use tracking
cookies. wp2next doesn't build its own. It connects the banner service you choose, makes sure tracking
waits for the visitor's answer, and checks that it really does before launch.

**Time:** a few minutes in the interview, plus signing up with the banner service · **Cost:** free tiers exist; paid plans from about $6/month (checked 2026-12, below) · **You need:** an account with a banner service, or the one you already use

> [!NOTE]
> This page is general guidance, not legal advice. Whether a law applies to your business depends on
> facts like where your visitors are and what you do. When it matters, ask a lawyer.

## When you'd want it

- **You have visitors from, or advertise to, the EU, UK or Switzerland.** You need a banner, and with
  Google tools you also need Google Consent Mode v2. Without it, Google stops measuring and
  remarketing for those visitors ([Google](https://support.google.com/tagmanager/answer/13695607),
  checked 2026-12). wp2next sets up Consent Mode for you.
- **Your WordPress site already has a banner.** wp2next finds it and suggests keeping it.
- **Your visitors are mostly in the US** and you don't advertise to Europe: wp2next sets up no banner
  by default. You still need a privacy policy that names your tracking tools, and, if you run ad
  pixels, a "Do Not Sell or Share" or "Your Privacy Choices" link. The [compliance scan](compliance-scan.md)
  checks for these.

> [!WARNING]
> Banners that run only inside WordPress (for example Complianz, Cookie Notice or Borlabs) **stop
> working when you leave WordPress**, along with their cookie scan and consent records. Pick a hosted
> service to replace it, and export the consent records first if you need proof of consent. Returning
> visitors will see the new banner once; that's expected.

## What it costs

wp2next never picks a banner service for you. Some common ones, checked 2026-12 (the
[tracking guide](../../guides/tracking-and-search.md#comparison-checked-2026-12) compares eight):

| Service | Free tier | Paid from | Also writes your policy pages? |
|---|---|---|---|
| Termly | 10k banner views a month ([pricing](https://termly.io/products/cookie-consent-manager/pricing/)) | $10/month, billed yearly | Yes: privacy, cookie, terms |
| CookieYes | 5k pageviews a month ([pricing](https://www.cookieyes.com/pricing.md)) | $10/month per domain | Cookie policy |
| Cookiebot | 1 domain, under 50 subpages ([pricing](https://www.cookiebot.com/us/pricing)) | $8/month | Cookie declaration only |
| iubenda | Under 5k pageviews a month, with branding ([FAQ](https://www.iubenda.com/en/help/6633-pricing-faqs)) | About $6/month (sources disagree) | Yes: privacy, cookie, terms |

If you also need your policy pages written, Termly or iubenda cover both. For the cheapest banner that
honors the browser's privacy signal (GPC), CookieYes or Cookiebot.

## Do this

1. During `migrate` (step 6), wp2next asks: **"Where are the site's visitors?"** Pick every region
   that applies. Choosing the EU, UK or Switzerland turns on Google Consent Mode v2.
2. It then asks: **"Does the site use, or need, a cookie consent banner?"** If it found one on your
   WordPress site, that one is listed first. Otherwise pick a service, or none for a US-only site.
3. Sign up with the service (or use your existing account) and add your site's domain there.
4. Give wp2next the site key or ID the service shows you. It is not a secret. If your old banner was a
   hosted service, wp2next usually carries the ID over; check it in the service's dashboard.

`init` asks the same visitor and banner questions once, to set your usual answers.

## You'll know it worked when

- Before launch, the [compliance scan](compliance-scan.md) loads each page fresh and confirms no
  tracking cookies are set before a European visitor clicks anything.
- After launch, the banner appears on your site, and clicking Accept, Reject or Settings changes what
  loads. Try each one yourself; the scan lists this as a manual check.

## If something goes wrong

- The banner doesn't show before launch: that's normal. Tracking and the banner stay off until go-live
  ([step 7](../7-go-live.md)).
- Details on setup and on moving from a WordPress banner plugin are in
  [the tracking guide](../../guides/tracking-and-search.md#consent-banners-cmps) and
  [the compliance guide](../../guides/compliance.md).
- See [If it stops](../if-it-stops.md).

**Next:** back to [Optional extras](README.md)

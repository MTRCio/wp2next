# Brand guide
<!-- step: optional -->

While it rebuilds your site, wp2next also makes a **brand guide**: a page at `/brand/` on the new site
that shows your logo, colors and fonts, with files people can download. It's private by default. It
isn't linked from anywhere, search engines are told not to list it, and it's switched off on the live
site. The optional part is sharing it.

**Time:** about a minute to switch on, plus a redeploy · **Cost:** free · **You need:** access to the site's Vercel project, and a brand guide that's been signed off

## When you'd want it

- You want staff, a designer or a printer to use the right logo, colors and fonts.
- You want one place to download logo files, instead of digging through old emails.

You can look at it without switching anything on. The page always works on preview builds of the site
(the addresses Vercel makes for each change), so you can review it there first.

## What it costs

Nothing. It's part of every site wp2next builds. Switching it on for the live site is one setting in
Vercel and a redeploy.

## Do this

1. **Check the sign-off list first.** The project has a file, `docs/brand-signoff.md`, listing what
   still needs approval, for example confirming you're licensed to use your fonts. Switch the guide on
   only when that list allows it.
2. Ask your AI tool: "Turn on the brand guide on the live site." Or do it yourself in Vercel:
   - Open the project → **Settings** → **Environment Variables**.
   - Add `WP2NEXT_BRAND_ROUTE` with the value `on`, for the **Production** environment only.
   - Redeploy the site.
3. To hide it again, set it to `off` (or remove it) and redeploy.

> [!NOTE]
> Your **original** logo and brand files are handed back to you directly, through a file share or your
> password manager, never a public link. The brand guide only offers files made from them.

## You'll know it worked when

- `https://yourdomain.com/brand/` opens the guide.
- It still doesn't show up in search results. Search engines are told not to list it even when it's on.

## If something goes wrong

- The page says "not found": it's still switched off for Production, or the site wasn't redeployed.
  See [troubleshooting](../../guides/troubleshooting.md#the-brand-or-components-page-shows-404).
- Vercel says the setting already exists: change its value instead of adding it again, then redeploy.
- More on the brand files at handover: [the handoff guide](../../guides/handoff.md#brand-files-and-the-private-pages).
  See also [If it stops](../if-it-stops.md).

**Next:** back to [Optional extras](README.md)

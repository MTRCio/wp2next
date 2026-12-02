# Step 4: Copy your WordPress site
<!-- step: required -->

wp2next works from a copy of your WordPress site running on your computer in a free app called
**Local**, so it can read and compare everything without touching your live site. If you can't make
a copy, there is a fallback that reads your public site instead.

**Time:** 30 min to 2 hours, depending on the site's size and your host · **Cost:** free · **You need:** your WordPress admin login, or your hosting login

## Do this

### Recommended: a copy in Local

1. **Install Local.** Download it from [localwp.com](https://localwp.com/) (macOS, Windows, Linux),
   install it and open it. It's free; the download page says it "always will be" (checked 2026-12).
   Local keeps sites in a **Local Sites** folder in your home folder unless you change it:

<!-- os -->
**macOS**

`~/Local Sites` (in Finder: your home folder → Local Sites).

**Windows**

Usually `C:\Users\<you>\Local Sites` (UNVERIFIED in Local's docs). Local needs 64-bit Windows 10 or
11. When you start your first site, Windows Defender Firewall asks about Local's programs: click
**Allow access** each time
([Local's install guide](https://localwp.com/help-docs/getting-started/installing-local/)).
<!-- /os -->

2. **Pick the way that matches the access you have:**

   | You have | Do this |
   |---|---|
   | Your site is hosted on WP Engine or Flywheel | In Local, open **Connect**, sign in, find the site and click **Pull**. (WP Engine: first turn on API access in the WP Engine User Portal, Users > API Access.) |
   | A WordPress admin login | On the live site, install the free **WP Migrate Lite** plugin and export the site as a `.zip` with the database and `wp-content` files. Drag the `.zip` onto Local's window. This is the only change to your live site. You can deactivate and delete the plugin once the `.zip` is downloaded. |
   | Hosting access (file manager or SFTP, plus phpMyAdmin) but no admin login | Download `wp-content` and a `.sql` database export, then follow [Option 3 in the full guide](../guides/wordpress-into-local.md#option-3-copy-the-files-and-database-by-hand). |
   | Only the public website | Use the fallback below. |

   If someone else runs your site, ask them to add you as a WordPress **Administrator**. It's the
   simplest route, and they can remove you afterwards. Every option, step by step, is in [Getting WordPress into Local](../guides/wordpress-into-local.md).

3. **Start the site and look at it.** In Local, click **Start site**, then **Open site**. Click
   around: the home page, a few inner pages, a blog post, the contact page.

4. **Write down the site's folder name** in the Local Sites folder (for example `mysite`), and check
   that Local's **Overview** tab shows the same name as the **Site domain** (`mysite` →
   `mysite.local`). The AI tool asks for it in step 6. If the two differ, tell the AI tool both in
   step 6.

5. **Leave the site running** in Local for the whole move. wp2next reads its database, and that only
   works while the site is started.

### Fallback: no copy (public site only)

If you can't get files or a database, wp2next can still work from your public website. It reads your
content through WordPress's built-in public feed (the REST API) and saves each page as it appears.
Use this for simple sites only. You lose:

- anything that isn't public: who your form emails go to, draft or private pages, some plugin
  settings (you'll type these in by hand)
- your theme's own files; the design is copied from the finished pages instead
- a private copy to test against; comparison screenshots come from the live site

wp2next doesn't include a ready-made exporter for this yet; the AI tool writes a one-off one, so
expect more checking than with Local. There's nothing to do now: in step 6, when the AI tool asks
which Local site it is, answer **Not in Local yet**, and say you have no other way.

## You'll know it worked when

- Opening the site in Local shows your site at `https://<name>.local`.
- Inner pages and blog posts open, and links stay on the `.local` address instead of jumping to your
  live site.

## If something goes wrong

- **The browser warns the connection isn't private.** Normal: Local uses its own certificate. Click
  through, or use Local's **Trust** option in the site's SSL setting.
- **Links jump to the live site.** The address wasn't replaced everywhere. See
  [the checks in the full guide](../guides/wordpress-into-local.md#check-the-copy-before-running-wp2next).
- **Pages show "Not Found" but the home page works.** In the copy's WordPress admin, go to
  Settings > Permalinks and click **Save** without changing anything.
- **Odd redirects or login prompts.** A security, caching or maintenance plugin is interfering.
  Turn it off on the **local copy only**.
- **Windows: the site won't start, or `mysite.local` doesn't open.** Check you clicked **Allow
  access** on the firewall prompts (missed one? add Local under **Windows Defender Firewall → Allowed
  apps**), and that the file `C:\Windows\System32\drivers\etc\hosts` isn't set to read-only. See
  [Local on Windows](../guides/windows.md#8-local-on-windows).
- More: [Troubleshooting → The WordPress copy in Local](../guides/troubleshooting.md#the-wordpress-copy-in-local).

> [!WARNING]
> The copy holds everything your live site holds, sometimes including customer details and form
> entries. Keep it on your own computer, and delete it once the move is finished.

**Next:** [Step 5: Save your settings (init)](5-run-init.md)

# Step 3: Create accounts
<!-- step: required -->

Your new site runs on four services in your own name: **GitHub** for the code, **Vercel** for
hosting, **Sanity** for your content and **Resend** for form emails. You create the accounts here;
your AI tool always asks before it creates anything inside them.

**Time:** about 45 min · **Cost:** Vercel Pro $20/month; GitHub, Sanity and Resend usually free (checked 2026-12) · **You need:** a business email address and a payment card for Vercel

## Do this

> [!TIP]
> Sign up with a shared business address, such as `web@yourbusiness.com`, rather than one person's
> email. If someone helps you, invite them into your accounts; don't use theirs. That way you never
> depend on anyone else to keep your site online.

1. **GitHub (free).** Sign up at [github.com](https://github.com). Your personal account is fine. A
   free **organization** in your business's name is better if a contractor or employee will ever work
   on the code: create one at [github.com/organizations/plan](https://github.com/organizations/plan).
   The Free plan is enough ([pricing](https://github.com/pricing), checked 2026-12).

2. **Vercel Pro ($20/month).** Sign up at [vercel.com](https://vercel.com) and create a team on the
   **Pro** plan. Don't use the free Hobby plan: Vercel's terms say it is for personal, non-commercial
   use, and a business website counts as commercial even when it's your own
   ([pricing](https://vercel.com/pricing), checked 2026-12). There is a 14-day Pro trial; it ends
   early if you hit its usage limits, and without a payment card the team drops back to Hobby.
   - In the team's **Settings → Members**, set **Automatically add private repository committers as
     Developers** to **Off**. Otherwise anyone who pushes code can become a paid $20/month seat.

3. **Sanity (usually free).** Sign up at [sanity.io](https://www.sanity.io). The **Free** plan fits
   most small business sites: up to 20 people, 10,000 documents, public content. Choose Growth
   ($15 per editor a month) only if you need editors who can't change settings, private content, or
   no risk of a monthly limit pausing your content ([pricing](https://www.sanity.io/pricing), checked
   2026-12). You don't need to create a project: the AI tool does that later. Sign up at sanity.io
   rather than adding Sanity through the Vercel Marketplace: removing a Marketplace install deletes
   the content, and the Studio still needs settings it doesn't create
   ([why](../guides/accounts-and-plans.md#sanity-through-the-vercel-marketplace)).

4. **Resend (usually free).** Sign up directly at [resend.com](https://resend.com). The Free plan
   sends 100 emails a day and 3,000 a month, which is plenty for a contact form
   ([pricing](https://resend.com/pricing), checked 2026-12). Don't add Resend through the Vercel
   Marketplace: that ties the Resend account to the Vercel team. You'll verify your domain in Resend
   later; the AI tool tells you when.

5. **Log in from the terminal.** These small programs let your AI tool talk to GitHub, Vercel and
   Sanity. Use the same terminal as in [step 2](2-install-wp2next.md): the Terminal app on a Mac
   (Claude desktop users on a Mac can also use the Code tab's Terminal pane, `` Ctrl+` ``), Windows
   Terminal on Windows. Each login opens your browser; sign in and come back.

<!-- os -->
**macOS**
```bash
brew install gh
gh auth login
npm install -g vercel
vercel login
npx sanity@latest login
```
**Windows**

Run these in **Windows Terminal**, not the Claude app's Terminal pane. If you do use the pane, quit
the Claude app completely and open it again after the `winget` line: reopening the pane is not
enough, because it keeps the settings the app started with.

```powershell
winget install --id GitHub.cli -e
# close Windows Terminal and open it again, then:
gh auth login
npm install -g vercel
vercel login
npx sanity@latest login
```
**Linux**

Install `gh` from [cli.github.com](https://cli.github.com), then run the last four macOS lines.
<!-- /os -->

   These logins ask a few questions. Use the arrow keys to pick an answer and press Return (Enter on
   Windows):

   - **`gh auth login`:** GitHub.com → HTTPS → **Yes** (authenticate Git with your GitHub
     credentials) → **Login with a web browser**. It then shows an 8-character code: copy it, press
     Return, and paste the code on the page that opens.
   - **`npx sanity@latest login`:** if it asks "Ok to proceed? (y)", type `y` and press Return (Enter on Windows). Then
     pick the same login method you used to sign up for Sanity (Google, GitHub or email).

6. **Check each login** (the same three lines on Mac and Windows):

```text
gh auth status
vercel whoami
npx sanity@latest projects list
```

> [!NOTE]
> Optional now, useful later: a password manager to keep the site's private keys (see
> [Password manager](optional/password-manager.md)), and HubSpot or monday.com if you want form leads
> in a CRM (see [Forms to a CRM](optional/forms-to-a-crm.md)).

## You'll know it worked when

- `gh auth status` says you're logged in to github.com.
- `vercel whoami` prints your Vercel username.
- `npx sanity@latest projects list` runs without asking you to log in (an empty list is fine).
- Your Vercel team shows **Pro** under Settings → Billing.

## If something goes wrong

- **No Homebrew, or not on a Mac or Windows.** Download `gh` from [cli.github.com](https://cli.github.com).
- **Windows: `gh` or `vercel` "is not recognized".** Close Windows Terminal, open it again and
  retry. In the Claude app's Terminal pane, quit the whole app and reopen it instead.
- **Windows: `vercel`, `npx` or `npm` fails with "running scripts is disabled on this system".**
  Run both lines of 1b in [step 2](2-install-wp2next.md) (PowerShell 7 and the older Windows
  PowerShell each keep this setting separately):

  ```powershell
  Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
  powershell -NoProfile -Command "Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser -Force"
  ```
- **The Claude app can't use `gh` or `vercel` later.** Quit the app completely and open it again
  after installing them.
- **Sanity commands fail with a Node.js version error.** Run `node --version`; it must be 24. See
  [step 2](2-install-wp2next.md).
- **A login expired later on.** Logins don't last forever. Run the login command again.
- More: [Accounts and plans](../guides/accounts-and-plans.md),
  [MCP servers and CLIs](../guides/mcp-and-cli.md), [Troubleshooting](../guides/troubleshooting.md).

**Next:** [Step 4: Copy your WordPress site](4-copy-your-wordpress-site.md)

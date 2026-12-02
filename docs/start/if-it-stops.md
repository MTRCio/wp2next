# If it stops

A move takes many sessions, so it's normal for the AI tool to stop partway: you closed the window,
your computer went to sleep, your AI plan hit its usage limit, or something failed. Nothing is lost.
wp2next saves its progress after every phase, and it never changes your live WordPress site, so you
can pick up where you left off. This page tells you how.

## First: get back to where you were

1. **Start your Local site** (Local → your site → **Start site**). wp2next needs it running.
2. **Open your AI tool in the new project's folder** (the one with `wp2next.json` in it, usually
   `~/Sites/<code>-site`, for example `~/Sites/acme-site`, on Windows `C:\Users\<you>\Sites\acme-site`;
   it's in the summary table from step 6), and
   ask where things stand:

<!-- tools -->
**Claude desktop**

Click **Code**. Either open the earlier session from the sidebar, or start a new one and pick the
project folder (`Sites` → `<code>-site`) with **Open folder…**. Then type:
```text
/wp2next:status
```
**Claude Code (terminal)**

<!-- os -->
**macOS**
```bash
cd ~/Sites/<code>-site      # for example ~/Sites/acme-site
claude
# then type: /wp2next:status
```
**Windows**
```powershell
Set-Location "$HOME\Sites\<code>-site"      # for example acme-site
claude
# then type: /wp2next:status
```
<!-- /os -->
**Codex**

<!-- os -->
**macOS**
```bash
cd ~/Sites/<code>-site      # for example ~/Sites/acme-site
codex
# then type: $wp2next status
```
**Windows**
```powershell
Set-Location "$HOME\Sites\<code>-site"      # for example acme-site
codex
# then type: $wp2next status
```
<!-- /os -->
**Cursor**
```text
Open the folder Sites/<code>-site (for example Sites/acme-site) in Cursor
(File > Open Folder), then type in the agent chat:
/wp2next status
```
<!-- /tools -->

`status` shows which phase you're in, what that phase checks, and the next command to run. It
changes nothing.

3. **Carry on** with the command it suggests, usually `migrate` again. It finds your saved answers,
   asks only for anything missing, and resumes at the first unfinished phase:

<!-- tools -->
**Claude desktop**
```text
/wp2next:migrate
```
**Claude Code (terminal)**
```text
/wp2next:migrate
```
**Codex**
```text
$wp2next migrate
```
**Cursor**
```text
/wp2next migrate
```
<!-- /tools -->

If the AI tool seems to have forgotten what was decided, ask it to read the project's `CLAUDE.md`.
That file records the decisions, approved changes and known issues for your site.

## Common reasons it stops

| What you see | What it means | What to do |
|---|---|---|
| A message about usage limits | Your AI plan's limit for now is used up | Wait for it to reset, then carry on as above. If it keeps happening, move up a plan (see [step 1](1-pick-your-ai-tool.md)) |
| "Can't connect to the database" | Your Local site isn't running | Start it in Local, then carry on |
| An approve/decline prompt or a before-and-after view (Claude app), "Do you want to proceed?" (Claude Code in a terminal), Run/Skip or Accept/Reject buttons (Cursor), or an approval prompt (Codex) | Your AI tool asks before it runs a command or changes a file | Approve it after reading what it does. See "Your AI tool will ask before it runs things" in [step 5](5-run-init.md) |
| The AI tool asks you to run a command yourself | Your AI tool blocked a step on purpose (for example creating a key or publishing something) | Run the exact command in a terminal (Claude app: the Terminal pane, `` Ctrl+` ``), then tell it you're done. Don't turn safety settings off |
| A login error from GitHub, Vercel or Sanity | A login expired | Run the login again in a terminal: `gh auth login`, `vercel login` or `npx sanity@latest login`, then carry on |
| A command "is not recognized" (Windows) or "not found" (Mac) | The AI tool can't find a tool from step 2, often because it was started before the tool was installed | Quit the AI tool completely, open it again and carry on. Still failing? See [step 2](2-install-wp2next.md#if-something-goes-wrong) and the [Windows guide](../guides/windows.md#troubleshooting-on-windows) |
| The Claude app says "Git is required" | Some Claude sessions need Git | Install Git ([step 2](2-install-wp2next.md)), or update the app |
| It's waiting for you | A pause: an approval, a key to paste into a hidden prompt, a DNS record, or a sign-off | Answer it. Step [6](6-run-migrate.md) and [7](7-go-live.md) explain each pause; for keys, see [Entering a private key](6-run-migrate.md#entering-a-private-key) |
| It's waiting on a DNS check (Resend, Search Console) | New records can take minutes to hours to show up | Leave it; the AI tool keeps building and checks again later |
| A check fails at the end of a phase | The phase isn't finished; wp2next won't move on until it passes | Ask the AI tool to explain and fix it. If you decide the difference is fine, approve it; it's written down |

## Check your setup

If something seems broken rather than paused, run the check-up. It looks at your tools, logins and
wp2next version, changes nothing, and gives a fix for each problem:

<!-- tools -->
**Claude desktop**
```text
/wp2next:doctor
```
**Claude Code (terminal)**
```text
/wp2next:doctor
```
**Codex**
```text
$wp2next doctor
```
**Cursor**
```text
/wp2next doctor
```
<!-- /tools -->

## Still stuck

- Look up the error in [Troubleshooting](../guides/troubleshooting.md). When you ask the AI tool for
  help, paste the exact error message, but never a password or key.
- Ask for help: run `feedback bug`. It drafts a GitHub issue with the error and your wp2next version,
  removes private details (domain, names, IDs, paths), shows you the draft, and posts it only if you
  say yes. Or open an issue yourself at
  [github.com/MTRCio/wp2next/issues](https://github.com/MTRCio/wp2next/issues), with anything private
  removed.

<!-- tools -->
**Claude desktop**
```text
/wp2next:feedback bug
```
**Claude Code (terminal)**
```text
/wp2next:feedback bug
```
**Codex**
```text
$wp2next feedback bug
```
**Cursor**
```text
/wp2next feedback bug
```
<!-- /tools -->

> [!NOTE]
> If a key or password ever appears in the chat or on screen by accident, tell the AI tool. It will
> help you replace it, because a key that's been shown should be treated as public.

Back to [Move my site](README.md).

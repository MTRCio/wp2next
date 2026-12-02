# Step 1: Pick your AI tool
<!-- step: required -->

wp2next doesn't run on its own: an AI coding tool reads its instructions, rebuilds your site and asks
you questions along the way. In this step you choose that tool, get a plan for it and install it.

**Time:** about 15 min · **Cost:** usually $20/month; about $100/month recommended during the migration (checked 2026-12) · **You need:** a Mac or a Windows 11 PC (Linux works too), and a card for the plan

## Do this

> [!NOTE]
> **On Windows?** wp2next runs on Windows directly; you don't need WSL or Linux. Use Windows 11 if
> you can: on Windows 10 the screenshot and parity checks don't run. If Windows 10 is all you have,
> the [Windows guide](../guides/windows.md) covers an advanced alternative (WSL2).

1. **Choose a tool.**

   | If you... | Pick |
   |---|---|
   | Have no preference | **Claude desktop**: the Claude app for Mac or Windows, using its **Code** tab. wp2next was built and tested with Claude Code, and the app runs the same Claude Code without a terminal window. It shows the questions as clickable choices and every change as a before-and-after view. |
   | Prefer working in a terminal | **Claude Code (terminal)**: the same Claude Code, typed into the Terminal app (Mac) or Windows Terminal. |
   | Already pay for ChatGPT | **Codex**. Every ChatGPT plan includes it, in the ChatGPT desktop app or as a terminal tool. |
   | Already use Cursor | **Cursor**. |

   Other tools that support Agent Skills (Gemini CLI, VS Code with Copilot and others) probably work
   too. These pages show only the four above; see [AI environments](../guides/ai-environments.md#other-assistants)
   for the rest.

2. **Get a plan that includes it.** A full migration is a long job, so a plan with generous limits
   saves interruptions. Prices checked 2026-12:

   - **Claude desktop and Claude Code (terminal)** use the same Claude plan. The free Claude plan does
     **not** include Claude Code: you need Pro, Max, Ultra, Team or Enterprise
     ([quickstart](https://code.claude.com/docs/en/desktop-quickstart)). For the migration itself we
     recommend **Max, $100/month**: a $20 plan often runs out of usage partway through the rebuild.
     Once the site is live, **Pro, $20/month** ($17/month billed yearly) is enough for updates and
     maintenance, so you can switch down after launch.
     ([claude.com/pricing](https://claude.com/pricing))
   - **Codex:** included in every ChatGPT plan, with different limits. For the migration we recommend
     **Pro around $100/month**; **Plus, $20/month**, is enough for upkeep afterwards. ([learn.chatgpt.com/docs/pricing](https://learn.chatgpt.com/docs/pricing))
   - **Cursor:** we couldn't confirm Cursor's current price (checked 2026-12). Before paying, check
     on Cursor's site that the plan includes **Agent** mode and how much usage it gives. If you can't
     find a clear price, choose the Claude app instead: it's the tool wp2next was tested with.

3. **Install it.**

<!-- tools -->
**Claude desktop**

<!-- os -->
**macOS**

Download the Mac app (one download for Intel and Apple silicon) from
[claude.ai](https://claude.ai/claude-code/desktop-download?platform=mac), open the downloaded file and
follow the prompts, then open **Claude** from Applications.

**Windows**

Download the installer from claude.ai:
[Windows (most PCs, x64)](https://claude.ai/claude-code/desktop-download?platform=win-x64) or
[Windows on ARM](https://claude.ai/claude-code/desktop-download?platform=win-arm64) (for example
Snapdragon laptops; **Settings → System → About** shows "ARM-based processor"). On an ARM PC, check
that Local (the program that runs your WordPress copy in step 4) runs on it before you start:
Local's install guide lists 64-bit Windows 10 and 11 and doesn't mention ARM (UNVERIFIED). Run it, then open
**Claude** from the Start menu. If the installer says another installation is in progress when none
is, run it as Administrator.

**Linux**

A beta for Ubuntu and Debian (apt or `.deb`): see
[code.claude.com/docs/en/desktop-linux](https://code.claude.com/docs/en/desktop-linux).
<!-- /os -->

Sign in with the Claude account that has your plan, then click **Code** at the top of the sidebar
(if the sidebar shows only icons, hover over them to see the names). That's where you'll work. You
don't need to install anything else for the app itself.

**Claude Code (terminal)**

<!-- os -->
**macOS**

Open the Terminal app (press Cmd+Space, type "Terminal", press Return), paste these lines and press
Return:
```bash
curl -fsSL https://claude.ai/install.sh | bash
claude --version
```
**Windows**

Open **Terminal** (press the Windows key, type "Terminal", press Enter). The prompt should start with
`PS`. Paste these lines and press Enter:
```powershell
irm https://claude.ai/install.ps1 | iex
claude --version
```
**Linux**
```bash
curl -fsSL https://claude.ai/install.sh | bash
claude --version
```
<!-- /os -->
**Codex**

<!-- os -->
**macOS**

In the Terminal app (Cmd+Space, "Terminal"):
```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
codex
# choose "Sign in with ChatGPT" when it asks
```
**Windows**

Codex is built into the **ChatGPT desktop app for Windows** (from the Microsoft Store). wp2next's
pages show the Codex terminal tool, which you install in **Terminal** (PowerShell):
```powershell
powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
codex
# choose "Sign in with ChatGPT" when it asks
```
**Linux**
```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
codex
```
<!-- /os -->
**Cursor**

Download Cursor from [cursor.com](https://cursor.com), install it like any other app, and open it.
Open the agent chat with Cmd+I on a Mac or Ctrl+I on Windows (or the chat icon at the top right).
Make sure the mode selector under the message box says **Agent**, not Ask or Plan: only Agent mode
can run wp2next's commands and edit files. Later steps say "the agent chat"; this is how you open it.
<!-- /tools -->

Sources (checked 2026-12): [Claude desktop quickstart](https://code.claude.com/docs/en/desktop-quickstart),
[Claude Code setup](https://code.claude.com/docs/en/setup),
[Codex on GitHub](https://github.com/openai/codex),
[Codex on Windows](https://learn.chatgpt.com/docs/windows/windows-app), [cursor.com](https://cursor.com).

4. **Sign in.** Start the tool once and sign in with the account that has your plan.

## You'll know it worked when

<!-- tools -->
**Claude desktop**

The app opens, you're signed in, and clicking **Code** shows a message box with a row of controls
under it (not an upgrade prompt).

**Claude Code (terminal)**

`claude --version` prints a version number, and typing `claude` opens a chat in the terminal.

**Codex**

Typing `codex` opens a chat and shows you're signed in with ChatGPT.

**Cursor**

The app opens, Cmd+I (Ctrl+I on Windows) opens the chat, and the mode selector says **Agent**.
<!-- /tools -->

## If something goes wrong

- **Clicking Code shows an upgrade prompt.** Your Claude plan doesn't include Claude Code; you need
  Pro or above. A "403" error instead: sign out and back in, check your subscription, then quit the
  app completely and reopen it ([desktop docs](https://code.claude.com/docs/en/desktop)).
- **"command not found" (Mac) or "not recognized" (Windows) right after installing.** Close the
  terminal window, open a new one and try again.
- **Windows: `'irm' is not recognized`.** You're in Command Prompt, not PowerShell. Open **Terminal**
  instead; its prompt starts with `PS`.
- **Claude Code won't start or behaves oddly.** In a terminal, run `claude doctor`.
- **On Windows.** wp2next works on native Windows; no Linux layer is needed. The Windows setup is in
  [step 2](2-install-wp2next.md), and the background in the [Windows guide](../guides/windows.md).
- More fixes: [AI environments](../guides/ai-environments.md) and
  [Troubleshooting](../guides/troubleshooting.md#setup).

**Next:** [Step 2: Install wp2next](2-install-wp2next.md)

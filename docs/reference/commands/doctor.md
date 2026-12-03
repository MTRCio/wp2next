# wp2next doctor

Checks that your computer can run a migration and tells you exactly how to fix anything that's missing.

| | |
|---|---|
| Synopsis | `wp2next doctor [<local-site-slug>] [--fix]` (Claude desktop and Claude Code plugin: `/wp2next:doctor`; Codex: `$wp2next doctor`; Cursor: `/wp2next doctor`) |
| Changes code | No |
| Touches outside services | No. It only reads login status; logins are yours to run. With `--fix` it offers each install one at a time and asks before each |
| Reads | Your user config, installed tools and their versions, login status (account names only), your secret store, Local, browser and Lighthouse tooling, MCP servers, companion skills, every wp2next copy on the machine; inside a project also its Node/pnpm pins, form keys (names only) and internal routes |
| Writes | Nothing. With `--fix`, only the installs you approve |

**Impeccable gets its own check.** [Impeccable](https://github.com/pbakaus/impeccable) is the free,
open-source (Apache-2.0) design skill by [Paul Bakaus](https://www.paulbakaus.com) that powers
[`critique`](critique.md), [`audit`](audit.md), [`polish`](polish.md) and [`facelift`](facelift.md).
It's an independent project, not made by or affiliated with MTRC or wp2next; wp2next uses it as a
companion skill. What it is and how to install it: [Impeccable in the companion skills
guide](../../guides/companion-skills.md#impeccable-design-reviews-and-redesigns).

## What it does

It runs every check, never stops at the first problem, and prints one table: FAIL rows first (these
block `migrate`), then WARN (works, but fix soon), then OK. Each row has what it found, the fix, and a
link to the guide that explains it. It ends with "Ready for `wp2next migrate`" or "Fix the FAIL rows
first".

What it checks:

- **Tools:** Node.js 24, pnpm 11 (11.10.0 recommended, the version new sites pin), Python 3.9+, git,
  GitHub CLI, Vercel CLI, Sanity CLI, curl, and wp2next's own file helpers (`fsutil.py`, so `rsync` is
  not needed).
- **Logins:** GitHub (and that you can reach the organization in your config), Vercel (and your team),
  Sanity. It prints the account name, never a token.
- **Secret store:** that the backend in your config is installed and signed in.
- **Local:** the Local app and your sites folder. `doctor <site>` also checks that site is running and
  that its database is reachable.
- **Browser, Lighthouse and compliance tooling**, SEO and content scripts, MCP servers and companion
  skills.
- **Impeccable (optional):** whether it's installed and its version (below 4.4 it suggests an
  update). If it's missing you get a WARN, not a FAIL, with the install command for your AI tool.
  When it's installed or recommended, it also tells you about Impeccable's telemetry (on by default,
  anonymous) and the design hook its installer can add. Skipped when `quality.useImpeccable` is
  `false`.
- **wp2next itself:** installed version vs the newest release, whether two copies are installed (they
  can load different versions), and whether the install method matches your config. No network is a
  WARN ("couldn't check for updates"), not a FAIL.
- **Inside a project:** `.nvmrc` is `24`, the Node and pnpm pins, a single lockfile, form destination
  keys present (names only), and whether the project was built by an older wp2next (then it suggests
  [`upgrade`](upgrade.md)).
- **Platform:** macOS, native Windows and Linux. On Windows it also checks for PowerShell 7 and the
  execution policy, winget, the Python launcher (`py`), Git for Windows, Local's Windows install,
  long-path support, and warns on Windows 10 that Playwright (screenshots and parity) isn't
  supported there. Setup and fixes: [Windows](../../guides/windows.md).

## Arguments and options

| Argument | Effect |
|---|---|
| (none) | Machine checks |
| `<local-site-slug>` | Also checks that Local site: running, and its database reachable |
| `--fix` | After the report, offers each install fix one at a time, each with its own yes, and re-runs that check |

## Examples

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

- `wp2next doctor acme`: also check that the Local site `acme` (`https://acme.local`) is up.
- `wp2next doctor --fix`: go through the fixes one by one.

A typical FAIL row:

| Status | Check | Found | Fix |
|---|---|---|---|
| FAIL | Node.js | 18.19.0 | Install Node 24 LTS (`fnm install 24`) |

## Related

- [`init`](init.md) runs `doctor` at the end · [`update`](update.md) for an outdated wp2next · [`uninstall`](uninstall.md) for duplicate copies
- [Step 2: install wp2next](../../start/2-install-wp2next.md)
- Guides: [MCP servers and CLIs](../../guides/mcp-and-cli.md) · [Secrets](../../guides/secrets.md) · [Getting WordPress into Local](../../guides/wordpress-into-local.md) · [Troubleshooting](../../guides/troubleshooting.md)
- Agent instructions: [`references/commands/doctor.md`](../../../skills/wp2next/references/commands/doctor.md)

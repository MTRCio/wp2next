# Count your migration
<!-- step: optional -->

The wp2next website keeps a public count of finished site moves. When your move is done, you can add
yours. It's optional, never automatic, and you see the exact text before anything is sent.

**Time:** about a minute · **Cost:** free · **You need:** a finished move; a GitHub account helps

## When you'd want it

- You'd like to help show how many sites have moved with wp2next. Each count helps other people decide
  whether to try it.
- You built the site for someone else and they'd like it shown in the website's showcase.

Skip it if you'd rather not. Saying no sends nothing, and you won't be asked again.

## What it costs

Nothing.

## What gets sent

| Your answer | What is sent |
|---|---|
| **Count anonymously (recommended)** | The wp2next version, the design choice (pixel, faithful or facelift), the kind of WordPress site (for example Gutenberg or Elementor), a page-count range, your AI tool, the month, and a random report number. No domain, name, IDs or other details about the site's owner |
| **Count and list in the showcase** | The same, plus the site's name and domain. **Only with the site owner's permission** |
| **No** | Nothing |

For now, the count is posted as an issue on the wp2next GitHub repository. A GitHub issue always shows
the account that posted it, so "anonymous" means no details about the site, not no identity. If you'd
rather not use your account, choose "save only" and post it some other way, or not at all.

## Do this

1. When the last phase of `migrate` passes its checkpoint, wp2next asks once whether to count the
   move. Pick one of the three answers.
2. It shows you the exact text and where it will go, then asks "Send this?" Say yes only if you're
   happy with it.

You can also do it later, in the project's folder:

<!-- tools -->
**Claude desktop**
```text
/wp2next:report
```
**Claude Code (terminal)**
```text
/wp2next:report
```
**Codex**
```text
$wp2next report
```
**Cursor**
```text
/wp2next report
```
<!-- /tools -->

(In the Claude app or Claude Code, type `/wp2next report` if you installed wp2next without the plugin.)

## You'll know it worked when

- wp2next confirms it was sent and, for GitHub, gives you the link to the issue.
- Running `report` again tells you it's already been sent. It never sends a duplicate.

## If something goes wrong

- **"The migration isn't complete yet."** Before sending, wp2next checks that all 12 phases are done,
  your real domain answers, the look was signed off (or the site is a facelift), and the latest search
  check (`wp2next seo parity`) has no blockers. It tells you which one failed. Fix it and try again.
- **No GitHub command-line tool:** wp2next prints the text and a link so you can post it yourself.
- **You or the site owner want a showcase listing removed:** comment on the issue asking for removal,
  or open a new issue at [github.com/MTRCio/wp2next](https://github.com/MTRCio/wp2next/issues).
- More in [the handoff guide](../../guides/handoff.md#counting-the-finished-migration) and the
  [`report` command reference](../../reference/commands/report.md). See also [If it stops](../if-it-stops.md).

**Next:** back to [Optional extras](README.md)

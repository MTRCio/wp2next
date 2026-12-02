# Compliance scan (recommended)
<!-- step: optional -->

The compliance scan looks for gaps in your site's privacy pages, cookie banner, accessibility, form
wording and security settings, then writes a report you can work through. It runs on your old
WordPress copy, to see what's missing before you start, and on the new site, as a check before launch.
We recommend it for every site.

**Time:** a few minutes to start; it runs in the background while you keep working · **Cost:** free · **You need:** nothing extra; wp2next asks before adding the browser tools it uses to your project

> [!WARNING]
> **This is not legal advice.** The scan finds things to fix and questions to answer. It can't tell you
> whether a law applies to your business, and the report never says a site "is compliant". When it
> matters, ask a lawyer.

## When you'd want it

- **Before the move.** It turns your old site into a to-do list for the new one: missing policy pages,
  a banner plugin that won't survive the move, trackers nobody mentioned.
- **Before launch.** wp2next runs it for you as one of the launch checks in the last phase. Launch
  waits until there are no open high-severity findings, or until each one is accepted in writing.
- **Right after launch**, on your real domain, because that's what visitors see.
- **Any time** you change tracking, the cookie banner or forms.

What it checks, in short: links to your privacy policy and other policy pages; whether the trackers the
site loads are named in the policy; whether the cookie banner really waits for consent; the browser's
privacy signal (GPC); accessibility against WCAG 2.2 AA; consent wording near phone and email fields;
security settings such as HTTPS; and an out-of-date copyright year. It adds extra checklist items for
health, legal, finance and some other industries.

## Do this

1. When `migrate` starts (step 6), it offers a first scan of your WordPress copy. Say yes. It also asks
   where your visitors are and what industry you're in, because that decides which checks apply.
2. Before launch, wp2next runs the scan again on the new site. Answer the questions in the report's
   "Needs your answers" section and fix the high findings.
3. To run it yourself at any time, type the command with your site's address, or `all` for every page
   in the sitemap:

<!-- tools -->
**Claude desktop**
```text
/wp2next:compliance https://mysite.local/
```
**Claude Code (terminal)**
```text
/wp2next:compliance https://mysite.local/
```
**Codex**
```text
$wp2next compliance https://mysite.local/
```
**Cursor**
```text
/wp2next compliance https://mysite.local/
```
<!-- /tools -->

(In the Claude app or Claude Code, type `/wp2next compliance` if you installed wp2next without the plugin.)

> [!TIP]
> Scanning the new site before launch needs one extra secret, because Vercel hides new sites behind a
> login. wp2next tells you how to create it and asks you to paste it at the hidden prompt. See
> [the compliance guide](../../guides/compliance.md#scanning-a-protected-vercel-deployment).

## You'll know it worked when

- wp2next tells you the report is ready. It's saved in the project's `.compliance/reports/` folder,
  named by date.
- The report has four parts: a summary, questions only you can answer, the findings with suggested
  fixes, and a manual checklist (things like trying the site with only a keyboard).

## If something goes wrong

- The report lists findings marked "needs-human": those depend on facts only you know. Answer them or
  ask a lawyer.
- A scan of the new site with tracking still switched off can't pass the launch check. wp2next switches
  tracking on during go-live ([step 7](../7-go-live.md)) before the final scan.
- More in [the compliance guide](../../guides/compliance.md) and
  [troubleshooting](../../guides/troubleshooting.md#compliance-and-handoff). See also
  [If it stops](../if-it-stops.md).

**Next:** back to [Optional extras](README.md)

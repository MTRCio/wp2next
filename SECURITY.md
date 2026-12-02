# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 2.x | Yes |
| Older than 2.0 | No. Update with `wp2next update` |

Fixes go into the latest 2.x release. `wp2next changelog latest` shows what changed.

## Reporting a vulnerability

Please report security problems privately, not in a public issue, pull request or discussion.

1. **GitHub private vulnerability reporting (preferred).** On the repository's **Security** tab,
   choose **Report a vulnerability** and fill in the form. Only the maintainers see it.
2. **Email, if that button isn't there:** [legal@mtrc.io](mailto:legal@mtrc.io), with "wp2next
   security" in the subject.

Helpful details: the wp2next version (`wp2next doctor` prints it), which command or script is
affected, the steps to reproduce, and what an attacker could do. Don't include real passwords, keys
or client data; describe them instead.

## What happens next

- We acknowledge your report within **5 business days**.
- We confirm the problem, agree on a fix and a release date with you, and keep you updated until
  it ships.
- We credit you in the release notes if you'd like to be named.

There is no bug bounty: we can't pay for reports.

## Scope

In scope: the skill (`skills/wp2next/`), its scripts and the templates it copies into new projects,
the Claude Code plugin files, and the project website in `apps/web` (wp2next.mtrc.io), including
its counter endpoints. Problems in Next.js, Sanity, Vercel or other third-party tools belong with
those projects; tell us too if wp2next makes them worse.

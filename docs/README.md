# wp2next documentation

wp2next is a free, open-source agent skill that moves a WordPress site to Next.js and Sanity, hosted
on Vercel. Your AI coding tool (most people use the Claude desktop app; Claude Code in a terminal,
Codex, Cursor and others work too) does the work; wp2next tells
it how, checks the result page by page, and stops to ask before anything that costs money or that
other people can see.

These docs have two tracks with the same facts at different depths. Pick the one that fits you.

## Move my site

**For site owners.** You run a business site on WordPress and want to move it yourself, with an AI
tool doing the technical work. No coding needed. Plain language, one step at a time, on a Mac or a
Windows PC.

Start here: [start/README.md](start/README.md)

1. [Pick your AI tool](start/1-pick-your-ai-tool.md)
2. [Install wp2next](start/2-install-wp2next.md)
3. [Create your accounts](start/3-create-accounts.md)
4. [Copy your WordPress site](start/4-copy-your-wordpress-site.md)
5. [Save your settings (init)](start/5-run-init.md)
6. [Rebuild your site (migrate)](start/6-run-migrate.md)
7. [Go live](start/7-go-live.md)

Optional extras (analytics, consent banner, forms to a CRM, a new design and more):
[start/optional/README.md](start/optional/README.md). If something stops:
[start/if-it-stops.md](start/if-it-stops.md).

## Run migrations

**For freelancers, agencies and developers.** You rebuild sites for clients, or you want the full
detail: accounts and ownership, secrets, tracking, SEO, compliance and the client handoff.

- [Quick start](guides/quick-start.md): install, `init` defaults, `migrate`, `handoff`
- [Guides](guides/README.md): concepts and every topic in depth, including
  [Windows](guides/windows.md), [DNS cutover](guides/dns-cutover.md) and
  [Google tracking setup](guides/google-tracking-setup.md)
- [Reference](reference/README.md): [all 22 commands](reference/commands/README.md),
  [config files](reference/config.md), [environment variables](reference/environment-variables.md)
  and [scripts](reference/scripts.md)

## Also

- [Glossary](glossary.md): plain-language definitions of every term these docs use
- [FAQ](faq.md): costs, time, rankings, ownership, Windows, email and DNS at launch, what isn't
  supported yet
- [Authoring conventions](CONVENTIONS.md): how these docs are written, for contributors and the
  website that renders them
- [Changelog](../skills/wp2next/CHANGELOG.md): what changed in each wp2next version
- Questions and bug reports: [github.com/MTRCio/wp2next/issues](https://github.com/MTRCio/wp2next/issues)

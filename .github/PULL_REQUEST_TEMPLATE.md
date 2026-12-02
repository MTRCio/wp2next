## What this changes

<!-- One or two sentences. Link the issue if there is one (Fixes #123). -->

## Kind of change

- [ ] Playbook (new or updated, `skills/wp2next/references/playbooks/`)
- [ ] Bug fix
- [ ] Skill instructions (`SKILL.md`, `references/`)
- [ ] Script (`scripts/` or a reference script copied into projects)
- [ ] Human docs (`docs/`)
- [ ] Other:

## Checklist

- [ ] Nothing in a maintainers-only area (legal text, brand and site design, prices and claims,
      releases and CI; see CONTRIBUTING.md), unless I'm an MTRC maintainer.
- [ ] I have read every line of the diff, and it says what I meant.
- [ ] AI tool used, if any: <!-- e.g. Claude desktop app, Codex, Cursor, or "none" -->
- [ ] No client or site information anywhere in the diff, the commit messages or this description
      (domains, names, project codes, IDs, tag IDs, emails, phone numbers, paths, site copy, screenshots).
- [ ] `python3 skills/wp2next/scripts/scrub-check.py <changed files> --no-project` passes
      (run it with `--project <your wp2next.json>` too if the change came from a migration).
- [ ] No keys, tokens or passwords, not even expired ones.
- [ ] Facts I did not check myself are marked UNVERIFIED. Facts that change (prices, plan limits, URLs, versions)
      in `docs/` carry "(checked YYYY-MM)" and a source link.
- [ ] Playbooks: every section of `_template.md` is present; `Status`, `Applies to`, `Last checked` and
      `Evidence` (versions) are filled; new playbooks have a row in `playbooks/index.md`.
- [ ] Scripts: standard library only (Python 3.9+) or no new dependencies (Node); tried in a temp folder;
      `python3 skills/wp2next/scripts/scrub-check.py --self-test` still passes if I touched it.
- [ ] Behavior or config changes: an entry under "Unreleased" in `skills/wp2next/CHANGELOG.md`
      (with "Migration notes" if config keys or copied reference scripts changed).
- [ ] `SKILL.md` stays under about 450 lines.

## How I tested it

<!-- Commands you ran and what happened. For playbooks: the builder/theme, WordPress and wp2next versions it was used on. -->

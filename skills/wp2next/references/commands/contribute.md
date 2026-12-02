# wp2next contribute

Turn what a migration taught you into a playbook (`references/playbooks/<slug>.md`, new or updated)
and, if the user wants, open a pull request on `MTRCio/wp2next`. Client information never leaves the
machine: the scrub check must pass on every file before it is shown as ready, and every step that
touches GitHub waits for its own yes.

Usage: `wp2next contribute [<builder-or-theme-slug>]`

`$SKILL` = this skill's folder (SKILL.md §1). Run from inside the project repo (the one with
`wp2next.json`).

## Rules

- **Generic only.** No domain, URLs, project code, Local slug, repo/Vercel/Sanity/Studio names, IDs,
  tag IDs, emails, phone numbers, people's or business names, addresses, IPs, absolute paths, site
  copy, screenshots or secrets. Use SKILL.md §7 placeholders (`{DOMAIN}`, `{LOCAL_SLUG}`, `{code}`,
  `{DISPLAY_NAME}`, GTM-XXXXXXX).
- Write what was seen, with versions. Anything not checked first-hand is marked UNVERIFIED.
- One yes covers one action: fork, branch + commit, push + PR are separate questions.
- Never push to `MTRCio/wp2next` directly, never force-push, never touch the client's repo remote.
- Fork and clone into a scratch folder **outside** the client project, so no client file can be
  committed by accident.

## 1. Collect the notes

1. Read `.wp2next/notes/*.md` in the project (opened in `migrate` phase 1 for unmatched or stub
   builders), the project CLAUDE.md "Departures" and "Content" sections, and any feedback drafts in
   `.wp2next/feedback/` of type lesson. Ask the user what else they learned.
2. Pick the target slug: the playbook matched in phase 1 (`references/playbooks/index.md`), the notes
   file's name, or the argument. Lowercase with dashes (`elementor`, `acf-flexible-content`).
3. Decide **update** (a playbook with that slug exists: merge new bullets into its sections, update
   `Applies to` and `Last checked`) or **new** (copy `references/playbooks/_template.md`).
   Raise `Status` only by the definitions in `references/playbooks/index.md` (top of the file):
   **stub** = detection signals only, **draft** = one migration, **tested** = two or more
   migrations. One more migration moves a stub to draft, never straight to tested.

## 2. Draft the playbook

**Start from the newest upstream version, not the installed copy.** The installed skill may be
older than `main`; merging into it and copying the result over `main` would silently undo other
people's changes. For an update, fetch the current file (a plain public download; nothing is sent):

```bash
mkdir -p .wp2next/contrib/playbooks
curl -fsSL "https://raw.githubusercontent.com/MTRCio/wp2next/main/skills/wp2next/references/playbooks/<slug>.md" \
  -o .wp2next/contrib/base-<slug>.md \
  || cp "$SKILL/references/playbooks/<slug>.md" .wp2next/contrib/base-<slug>.md   # offline: installed copy
cp .wp2next/contrib/base-<slug>.md .wp2next/contrib/playbooks/<slug>.md
```

If the download failed, say that the base is the installed copy (version from
`$PY "$SKILL/scripts/version.py" installed`) and that step 5b re-checks it against `main`.

Work on `.wp2next/contrib/playbooks/<slug>.md`. Fill every template
section; delete the HTML comments. For each lesson write symptom → cause → fix, with the commands
that worked (paths relative to the repo, placeholders for site values). Keep it short: bullets, not
a story of the build. If the slug is new, also draft the row for `references/playbooks/index.md`
(signals → playbook → status) in `.wp2next/contrib/index-row.md`.

Ask the user for an optional public handle for "Contributed by" (default: leave it empty).

## 3. Scrub check (must pass)

```bash
$PY "$SKILL/scripts/scrub-check.py" .wp2next/contrib --project wp2next.json \
  --extra "<business name>" --extra "<owner or staff names>" --extra "<street, city, product names>"
```

- It checks the project's values (domain, code, displayName, localSlug, repo, studioHost,
  vercelProject, sanity projectId, tag IDs, form recipients, secret-store names), your user config's
  org/team names, emails, phone numbers, IPs, secret patterns, absolute home paths and real-looking
  tag IDs. Pass anything else identifying with `--extra`, and ask the user for more.
- Exit 1: replace each finding with a placeholder or remove it, then rerun until exit 0. `--redact`
  prints a replaced copy as a starting point. `--allow <handle>` only for the user's own public
  handle in "Contributed by".
- Then read the draft yourself once more: the script can't recognize a distinctive service,
  location or a quote of the client's copy.

## 4. Show the diff

- Update: `diff -u .wp2next/contrib/base-<slug>.md .wp2next/contrib/playbooks/<slug>.md` (against
  the base from step 2, so the diff shows only your additions)
- New: show the whole file, plus the index row.

Ask: "Open a pull request on MTRCio/wp2next with this?" Options: yes (go to 5) / edit / keep local
only (go to 6).

## 5. Pull request (with `gh`)

Check first: `gh auth status` and `gh repo view MTRCio/wp2next --json name`. If either fails, go to 6.

Each block below is one question and one yes.

**a. Fork and clone** into a scratch folder outside the project:

```bash
cd "$(mktemp -d)" && gh repo fork MTRCio/wp2next --clone && cd wp2next && pwd   # prints WORK
```
```powershell
$d = Join-Path ([IO.Path]::GetTempPath()) "wp2next-contrib-$(Get-Random)"; New-Item -ItemType Directory $d | Out-Null; Set-Location $d
gh repo fork MTRCio/wp2next --clone; Set-Location wp2next; (Get-Location).Path   # prints WORK
```

`gh` clones the fork into `wp2next/` with `origin` = the fork and `upstream` = MTRCio/wp2next, and
reuses an existing fork. Use the printed folder as `$WORK` in every later command (shell state does
not persist between calls). Then
`git -C "$WORK" fetch upstream`, then `git -C "$WORK" switch -c playbook/<slug> upstream/main`.

**b. Merge into the fork checkout, re-check, commit** (from the project folder; `cd` back to it if
your shell kept the `cd` from step a). The checkout is on `upstream/main`, so it is the true base:

```bash
T="$WORK/skills/wp2next/references/playbooks/<slug>.md"
# Update: is upstream still the base you drafted against?
diff -q .wp2next/contrib/base-<slug>.md "$T" && cp .wp2next/contrib/playbooks/<slug>.md "$T"
```

- **Same** (`diff -q` silent): the copy is safe; it only adds your changes.
- **Different** (upstream moved on, or the base was the installed copy): don't copy. Merge your new
  bullets into `$T` itself by editing it, keeping everything upstream has. Then rerun the scrub check
  on `$T`.
- **New slug:** `cp .wp2next/contrib/playbooks/<slug>.md "$T"` and add the index row to
  `$WORK/skills/wp2next/references/playbooks/index.md` by editing that file.

```bash
$PY "$WORK/skills/wp2next/scripts/scrub-check.py" "$WORK/skills/wp2next/references/playbooks" --project wp2next.json --extra "<same extras>"
git -C "$WORK" diff                    # the real review diff, against upstream/main: show it to the user
git -C "$WORK" add skills/wp2next/references/playbooks
git -C "$WORK" status --short          # only playbook files; anything else → stop and ask
git -C "$WORK" commit -m "playbook: <add|update> <slug>"
```

Show the user the `git -C "$WORK" diff` output before the commit question; if it removes anything
that isn't yours, stop and fix the merge.

The commit uses the user's own git identity. Don't add an email or name to the message.

**c. Push and open the PR**, with the repo's template (`$WORK/.github/PULL_REQUEST_TEMPLATE.md`)
filled in: what changed, status, versions in Evidence, the scrub-check line ticked, and the AI tool
line set to the tool you are running in. Tick "I have read every line of the diff" only after the
user says they have read it; ask them, and leave it unticked if they haven't (CONTRIBUTING.md,
"AI-assisted contributions"). Write the body to a file, scrub-check that file too, then:

```bash
git -C "$WORK" push -u origin playbook/<slug>
gh pr create --repo MTRCio/wp2next --head "<fork-owner>:playbook/<slug>" --base main \
  --title "playbook: <add|update> <slug>" --body-file "<pr-body.md>"
```

Print the PR URL. Leave `$WORK` in place and say where it is (the user may need it for review
changes).

## 6. Without `gh`, or "keep local only"

Leave the files in `.wp2next/contrib/` and tell the user how to send them:

1. Open `https://github.com/MTRCio/wp2next` and click **Fork**.
2. In the fork, go to `skills/wp2next/references/playbooks/`, choose **Add file → Create new file**
   and paste the contents of `.wp2next/contrib/playbooks/<slug>.md`. For an update, open the existing
   `<slug>.md`, click the pencil icon, and **add** your new bullets to its sections rather than
   pasting over it: the file on GitHub may have changed since your copy (compare it with
   `.wp2next/contrib/base-<slug>.md`).
3. For a new playbook, add the row from `.wp2next/contrib/index-row.md` to `index.md` the same way.
4. Commit to a new branch named `playbook/<slug>` and click **Create pull request**. Fill in the
   template it shows.

Or send it as an issue instead: `wp2next feedback lesson`.

## 7. Afterwards

Mark the project notes as contributed (a line at the top of `.wp2next/notes/<slug>.md`:
`Contributed: <YYYY-MM-DD>, PR <url or "local only">`). Nothing goes in `wp2next.json`.

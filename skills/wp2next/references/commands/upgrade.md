# wp2next upgrade [--to <version>] [--dry-run]

Upgrades an **existing project** that an older wp2next built (for example a 1.x build on Next 15)
to what the installed skill produces now (2.x: Next 16). Works on branch `wp2next/upgrade-<to>`,
proves nothing visible changed with a before/after capture of production builds, and leaves the
merge to the user. Edits code: yes, on that branch.

Not the same as `update` (which updates the wp2next skill itself). Run `update` first, then `upgrade`
in each project.

`--dry-run`: steps 1-2 only (show the plan, change nothing).

## 1. Versions and plan

1. **No `wp2next.json`** (a 1.x project): create it here, not through `status`. `init-project`
   writes the **installed** skill's version and names from your naming patterns, which is wrong for
   an older project and would make step 3 stop with "already current". So, from the repo root:
   ```bash
   C="$SKILL/scripts/config.py"
   $PY "$C" init-project --help | grep -q -- --legacy && L=--legacy || L=   # use the flag if this config.py has it
   $PY "$C" init-project wp2next.json --code <code> --domain <domain> --mode <pixel|faithful|facelift> $L
   $PY "$C" set wp2next.version 1.0.0 --project          # always, even with --legacy
   # the names the project really uses, read from the repo (never from naming patterns):
   git remote get-url origin                                  # → repo (the name after the owner)
   cat apps/web/.vercel/project.json .vercel/project.json 2>/dev/null   # → projectId/orgId; the project name is in the Vercel dashboard
   grep -nE 'studioHost|projectId' apps/studio/sanity.cli.ts           # → studioHost, sanity.projectId
   $PY "$C" set repo <name> --project; $PY "$C" set vercelProject <name> --project
   $PY "$C" set studioHost <host> --project; $PY "$C" set sanity.projectId <id> --project
   $PY "$C" set tracking.analytics ga4 --project; $PY "$C" set tracking.tagManager gtm --project   # 1.x always used both
   $PY "$C" validate --project
   ```
   Then add the tracking IDs it already has (`tracking.gtm`, `tracking.ga4`, tags) and the forms
   setup (step 7). `wp2next status` only creates `wp2next.json` when it is missing, so running it afterwards (to fill `phases`) keeps this version.
   See the 2.0.0 Migration notes in `$SKILL/CHANGELOG.md`.
2. `from` = `config.py get wp2next.version` (run from the repo root). A `wp2next.json` without it
   predates version tracking: treat it as `1.0.0`.
   `to` = `--to`, else the installed skill's version (`$PY "$SKILL/scripts/version.py" installed`;
   it matches `metadata.version` in `$SKILL/SKILL.md` and the top release in `$SKILL/CHANGELOG.md`).
   Compare with `version.py compare <from> <to>`.
3. `from` == `to`: before saying the project is current, check the code agrees. Signs of an older
   build: `next` below 16 in `apps/web/package.json`, an `apps/web/src/app/dev/` route, a single
   `src/lib/forms.ts`, `FORMS_PROVIDER` in `.env.example`, no `packages/brand`, a root `packageManager`
   below `pnpm@11`, no `.nvmrc` with `24`. If any is there,
   `wp2next.version` was written by a newer tool than the code (typically `status` creating
   `wp2next.json` for an old project): tell the user, set it to the version the code matches
   (`1.0.0` for a Next 15 build), and go on. Otherwise say the project is current and stop.
   `from` > `to`: the skill is older than the project; tell the user to run `wp2next update` and stop.
4. Optional freshness check: if `version.py latest` is newer than `to`, offer `wp2next update` first.
5. Read every release after `from` up to and including `to`, oldest first
   (`version.py changelog --since <from>`, or `$SKILL/CHANGELOG.md` directly).
   Collect each release's **Migration notes** (config-key changes, changed reference scripts,
   manual steps). Write the plan to `.wp2next/upgrade/<to>/plan.md`:
   - releases covered, and the migration notes in order;
   - the toolchain step in §4b when the project is not on Node 24 + pnpm 11 yet (any `from` below
     2.0.0, or a root `packageManager` below `pnpm@11`, or no `.nvmrc` with `24`);
   - the stack checklist in §6 when the jump crosses Next 15 → 16 (any `from` below 2.0.0);
   - the reference files that changed (§8);
   - the time this usually takes (an hour or two for a typical marketing site, longer if the
     capture diff finds problems).
6. Show the plan. Wait for a yes before touching anything.

## 2. Preconditions

- Inside the project repo (`wp2next.json` at the root). `$S` = `$PY "$SKILL/scripts/secrets.py"` (SKILL.md §1).
- Clean tree (`git status --porcelain` empty); on the default branch and up to date (ask before
  `git pull --ff-only`). Never stash or discard for the user.
- `pnpm lint`, `pnpm typecheck` and `$S run -- pnpm build` pass **before** the upgrade, so later
  failures belong to the upgrade. If they fail, stop and report; fixing the old build is a separate
  task.
- Node: `node --version` is v24.x (the target; a pnpm 9 / Node 22 project builds on Node 24 too, so
  the §4 baseline can run on it). pnpm: a global pnpm 11 (`npm install -g pnpm@11.10.0`) runs the
  version a project pins in `packageManager`, so before §4b `pnpm -v` in the repo prints the old pin
  (e.g. 9.15.0) and the baseline uses it. A recent global pnpm 9 or 10 switches the same way (checked
  2026-12: a global 9.15 printed 11.10.0 in a pnpm 11 project), so `pnpm -v` inside a repo says
  nothing about the global install; check it outside (`pnpm -v` run from the home folder) and install pnpm 11
  globally first.
- Production is not touched until the user merges. Say so.

## 3. Branch and refresh the parity tooling

```bash
git switch -c wp2next/upgrade-<to> && mkdir -p .wp2next/upgrade/<to>
```

Update the **measuring** scripts first, so the before and after captures use the same tools:
`capture.ts`, `parity.ts`, `compare.py`, `inspect.ts`, `shot.ts`, `probe.ts` in `apps/web/scripts/`.
For each one, follow §8 (diff, ask, merge). Keep the project's `BASE`, `PROBES` and `pages.ts` list.
Commit: `upgrade: refresh parity tooling`. These run under `tsx`, not Next, so they work on the old
stack. Then record the baseline commit (site code unchanged, new tooling):
`git rev-parse HEAD > .wp2next/upgrade/<to>/base-sha`.

## 4. Baseline: the current site, production build

Never compare `next dev` output (Next 16 can order CSS differently in dev and prod).

```bash
SKILL=<abs skill path>; U=.wp2next/upgrade/<to>; D=$(date +%F)
$S run -- pnpm --filter ./apps/web build > $U/build-before.txt 2>&1 || echo "BUILD FAILED: see $U/build-before.txt"
$S run -- pnpm --filter ./apps/web exec next start -p 3100           # background; note how to stop it
pnpm --filter ./apps/web exec tsx scripts/capture.ts --base=http://localhost:3100 --out=pre-upgrade
# routes + head tags: Appendix B with BASE=http://localhost:3100 OUT=$U/routes-before.tsv
node "$SKILL/scripts/lighthouse.mjs" --base http://localhost:3100 --label next-pre-upgrade   # → .wp2next/lighthouse/next-pre-upgrade-<date>.json
```

- `pixel` / `faithful`: score the baseline against WordPress without capturing again:
  replace `apps/web/parity/next` with `apps/web/parity/pre-upgrade`, then score: `$PY -c "import shutil;shutil.rmtree('apps/web/parity/next',ignore_errors=True)"`,
  `$PY "$SKILL/scripts/fsutil.py" copy-tree apps/web/parity/pre-upgrade apps/web/parity/next`, then `pnpm --filter ./apps/web exec tsx scripts/parity.ts`,
  then copy `apps/web/parity/report.json` to `$U/parity-before.json`.
- `facelift`: run content parity (`apps/web/scripts/content-parity.py`) and save its output to
  `$U/content-parity-before.txt`.
- Stop the server. Record in `plan.md` the base SHA, the time of the capture, and that Sanity content
  may change while you work (see §9, "content changed").
- Lighthouse runs from the repo root, reads pages from `apps/web/scripts/pages.ts`, and needs
  `lighthouse` and `chrome-launcher` in the project (`pnpm add -D -w lighthouse chrome-launcher`;
  ask first if they are missing). Use the same flags for the after run. Compare with Appendix C.

## 4b. Toolchain: Node 24 and pnpm 11 (from pnpm 9 / Node 22 projects)

Projects built by wp2next before 2.0.0 pin `pnpm@9.15.0`, `.nvmrc` 22 and `engines.node` `>=22.13`.
Move them to the current toolchain on the upgrade branch, before the codemods (which run through
`pnpm dlx`). The rules are the ones in `migrate.md` phase 3 → "Toolchain". From the repo root:

1. **Pins.** Root `package.json`: `"packageManager": "pnpm@11.10.0"` and
   `"engines": {"node": ">=24 <25"}`. `apps/web/package.json` (the deployed app; Vercel's Root
   Directory is `apps/web` and it reads Node from that package): the same `engines` (replace an old
   `>=22.13`). `.nvmrc`: `24`. Delete any other Node pin (`.node-version`, a `volta` block, an
   `engines` in any other package). `pnpm -v` in the repo now prints 11.10.0. No `.gitattributes`
   yet: add the one in `references/scaffold.md`, commit it, then `git add --renormalize .` and commit
   again (line endings only; the parity re-check is unaffected).
2. **Settings move to `pnpm-workspace.yaml`.** pnpm 11 no longer reads the `"pnpm"` field of
   `package.json` (it warns "no longer read" and ignores it; checked 2026-12 with 11.10.0). Move
   `pnpm.overrides`, `pnpm.patchedDependencies` and similar keys to top-level keys in
   `pnpm-workspace.yaml`; replace `onlyBuiltDependencies` / `ignoredBuiltDependencies` with
   `allowBuilds` (`true` / `false`, one reason per entry). Move pnpm settings out of a project
   `.npmrc` the same way. Drop hoisting settings (`shamefully-hoist`, `node-linker=hoisted`, broad
   `publicHoistPattern`); if something then fails to import, declare it in the importing package.
   A project `.npmrc` auth line with `${VAR}` is dropped by pnpm 11: registry auth belongs in the
   user-level `~/.npmrc` (wp2next sites need none).
3. **Catalog and links.** Add a `catalog:` to `pnpm-workspace.yaml` for third-party dependencies used
   by more than one package (`react`, `react-dom`, `next`, `typescript`, `@types/node`, `@types/react`,
   `@types/react-dom`, `sanity`, `@sanity/client`, `next-sanity`, `styled-components`, `eslint`,
   `eslint-config-next`, `tsx`, `dotenv`; template in `migrate.md` phase 3) and switch those
   `package.json` entries to `"catalog:"` by editing them (or `pnpm pkg set`), then `pnpm install`.
   Don't use `pnpm add <dep>@catalog:` for this: pnpm 11 rewrites the catalog entry to the resolved
   version and keeps an exact pin from the old entry. Internal packages are `"workspace:*"`.
   `@types/node` is `^24` (through the catalog). `@sanity/client` is `^8` (the major sanity 6 uses;
   two majors in one tree break `seed.ts` typecheck), `styled-components` `^6.1.15`.
4. **Lockfile and builds.** `rm -rf node_modules apps/*/node_modules packages/*/node_modules`, then
   `pnpm install`. pnpm 11 regenerates `pnpm-lock.yaml`. If it exits 1 with
   `ERR_PNPM_IGNORED_BUILDS`, it has written `<pkg>: set this to true or false` under `allowBuilds`:
   decide each one (the scaffold's set is `esbuild: true`, `sharp: false`, `unrs-resolver: false`),
   add the reason, and run `pnpm install` again until it exits 0. Delete any `package-lock.json` or
   `yarn.lock`; `pnpm-lock.yaml` is the only lockfile.
5. **npx → pnpm dlx.** In project scripts, docs and `CLAUDE.md`: `npx <tool>` → `pnpm dlx <tool>` for
   one-off tools, `pnpm exec <bin>` (or `pnpm --filter <pkg> exec`) for installed ones such as `tsx`.
6. **Vercel and CI.** Remove any Install Command override in the Vercel project (Settings → Build and
   Deployment) and any Node.js Version override that is not 24.x: Vercel takes pnpm from
   `packageManager` and Node from `apps/web/package.json` `engines.node`. A CI workflow uses `actions/setup-node` with
   `node-version-file: .nvmrc` and `pnpm install --frozen-lockfile` (snippet in `references/infra.md`
   → "Node, pnpm and CI").
7. `pnpm lint`, `pnpm typecheck` and `$S run -- pnpm build` pass. Commit:
   `upgrade: Node 24 and pnpm 11`. The §9 capture diff covers this change too.

## 5. Codemods

From `apps/web`:

```bash
npm view next version                     # the latest stable
pnpm dlx @next/codemod@canary upgrade latest --yes
```

- If `npm view next version` is a newer **major** than the one `to` was built for (the CHANGELOG
  names it; 2.x = Next 16), don't use `latest`: stop and ask. The skill hasn't been checked against it.
- `upgrade` switches the config to top-level `turbopack`, `next lint` to the ESLint CLI, middleware to
  `proxy`, removes `unstable_` prefixes and `experimental_ppr`. It does **not** run the async
  Request API codemod.
- Async Request APIs: if any page, layout, route handler or `generateMetadata` reads `params`,
  `searchParams`, `cookies()`, `headers()` or `draftMode()` without `await` (for example
  `grep -rnE "[^a-zA-Z]params\.[a-zA-Z]|searchParams\.[a-zA-Z]|cookies\(\)\.|headers\(\)\." src` and a
  `params:` type that is not a `Promise`), run
  `pnpm dlx @next/codemod@canary next-async-request-api .` and review every change.
- Read the codemod diff before committing. Commit: `upgrade: next codemods`.

## 6. Next 16 checklist (from wp2next < 2.0.0)

Apply each item that applies; skip the rest and say why. New projects get all of this from
`migrate.md` phase 3. Sources: https://nextjs.org/docs/app/guides/upgrading/version-16 and
https://nextjs.org/docs/app/guides/upgrading/codemods (checked 2026-12).

**Lint and scripts**
- `next lint` is gone and `next build` no longer lints. `apps/web/package.json`:
  `"lint": "eslint . && pnpm check-styles"` (keep whatever runs `check-styles.mjs` today),
  `"typecheck": "next typegen && tsc --noEmit"`. Drop every `--turbopack` flag.
- Replace the codemod's `FlatCompat` config with `apps/web/eslint.config.mjs`:
  ```js
  import { defineConfig, globalIgnores } from 'eslint/config'
  import nextVitals from 'eslint-config-next/core-web-vitals'
  import nextTs from 'eslint-config-next/typescript'
  export default defineConfig([
    ...nextVitals,
    ...nextTs,
    { rules: {
      '@next/next/no-img-element': 'off',        // shared <Img> via getImageProps
      '@next/next/no-page-custom-font': 'off',   // fonts via <link> for parity
      '@next/next/no-css-tags': 'off',
      '@next/next/google-font-display': 'off',
    } },
    globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
  ])
  ```
- CI and checkpoints now run `pnpm lint` separately from `pnpm build`. Update any CI workflow.

**`next.config.ts`**
- Remove if present: `eslint`, `experimental.turbopack`, `experimental.dynamicIO`,
  `experimental.useCache`, `experimental.ppr`, `amp`, `serverRuntimeConfig`, `publicRuntimeConfig`,
  `images.domains`, `devIndicators.{appIsrStatus,buildActivity,buildActivityPosition}`.
- `images.qualities: [75]`, plus any other `quality` the `<Img>` component passes (an unlisted
  quality returns 400 from `/_next/image`).
- Leave `cacheComponents` off (default). It keeps `export const revalidate = 3600` working.
  Adopting it later is a separate, opt-in change (`optimize caching --cache-components`).
- `agentRules`: ask the user. Keep it on and commit `apps/web/AGENTS.md` (Recommended: agents get
  version-matched Next docs), or set `agentRules: false`.
- Keep `trailingSlash`, `devIndicators: false`, `transpilePackages`, `remotePatterns`, `redirects()`.

**Code**
- `<Img>`: if it forwards `priority` to `getImageProps`, change it to `preload` (or
  `loading="eager"`). Keep stripping `style`.
- `middleware.ts` → `proxy.ts` with `export function proxy` (the codemod does this; check it).
- `revalidateTag(tag)` → `revalidateTag(tag, 'max')`. `revalidatePath` is unchanged, so
  `/api/revalidate` needs nothing else.
- If the ported CSS sets `scroll-behavior: smooth` on `html`, add `data-scroll-behavior="smooth"`
  to `<html>` in the root layout.
- Parallel routes: every `@slot` needs a `default.tsx` (wp2next sites rarely have any).
- `check-styles.mjs` (new version, §8) flags CSS Modules features Turbopack doesn't support:
  standalone `:global`/`:local`, `@value`, `:import`/`:export`, `composes` from a non-module file.
  Fix each by hand (`:global(...)` function form; rename shared plain `.css` to `.module.css`).
- Playwright or parity selectors must not match hashed CSS Module class names (Next 16.4 shortens
  them in production). Use `[data-parity=…]` attributes.

**Package versions** (checked 2026-12; use the CHANGELOG's pins if they differ):

```bash
pnpm --filter ./apps/web add next@^16.4.6 react@^19.3.1 react-dom@^19.3.1 next-sanity@^13.5.1
pnpm --filter ./apps/web add -D eslint@^9 eslint-config-next@^16.4.6 typescript@^6.0.3 @types/react@^19.3.3 @types/react-dom@^19 @types/node@^24
# only if already a dependency:
pnpm --filter ./apps/web add @next/third-parties@^16.4.6
```

- TypeScript **6**, not 7 (7 breaks `eslint-config-next`).
- With the §4b catalog in place, set these versions in `pnpm-workspace.yaml` → `catalog`, keep the
  `package.json` entries at `"catalog:"` and run `pnpm install` (not `pnpm add next@catalog:`, which
  rewrites the catalog entry to the resolved version).
- Other workspace packages that depend on `next` or `next-sanity` (check `packages/*/package.json`)
  get the same versions.
- Node is pinned in `engines.node` (`>=24 <25`, §4b) in the root and `apps/web` `package.json`
  only; no `engines` in any other package.
- Studio (`apps/studio`) and `sanity` versions change only when the migration notes say so
  (`sanity-studio-upgrade` from the Sanity toolkit helps; see `references/companions.md`).
- `pnpm install`, then commit: `upgrade: Next 16 config and dependencies`.

## 6b. Layout changes in 2.0.0 (apply each one whose trigger is present)

These go by what the project contains, not by `from`, because projects built while 2.0.0 was in
development may have some and not others. Each is one question and one commit.

**a. `/dev` → `/components/`** (trigger: `apps/web/src/app/dev/` exists). The component library is
an unlinked internal route, so it moves without a redirect.
```bash
git mv apps/web/src/app/dev apps/web/src/app/components
grep -rnI --exclude-dir=node_modules --exclude-dir=.next -e '/dev/' -e '"/dev"' -e 'app/dev' -e ENABLE_DEV_ROUTE \
  apps/web CLAUDE.md docs 2>/dev/null | grep -v '/dev/null'  # fix every hit by hand
```
- Gate: replace the `ENABLE_DEV_ROUTE` check with `routeEnabled("components")` from `lib/site.ts`
  (helper, layout and `next.config.ts` additions in `references/brand/brand-guide-routes.md`). The default
  changes: on in development and preview, off in production. If production had
  `ENABLE_DEV_ROUTE=1`, ask whether to set `WP2NEXT_COMPONENTS_ROUTE=on` there; then remove
  `ENABLE_DEV_ROUTE` from Vercel env (confirm first).
- `robots.ts`: disallow `/components/` instead of `/dev/` (not `/brand/`; see the routes reference).
  `next.config.ts` `headers()`: add the `X-Robots-Tag` rules from the same reference.
- `apps/web/scripts/check-styles.mjs`: its allow-list names the **route folder**
  `src/app/components/`, not the shared `src/components/` (taking the new version in §8 does this).
- `config.py set routes.components auto --project`.
- Check: production build answers 404 on `/components/`, `pnpm dev` answers 200, both with
  `X-Robots-Tag: noindex, nofollow`.

**b. Forms: one adapter → destinations** (trigger: `src/lib/forms.ts` is a single file, or
`forms.provider` is set, or `FORMS_PROVIDER` is in the secret store).
- Config: `config.py validate --project` migrates `forms.provider` to `forms.destinations` (the old
  key stays as a deprecated alias). If it doesn't on this version, set it yourself:
  `config.py set forms.destinations '["<old provider>"]' --project`. Then ask, recommendation first:
  **Add Resend as the email safety net (Recommended when the only destination is a CRM or a
  webhook)** · **Keep the current destination only**.
- Code: replace `src/lib/forms.ts` with the folder `src/lib/forms/` from `references/forms/` (§8;
  guide `references/forms.md`), keeping the project's form types, fields and subjects, and take the
  new `route.ts`. Generate `config.ts`: `config.py forms-config --project --out
  apps/web/src/lib/forms/config.ts`.
- Env, through the secret store (values never printed): `secrets.py list` to see what exists;
  the destinations now come from `forms.destinations` in the generated `config.ts`, and an env
  `FORMS_PROVIDER` (or `FORMS_DESTINATIONS`) **overrides** them. So, confirming each step: remove
  `FORMS_PROVIDER` from Vercel's Preview environment before pushing the branch (`vercel env rm
  FORMS_PROVIDER preview`), from Production when the user merges, and from the secret store
  (`secrets.py` backend's own delete, see `references/secrets.md`) once a real submission arrived.
- **HubSpot via `HUBSPOT_PORTAL_ID` / `HUBSPOT_FORM_GUID`** (the 2.0 pre-release adapter): the new
  adapter reads the portal from a service key instead. The client creates the key
  (`references/infra.md` → Forms destinations → HubSpot) and stores it with `secrets.py put
  HUBSPOT_SK`; move each GUID into `forms.hubspot.forms` (`{"<formType>":{"guid":"…","mode":"form"}}`,
  `form` keeps today's behavior), regenerate `lib/forms/config.ts`, then drop the two old variables.
- Test locally with `secrets.py run -- env FORMS_TO=delivered@resend.dev pnpm dev`; the preview test <!-- scrub-check: allow (Resend public test inbox) -->
  in §10 is a real submission (ask first).

**c. Brand package** (trigger: no `packages/brand`). Optional; ask: **Add the brand package and the
`/brand/` guide now (Recommended if the client wants a brand guide or a generated DESIGN.md)** ·
**Skip**. On yes: scaffold it as `migrate.md` phase 3 describes, seed it as phase 5 describes (from
the project's `tokens.css` and logo files; status "Proposed", font licenses "unconfirmed"), add
`docs/brand-signoff.md`, the `/brand/` route and its `headers()` rule, `pnpm brand` and the brand
check in `pnpm lint`. A new root `DESIGN.md` must not overwrite a hand-written one: if the project
already has a root `DESIGN.md`, move it to `apps/web/DESIGN.md` first (ask). Brand changes add no
pixels to existing pages, so parity is unaffected.

**d. `.gitignore`** (trigger: lines missing): add the phase 3 entries for brand originals, font
files and generated `.wp2next/` folders (`migrate.md` phase 3). Check `git ls-files` for a font file
or an original that is already committed and ask before removing it from git.

## 7. Config migrations

1. `$PY "$SKILL/scripts/config.py" validate --project wp2next.json`. Fix each error it reports;
   never `--force`.
2. Apply the migration notes' config changes in order with `config.py set` / `unset`. Never
   hand-edit secrets into either file.
3. `parity.signedOff`: a project from before 2.0.0 has no such key. If `phases.9` is `done`, ask the
   user who signed parity off and when, and set it (`config.py set parity.signedOff
   '{"date":"<YYYY-MM-DD>","by":"<name>"}' --project`). Otherwise leave it unset.
4. Also validate the user config (`config.py validate`); `update` normally did this already.
5. Commit: `upgrade: wp2next.json migrations`.

## 8. Reference files: diff and ask, file by file

The project holds copies of skill files. Compare each copy with the new version and ask per file.

| Skill file | Project copy | Project-specific parts to keep |
|---|---|---|
| `references/capture.ts` | `apps/web/scripts/capture.ts` | `BASE`, `PROBES`, slider freezes |
| `references/pages.ts` | `apps/web/scripts/pages.ts` | The whole `PAGES` list (never overwrite) |
| `references/parity.ts`, `compare.py`, `inspect.ts`, `shot.ts`, `probe.ts` | `apps/web/scripts/` | Usually none |
| `references/check-styles.mjs` | `apps/web/scripts/check-styles.mjs` | Any project allow-list |
| `references/forms/*.ts` (`route.ts` → the contact route) | `apps/web/src/lib/forms/*.ts` + `apps/web/src/app/api/contact/route.ts` (older projects: one `src/lib/forms.ts` from `references/contact-route.ts`, see §6b b) | Form types, fields, subjects. `config.ts` is regenerated, not diffed (`config.py forms-config --check`) |
| `references/brand/design-md.mjs` | `packages/brand/scripts/design-md.mjs` | Usually none (`tokenPrefix` comes from the brand JSON) |
| `references/brand/brand-guide-routes.md` | `apps/web/src/app/brand/**` | Guide copy, sections the client added |
| `references/seed-upsert.ts` | `packages/sanity/scripts/seed.ts` | All content mapping (merge helpers only) |
| `references/export-wp.py` | `scripts/export-wp.py` | Usually none (only needed if re-exporting) |
| `references/check-queries.ts`, `extract-fixtures.ts`, `probe-diff.py` | wherever phase 3/6 put them (`git ls-files` by name) | Query names |
| `references/CLAUDE.template.md` | `CLAUDE.md` | Everything project-specific; update only the generic sections (stack line "Next 16", lint note, Forms, Brand, route switches) |
| `references/process-rules.md` (block between `wp2next:rules:start` and `:end`) | `CLAUDE.md` → Process rules | Nothing: replace the whole block, `{BP}` → the breakpoint. Older CLAUDE.md files have no markers: replace the section's bullets and add the markers |
| `references/gtm-container.py` output | `docs/analytics/` | Regenerate with `wp2next tracking` instead of diffing |

For each file:

```bash
diff -u <project copy> "$SKILL/references/<file>"
```

- Identical: skip.
- Changed upstream only (the project never edited it): show the diff summary; ask "take the new
  version?" (Recommended: yes).
- Both changed: show both sides; propose a merge that takes the upstream fix and keeps the project
  parts in the table; ask "merge / keep mine / take new".
- Split files (contact route): compare function by function; never lose the project's form config.
- Record each decision in `plan.md`. Commit per file or small group: `upgrade: refresh <file>`.

## 9. Check and re-verify

1. `pnpm lint`, `pnpm typecheck` and `$S run -- pnpm build`. Fix what the upgrade broke. If the
   Studio changed: `pnpm --filter ./apps/studio build`.
2. Production build of the branch, same port, same commands as §4, `--out=post-upgrade`, routes to
   `$U/routes-after.tsv`, Lighthouse with `--label next-post-upgrade`.
3. **Capture diff:** Appendix A with `A=pre-upgrade B=post-upgrade` (from the repo root).
4. **Routes and head tags:** `diff $U/routes-before.tsv $U/routes-after.tsv` must be empty (same
   status, redirect target, title, description, canonical, robots and H1 count for every URL).
5. **Internal routes:** on the production build `/components/` (and `/brand/`, unless switched on)
   answer 404 and send `X-Robots-Tag: noindex, nofollow`; neither is in `/sitemap.xml`.
   `pnpm lint` includes the brand check if 6b c added the package.
6. **WP parity** (`pixel` / `faithful`): same trick with `post-upgrade` (copy
   `post-upgrade` over `next` the same way, then `parity.ts`); no page's height
   delta or diff % may be worse than `$U/parity-before.json`. `facelift`: content parity output equals the before file.
7. **Lighthouse:** Appendix C on the two files. No drop in Accessibility or SEO on any page; any
   Performance drop over 3 points gets explained before merging.

Pass rules by mode:

| Mode | Capture diff | Routes/head diff |
|---|---|---|
| `pixel` | `PASS` required. `CHECK` lines must be anti-aliasing only (look at each diff image) | Empty |
| `faithful` | Each `FAIL` fixed, or shown to the user and approved as a departure | Empty |
| `facelift` | Same as faithful | Empty |

When the capture diff fails, the usual Next 16 causes, in order:
1. CSS Module order now follows import order (and can differ dev vs prod): give the competing rules
   one owner, or `@import` the module that must come first.
2. Lightning CSS rounds to 5 decimals (`line-height: 1.4705882353` → `1.47059`): use the value WP
   wrote, not a long computed one.
3. Scroll behavior on navigation (`data-scroll-behavior`), image quality coercion (`qualities`),
   `minimumCacheTTL` (only if image URLs are not content-hashed).
4. A font or stylesheet `<link>` that lint "fixed": revert it (the lint rules are off for a reason).

**Content changed?** If a diff points at copy or images that editors changed in Sanity between the
two captures, rebuild the baseline from the base SHA and capture both back to back:
`git worktree add ../<repo>-baseline $(cat $U/base-sha)`, install, build, start on 3101, capture
`--out=pre-upgrade`; then capture the branch again.

## 10. Preview, report, record

1. Ask before pushing: `git push -u origin wp2next/upgrade-<to>`. Vercel builds a preview. Check the
   build log (Node 24.x, pnpm 11.10.0, no lint step), open the preview, click through the menu, one post and the
   contact page. Sending a test form is a real submission: ask first.
2. Write `$U/report.md`: versions, plan items done or skipped (with reasons), codemod summary,
   dependency changes, per-file decisions from §8, check results, capture diff result, routes diff,
   Lighthouse before/after table, departures approved, and anything left for the user.
3. Record on the branch:
   - `config.py set wp2next.version <to> --project`
   - `config.py set lighthouse.lastRun <YYYY-MM-DD> --project`
   - CLAUDE.md: stack line, "Current state" (upgraded to wp2next `<to>` on `<date>`), approved
     departures (`- <what> — <why> — approved by <name> — <YYYY-MM-DD>`, mirrored in
     `wp2next.json` `departures[]`).
   - Commit: `upgrade: wp2next <to>`.
4. Ask before opening a pull request (`gh pr create --fill` or with the report as the body). The user
   merges. Never merge for them.
5. After the merge: the production deploy builds from the new branch. Check it once (home page,
   `/sitemap.xml`, one Studio edit reaching the site through `/api/revalidate`).
6. Offer `wp2next optimize` if `parity.signedOff` is set: Next 16 enables `next-bundle-optimizer`,
   `next-dev-loop` and `next-devtools-mcp`.

**Rollback:** before merging, delete the branch; production never changed. After merging, Vercel's
instant rollback to the previous deployment (`vercel rollback` or the dashboard) is an external
action: confirm first. Then revert the merge commit on the default branch.

---

## Appendix A: compare two captures of the same site

Used by `upgrade` (§9) and `optimize` (§7). Compares `apps/web/parity/<A>/` with
`apps/web/parity/<B>/` (both from `capture.ts --out=<label>`, same widths): document heights, probe
boxes (tolerance 0.5px), probe computed styles, and pixels (`FAIL` above 0.1% of a page, `CHECK` for
any smaller difference). Diff images go to `apps/web/parity/diff-<A>-vs-<B>/`. Exit 1 on any `FAIL`.
Needs `pixelmatch` and `pngjs`, which the parity tooling already installs. Run from the repo root;
`pnpm --filter ./apps/web exec` runs it in `apps/web` with that package's dependencies:

```bash
A=pre-upgrade B=post-upgrade
pnpm --filter ./apps/web exec node --input-type=module - "$A" "$B" <<'EOF'
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
const [A, B] = process.argv.slice(2);
const R = "parity", OUT = join(R, `diff-${A}-vs-${B}`);
const ma = JSON.parse(readFileSync(join(R, A, "measurements.json"), "utf8"));
const mb = JSON.parse(readFileSync(join(R, B, "measurements.json"), "utf8"));
const fail = [], warn = [];
for (const [k, pa] of Object.entries(ma)) {
  const pb = mb[k];
  if (!pb) { fail.push(`${k}: missing in ${B}`); continue; }
  if (pa.docHeight !== pb.docHeight) fail.push(`${k}: docHeight ${pa.docHeight} -> ${pb.docHeight}`);
  for (const [p, va] of Object.entries(pa)) {
    if (p === "docHeight") continue;
    const vb = pb[p];
    if (!vb) { fail.push(`${k} ${p}: probe missing in ${B}`); continue; }
    const d = Math.max(...va.box.map((n, i) => Math.abs(n - vb.box[i])));
    if (d > 0.5) fail.push(`${k} ${p}: box moved ${d}px`);
    for (const [s, v] of Object.entries(va)) if (s !== "box" && v !== vb[s]) fail.push(`${k} ${p}: ${s} ${v} -> ${vb[s]}`);
  }
}
for (const w of readdirSync(join(R, A)).filter((d) => /^\d+$/.test(d))) {
  mkdirSync(join(OUT, w), { recursive: true });
  for (const f of readdirSync(join(R, A, w)).filter((f) => f.endsWith(".png"))) {
    const fb = join(R, B, w, f);
    if (!existsSync(fb)) { fail.push(`${w}/${f}: missing in ${B}`); continue; }
    const a = PNG.sync.read(readFileSync(join(R, A, w, f))), b = PNG.sync.read(readFileSync(fb));
    if (a.width !== b.width || a.height !== b.height) { fail.push(`${w}/${f}: size ${a.width}x${a.height} -> ${b.width}x${b.height}`); continue; }
    const d = new PNG({ width: a.width, height: a.height });
    const n = pixelmatch(a.data, b.data, d.data, a.width, a.height, { threshold: 0.1 });
    const pct = +((n / (a.width * a.height)) * 100).toFixed(3);
    if (n) writeFileSync(join(OUT, w, f), PNG.sync.write(d));
    if (pct > 0.1) fail.push(`${w}/${f}: ${pct}% pixels differ`);
    else if (n) warn.push(`${w}/${f}: ${pct}% pixels differ (anti-aliasing? look at ${OUT}/${w}/${f})`);
  }
}
console.log(fail.length ? `FAIL (${fail.length})\n  ${fail.join("\n  ")}` : "PASS: no layout, style or pixel change above tolerance");
if (warn.length) console.log(`CHECK (${warn.length})\n  ${warn.join("\n  ")}`);
process.exit(fail.length ? 1 : 0);
EOF
```

## Appendix B: routes and head tags snapshot

One tab-separated line per URL in `content/urls.txt`: status, path, redirect target (redirects are
not followed), `<title>`, meta description, canonical, robots, H1 count. Run from the repo root with
`BASE` and `OUT` set; compare two snapshots with `diff`.

```bash
BASE=http://localhost:3100 OUT=.wp2next/upgrade/<to>/routes-before.tsv
$PY - "$BASE" content/urls.txt "$OUT" <<'EOF'
import html, re, sys, urllib.error, urllib.request
base, urls, out = sys.argv[1].rstrip("/"), sys.argv[2], sys.argv[3]
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
op = urllib.request.build_opener(NoRedirect)
def meta(doc, pat):
    m = re.search(pat, doc, re.I | re.S)
    return html.unescape(re.sub(r"\s+", " ", m.group(1))).strip() if m else "-"
rows = []
for path in [l.strip() for l in open(urls) if l.strip() and not l.startswith("#")]:
    try:
        r = op.open(base + path, timeout=30); code, loc, doc = r.status, "-", r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        code, loc, doc = e.code, e.headers.get("Location", "-"), ""
    except Exception as e:
        code, loc, doc = "ERR", type(e).__name__, ""
    rows.append("\t".join(str(x) for x in [code, path, loc.replace(base, ""),
        meta(doc, r"<title[^>]*>(.*?)</title>"),
        meta(doc, r'<meta[^>]+name=["\']description["\'][^>]*content=["\'](.*?)["\']'),
        meta(doc, r'<link[^>]+rel=["\']canonical["\'][^>]*href=["\'](.*?)["\']'),
        meta(doc, r'<meta[^>]+name=["\']robots["\'][^>]*content=["\'](.*?)["\']'),
        len(re.findall(r"<h1[\s>]", doc, re.I))]))
open(out, "w").write("\n".join(rows) + "\n")
print(f"{len(rows)} URLs -> {out}; non-2xx/3xx: {sum(1 for r in rows if not r[:1] in '23')}")
EOF
```

## Appendix C: compare two Lighthouse runs

Prints one row per page and form factor (scores 0-100; LCP and TBT in ms; CLS unitless) with the
change, and exits 1 if Accessibility or SEO dropped anywhere or Performance dropped more than 3
points. Run from the repo root with the two files `scripts/lighthouse.mjs` wrote:

```bash
$PY - .wp2next/lighthouse/next-pre-upgrade-<date>.json .wp2next/lighthouse/next-post-upgrade-<date>.json <<'EOF'
import json, sys
a, b = (json.load(open(f)) for f in sys.argv[1:3])
bad, keys = [], ["perf", "a11y", "bp", "seo", "lcp", "cls", "tbt"]
print("page\tform\t" + "\t".join(keys))
for page, forms in a["pages"].items():
    for form, x in forms.items():
        y = b["pages"].get(page, {}).get(form)
        if not y or x.get("error") or y.get("error"):
            bad.append(f"{page} {form}: missing or errored in one run"); continue
        cells = []
        for k in keys:
            u, v = x.get(k), y.get(k)
            cells.append("-" if u is None or v is None else f"{v} ({v - u:+.3g})")
            if u is None or v is None: continue
            if k in ("a11y", "seo") and v < u: bad.append(f"{page} {form}: {k} {u} -> {v}")
            if k == "perf" and v < u - 3: bad.append(f"{page} {form}: perf {u} -> {v}")
        print(f"{page}\t{form}\t" + "\t".join(cells))
print("\n".join(["BLOCK:"] + bad) if bad else "OK: no accessibility/SEO drop, no performance drop over 3")
sys.exit(1 if bad else 0)
EOF
```

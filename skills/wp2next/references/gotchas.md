# Gotchas (learned the hard way)

Moved here from SKILL.md. Read before phase 3 and again whenever something behaves oddly. Plain-language
versions of the most common ones are in `docs/guides/troubleshooting.md`.

- **`pnpm --filter @{code}/studio run deploy`.** `deploy` is a built-in pnpm command, so leaving out
  `run` fails with `ERR_PNPM_INVALID_DEPLOY_TARGET`. Source `apps/studio/.env` first.
- **Pick the Studio host before the first deploy.** Set `studioHost: "{STUDIO_HOST}"` up front, so the
  Studio lives at `{STUDIO_HOST}.sanity.studio` under the name you want to keep.
  Renaming later means `sanity undeploy`, clearing `deployment.appId`, redeploying (new appId) and swapping the CORS origin
  (one build had to do this).
- **The Studio CORS origin must be added explicitly.** Deploying to `*.sanity.studio` does not add it,
  and credentialed calls then fail with 403. **Preflight lies**, because OPTIONS reflects any Origin.
  Test with a real GET carrying `Origin`, compared against a bogus origin (the curl loop is in
  `references/infra.md`).
- **No dots in Sanity document IDs.** Anonymous reads on a public dataset only cover single-segment IDs,
  so `page.about` is invisible to the site but visible with a token. Use `page--about`.
- **Never `createOrReplace` in seeds.** It wipes Studio-authored fields on rerun. Use `upsert()`. You
  can recover from history with `GET /data/history/<dataset>/documents/<id>?revision=<rev>`.
- **A Vercel preset of "Other" means every route 404s**, even though the build succeeds. This happens
  when you `vercel link` before setting the root directory. Fix it with
  `vercel project update {VERCEL_PROJECT} --scope {VERCEL_TEAM} --framework nextjs`.
- **No `vercel.json` in pnpm workspaces.** Set Root Directory `apps/web` on the project instead.
  `.vercelignore` (template in `references/scaffold.md`) excludes `content/`, `assets/`, `.wp2next/`,
  `parity/` and `.impeccable/`.
- **GTM import files:** generate them with `references/gtm-container.py`. GTM rejects hand-written ones:
  a `:` in a name fails with "invalid character", and real-looking IDs or fingerprints fail with
  "Service unavailable". Use IDs of `"0"`, custom-event triggers only, and clicks pushed from code.
- **Honeypot submissions bypass validation.** A filled `_trap` returns success without sending, so
  test with a real submission.
- **Local's certificate is self-signed.** Playwright needs `ignoreHTTPSErrors: true`, and curl needs `-k`.
- **tsx + `page.evaluate`**: esbuild's keepNames wraps named functions in `__name()`, which doesn't exist
  in the page. Add `await page.addInitScript("window.__name = (f) => f")`.
- **WP URLs keep trailing slashes.** Use `trailingSlash: true`, and write internal links, sitemap
  entries and parity paths with the slash.
- **`em`-based WP sizes resolve against the ambient font size.** When a WP `Nem` value sits on a `div`
  but your element is inside a `ul` or `p` with a different font-size, use `calc(N * var(--fs))`. Also
  check how `--fs` steps at each WP breakpoint.
- **Images:** use `<Img>`, never `next/image` `<Image>`, which injects inline styles. Companion skills
  (Sanity's, Vercel's `performance-optimizer`, `vercel-optimize`) recommend `next/image` and
  `next/font`; wp2next's rule wins.
- **Fonts via `<link>`, not `next/font`**, in pixel-parity mode. `next/font` changes metrics and fallback
  sizing.
- **The Local MySQL socket** (macOS/Linux) only exists while the site runs, and its path can change.
  Never hard-code it: `export-wp.py` finds it from Local's files each run (`--print-connection` shows
  how). **On Windows there is no socket**: Local serves MySQL over TCP on `127.0.0.1` and the port on
  the site's Database tab, which can change after a restart (`export-wp.py --port <port>` overrides). Local's Site Shell
  on Windows is cmd.exe, where single quotes are literal: quote with double quotes there.
- **WordPress texturizes when it renders, not in the database**. The DB has `'`, `"`, ` - ` and `...`,
  while the live page shows ’ “ ” – …. Apply a `texturize()` pass in the converter to Portable Text spans
  *and* to plain copy fields (titles, headings, list items).
- **Leave form fields' `border` and `background` unset** when WP left them to the UA (CoBlocks, CF7
  defaults). Setting either drops Chrome's native field rendering, and the computed styles still match,
  so compare.py won't show it. Only a screenshot will.
- **Customizer CSS keyed on `.wp-container-N` is often dead.** WP renumbers those classes, so the
  "intended" design, such as header styling keyed on `.wp-container-N`, may not be what's live. Reproduce the
  live render, flag the intended one in CLAUDE.md, and let the client decide.
- **Paragraph-level typography** (`"style":{"typography":{"fontWeight":"600"}}`) lives in block attrs,
  not in the HTML. The converter must turn it into `strong` marks.
- **Whitespace-only links** (`<a href="…"> </a>`): when unwrapping them, keep the space.
- **Focal points without inline styles:** `<Img cover>` sets `data-fx`/`data-fy` (0–100) and a generated
  `Focal.module.css` (one rule per percent per axis) maps them to `object-position`. Discrete
  values use the same trick: banner heights `[data-height="600"]`, overlays `[data-overlay="50"]`.
- **The auto-mode permission classifier** blocks some steps. On one build it blocked `sanity deploy` (it
  creates a public surface) and deleting or re-minting API tokens (secret-store writes). Hand the user
  the exact commands for those rather than retrying. Also, the token command is `sanity tokens create`
  (there is no `tokens add`), and its `--json` output may hold the value under `token` or `key`
  depending on CLI version. Read `token ?? key`, and if neither exists inspect the JSON's keys (never
  the values) before piping into the secret store (`scripts/secrets.py put`).
- **Seed with the CLI user token:** `pnpm --filter @{code}/studio exec sanity exec
  ../../packages/sanity/scripts/seed.ts --with-user-token` (runs in `apps/studio`). It needs no API token, so seeding works before any tokens exist.
- **Yoast titles:** use "Title - Sitename" unless a custom SEO title differs from the page title. On
  pages the DB title is often already the SEO string.
- **Review helpers:** `scripts/probe.ts <url> <w> '<sel>' props` reads exact computed values, and
  `scripts/shot.ts` takes quick screenshots. A side-by-side PNG of `parity/wp` vs `parity/next` beats
  reading diff percentages.

## Next.js 16

Facts checked 2026-12 against the [v16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16),
the [Turbopack reference](https://nextjs.org/docs/app/api-reference/turbopack) and a test build on 16.4.6.

- **`next build` doesn't lint, and `next lint` is gone.** `lint` is `eslint . && node
  scripts/check-styles.mjs` with a flat `eslint.config.mjs`. Run `pnpm lint`, `pnpm typecheck` and
  `pnpm build` as separate checkpoint steps; a green build proves nothing about lint.
- **`create-next-app@16 --yes` turns on `cacheComponents` and `partialPrefetching`.** wp2next keeps
  both off (it relies on `export const revalidate` and `revalidatePath`): replace the generated
  `next.config.ts` with the template in `commands/migrate.md` phase 3. It also writes its own
  `pnpm-workspace.yaml` (with `allowBuilds`) and `packageManager` into `apps/web`; remove both in a
  monorepo (the root holds them). It also pins `react` exactly and adds `typescript@^5` and
  `@types/node@^20`; the phase 3 adds replace them with the catalog versions. The parent folder
  (`apps/`) must exist first or it reports "not writable". Run it with `pnpm dlx`, not `npx`.
- **pnpm 11 blocks dependency install scripts** unless the package is in `allowBuilds`
  (`pnpm-workspace.yaml`). A blocked one makes `pnpm install` exit 1 with `ERR_PNPM_IGNORED_BUILDS`
  and writes `<pkg>: set this to true or false` into the file, which then fails to parse as a
  duplicate key if you add a second `allowBuilds:` block by hand. Edit the placeholder in place:
  `true` if the package needs its script, `false` if not, with a reason (checked 2026-12, pnpm 11.10.0).
- **pnpm 11 ignores the `"pnpm"` field in `package.json`** (overrides, `onlyBuiltDependencies`, …)
  with a warning. Those settings live in `pnpm-workspace.yaml`. It also drops a `${VAR}` auth line in a
  project `.npmrc` (with a warning): registry auth goes in the user-level `~/.npmrc` only (wp2next
  sites use the public registry and need none).
- **`pnpm -v` shows the project's pin, not the global pnpm.** pnpm 11 switches to the version in
  `packageManager` (an old `pnpm@9.15.0` project runs 9.15.0). A recent global pnpm 9 or 10 switches
  too (a global 9.15 printed 11.10.0 in a pnpm 11 project, checked 2026-12), so check the global one
  outside any repo and install pnpm 11 globally (`npm install -g pnpm@11.10.0`; not Corepack).
- **Never override Vercel's Install Command.** Vercel picks pnpm from `packageManager` and Node from
  `engines.node` (in `apps/web/package.json`, the Root Directory; the root carries the same range); a custom install command can run an older pnpm that can't read the pnpm 11 setup.
- **Pin `typescript@^6`.** npm's `latest` is 7.x, which `eslint-config-next` 16 doesn't support yet.
- **Parity is measured on a production build.** Turbopack can order CSS Modules differently in dev
  and prod, prod class names are shorter, and dev injects its tools. `pnpm parity:serve` (`next build
  && next start`) then `pnpm parity`. `capture.ts` refuses a `next dev` server on the Next side.
- **`.next/dev`.** `next dev` writes to `.next/dev`, so a build no longer clobbers a running dev
  server. A lockfile stops a second `next dev` in the same app (it prints the running one's URL and
  PID); reuse that server. Only one process can hold port 3000, so stop dev before `parity:serve`.
  `next typegen` (and `next dev`) add `.next/dev/types/**/*.ts` to `tsconfig.json` `include`: commit that.
- **Lightning CSS rounds to 5 decimals** and **CSS order follows import order**. Suspect these first
  when a Turbopack build drifts a fraction of a pixel or a rule "loses". Details:
  `references/process-rules.md` → CSS Modules under Turbopack.
- **Unsupported CSS Modules features** (standalone `:global`, `@value`, `:import`/`:export`,
  `composes` from plain `.css`): `check-styles.mjs` flags them. `@value` and `:export` don't fail the
  build; they print "Parsing CSS source code failed" and the rule silently disappears.
- **A `webpack()` function in `next.config.ts` fails the Turbopack build**; some plugins add one.
  `--webpack` opts the whole app out (then use it for every parity capture too).
- **Turbopack can't find the pnpm workspace root** in some layouts and warns about it. Only then set
  `turbopack: { root: <repo root> }` in `next.config.ts`.
- **`params`/`searchParams`/`cookies()`/`headers()` are async only.** Await them in pages,
  `generateMetadata` and route handlers; `next typegen` (in `pnpm typecheck`) generates
  `PageProps<"/[slug]">`. A Next 15 reference: `pnpm dlx @next/codemod@canary next-async-request-api .`
  (the `upgrade` codemod doesn't run this one).
- **Images:** `images.qualities` defaults to `[75]`, and `/_next/image` answers 400 for any other
  `q`, so list every quality `<Img>` passes. `priority` is deprecated: `<Img>` forwards `preload`.
  `dangerouslyAllowLocalIP` defaults to false, so don't optimize images straight from `*.local`;
  move them to Sanity first.
- **Smooth scrolling.** Next no longer overrides `scroll-behavior: smooth` on navigation. If WP's CSS
  sets it on `html`, add `data-scroll-behavior="smooth"` to `<html>` or route changes animate.
- **`middleware.ts` is now `proxy.ts`** (function `proxy`, Node runtime). wp2next normally needs
  neither; redirects live in `next.config.ts`.
- **`revalidateTag(tag)` needs a second argument** (`"max"`). `revalidatePath` is unchanged.
- **`next build` prints no `Size`/`First Load JS` columns** any more; don't parse its output.
- **Managed `AGENTS.md`.** From 16.3 `next dev` writes a rules block into `apps/web/AGENTS.md` when
  it detects a coding agent. Decide once (phase 3): `agentRules: false`, or `true` and commit the file.
- **ESLint flags wp2next's deliberate choices** (`<img>` in `<Img>`, font and stylesheet `<link>`s).
  The template turns off `@next/next/no-img-element`, `no-page-custom-font`, `no-css-tags`,
  `google-font-display` and `google-font-preconnect`; don't "fix" them with `next/image`/`next/font`.

## Theme and builder playbooks

Builder- and theme-specific lessons live in `references/playbooks/` (index: `playbooks/index.md`,
matched in migrate phase 1):
- Block themes, REST-only exports, font and layout traps: `references/playbooks/block-themes-rest.md`.
- Template-hardcoded themes, Foundation/float layouts, Playwright extraction of rendered pages:
  `references/playbooks/php-template-themes.md`.
- Gutenberg content in the database: `references/playbooks/gutenberg.md`.
- Page builders (Elementor, Divi, WPBakery, Beaver Builder, Bricks, Oxygen, Avada): starter stubs
  with detection signals only. Lessons from a new builder go in `.wp2next/notes/<builder>.md` and
  back to wp2next through `wp2next contribute`.

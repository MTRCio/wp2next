# Companion skills

Other teams' agent skills, plugins and MCP servers that help with parts of a wp2next build. They
are **optional**: every phase works without them. wp2next decides when each one is loaded, and
**wp2next's rules win** whenever a companion's advice conflicts (section 4).

Facts checked 2026-12-01 against the source repos and docs listed in section 7, the Claude Code
CLI (2.1.305) for the `claude plugin …` commands, and Claude's desktop and plugin docs for the
desktop app routes. Human guide: `docs/guides/companion-skills.md`.

## 1. Rules for the agent

- **Never install without a yes.** `init` offers installs; `doctor` reports what is missing.
  Print the command for the user's agent (`agent.primary`), say what it installs and where, and
  wait for a yes. One yes covers one command. Record the install with
  `config.py set companions.installed '[...]'` (ids in section 2).
- **Claude desktop app first.** Most users run Claude Code in the Claude desktop app's **Code** tab.
  It reads the same `~/.claude` as the terminal CLI, so a plugin or skill installed either way shows
  up in both. What differs (checked 2026-12, code.claude.com/docs/en/desktop and /plugins/install):
  - The `claude` CLI is often not installed. Check `claude --version` before running any `claude …`
    command. If it is missing, use the app's screens below (or the skills-CLI route, `npx skills add`,
    which needs only Node).
  - Plugins from Anthropic's official marketplace (`claude-plugins-official`, already registered):
    the user clicks **+** next to the prompt box → **Add plugins** (on some versions **Plugins →
    Browse plugins**), finds the plugin and picks a scope (user account recommended). Manage, disable
    or remove: **+ → Plugins → Manage plugins**, or **Customize** in the sidebar.
  - Another marketplace (for example `vercel/next.js`, `blader/humanizer`): **Customize → Plugins →
    Add → Add marketplace**, enter `owner/repo`, then install from it. This route saves the plugin to
    the user's Claude account (it then appears as `<name>@synced`); whether it loads in the Code tab
    as reliably as a CLI install is UNVERIFIED. The documented fallback: run the two `claude plugin …`
    commands once in a terminal (the app's terminal pane, **Ctrl+`**, works when the CLI is installed).
  - `/plugin` is not available in the desktop app. After an install, the user starts a new session
    (or types `/reload-plugins`; UNVERIFIED in the desktop app).
  - Plugins don't load in the desktop app's WSL sessions; user-scope plugins don't load in cloud
    sessions.
- **Shell commands vs slash commands.** You can run shell commands (`npx skills add …`,
  `claude plugin install …`, `codex mcp add …`, `vercel setup …`) yourself after a yes. Slash
  commands (`/plugin install …`, `/reload-plugins`, `/reload-skills`) are typed by the user inside a
  Claude Code terminal session; an agent can't run them from a shell. So for Claude Code plugins, run
  the `claude plugin …` form when the CLI exists and then ask the user to type `/reload-plugins` (or
  start a new session). Install steps that happen in an app's UI (the desktop app's plugin screens,
  Cursor Marketplace, Claude.ai skill upload) are also the user's: give the steps and wait.
- **`companions.autoOffer: false`** means: don't suggest installs or `optimize` on your own.
  Use a companion only if it is already installed or the user asks for it.
- **Missing companion = skip it.** Use wp2next's own reference (named in the table) and carry on.
  Never block a phase on a companion.
- **Load = read its SKILL.md and follow it, filtered through section 4.** How to load by agent:
  Claude Code (desktop app or terminal): the Skill tool (plugin skills are namespaced, e.g. `sanity:portable-text-conversion`,
  `humanizer:humanizer`; skills-CLI installs are not, e.g. `portable-text-conversion`, `humanizer`).
  Codex: `$<skill-name>`. Cursor: `/<skill-name>`. Others: read `<skills folder>/<skill-name>/SKILL.md`.
- **Gated companions** (column "Gate") are used only by `wp2next optimize` and only as that file
  describes: before `parity.signedOff` they may report, not change rendering.
- **Every subagent or second-session brief that loads a companion** must include the override
  block in section 4, verbatim.
- **Telemetry and hooks.** Tell the user before installing anything that adds hooks or telemetry
  (Vercel plugin: section 5; Impeccable: `references/impeccable.md`).

## 2. The companion table

`<agent>` in skills-CLI commands is `claude-code`, `codex` or `cursor` (from `agent.primary`);
for another agent use its skills-CLI id, or install to the shared folder (`-g` with no `-a`, then
pick it in the prompt). The skills CLI runs on Node 24 (the toolchain baseline).
The `npx …` installers below are global tools run outside any project, so `npx` is right there;
inside a wp2next repo, one-off tools run with `pnpm dlx`.

| Id (`companions.installed`) | What | Source | Installed skill names | When wp2next loads it | Gate |
|---|---|---|---|---|---|
| `sanity-toolkit` | Sanity skills + Sanity MCP (`https://mcp.sanity.io`) | sanity-io/agent-toolkit | `sanity-migration`, `content-modeling-best-practices`, `sanity-singletons`, `portable-text-conversion`, `portable-text-serialization`, `sanity-best-practices`, `seo-aeo-best-practices` (+ Studio upkeep skills) | Phase 1 (`sanity-migration`, its WordPress reference), 6 (`content-modeling-best-practices`, `sanity-singletons`), 7 (`portable-text-conversion`, `sanity-best-practices`), 8 (`portable-text-serialization`, `seo-aeo-best-practices` for metadata/sitemap/JSON-LD parity); `seo`; `optimize structure` (`content-modeling-best-practices`, `sanity-migration`) | None (overrides apply) |
| `react-best-practices` | ~60 React/Next performance rules | vercel-labs/agent-skills | `vercel-react-best-practices` | Phase 8 (writing blocks and routes: rules only); `optimize react` | None for rules; fixes via `optimize` |
| `composition-patterns` | Component API patterns (compound components, no boolean-prop piles) | vercel-labs/agent-skills | `vercel-composition-patterns` | Phase 5 and 8 (shared components in `components/ui`, the `/components/` library route) | None |
| `vercel-plugin` | Vercel MCP (`https://mcp.vercel.com`), deploy/env/domains commands, ~40 skills | vercel/vercel-plugin | `vercel-cli`, `deployments-cicd`, `env-vars`, `domains`, `routing-middleware`, `cdn-caching`, … | Phase 11 (project, env, domains, redirects), cutover, `handoff`. Never `bootstrap`; `performance-optimizer` agent only through `optimize` | Partly (see section 4) |
| `vercel-cli-skill` | The `vercel-cli` skill matched to the installed CLI version (lighter than the plugin) | Vercel CLI | `vercel-cli` | Phase 11, cutover | None |
| `playwright` | Playwright MCP or CLI skill | microsoft/playwright-cli, `@playwright/mcp` | `playwright-cli` | Phase 1-2 (looking at the live site), 9-10 (visual checks). wp2next's own `capture.ts`/`parity.ts` stay the source of truth | None |
| `resend` | Resend skills + Resend MCP (`https://mcp.resend.com/mcp`, OAuth) | resend/resend-skills | `resend`, `email-best-practices`, `react-email`, `resend-cli`, `agent-email-inbox` | Phase 8 (the `resend` forms adapter: sending, idempotency, errors), phase 11 (sending domain and DNS), `handoff` (key rotation, account ownership). Only when `forms.destinations` includes `resend` (older projects: `forms.provider`) | None (overrides apply) |
| `humanizer` | Edits text so it reads like a person wrote it, against a list of 26 AI-writing patterns. MIT | blader/humanizer | `humanizer` | `content refresh` (every generated text), `content alt/meta/faq` drafts, `content audit` (its pattern list as a reference). Not for copying WP content as-is | Content gate: copy changes are departures in pixel mode until `parity.signedOff` (`content` command) |
| `web-design-guidelines` | Audits UI code against Vercel's Web Interface Guidelines → `file:line` findings | vercel-labs/agent-skills | `web-design-guidelines` | `optimize design` | **Parity-gated** |
| `vercel-optimize` | Cost and performance audit of a **deployed** project from Vercel metrics | vercel-labs/agent-skills | `vercel-optimize` | `optimize vercel` / `optimize caching` (after launch, or on a preview with traffic) | **Parity-gated** |
| `next-skills` | Official Next.js skills | vercel/next.js | `next-dev-loop`, `next-bundle-optimizer`, `next-cache-components-adoption`, `next-cache-components-optimizer`, `next-partial-prefetching-adoption`, `next-partial-prefetching-optimizer` | `next-dev-loop`: verifying fixes in `optimize` and `upgrade`. `next-bundle-optimizer`: `optimize bundle`. Cache-components and partial-prefetching skills: only after the user opts into `cacheComponents` (section 4) | **Parity-gated** |
| `next-devtools-mcp` | MCP bridge to the dev server's `/_next/mcp` (errors, routes, logs, docs) | vercel/next-devtools-mcp | (MCP server `next-devtools`) | Phase 8-10 debugging; `optimize`, `upgrade` verification | None (read-only) |

Version notes: `/_next/mcp`, `next-dev-loop` and the cache-components skills need Next 16+. A
project built by wp2next 1.x is on Next 15: run `wp2next upgrade` first, or skip them.
`next-dev-loop` also needs `vercel-labs/agent-browser`. The Humanizer plugin needs Claude Code
2.1.142 or newer; on older versions use its skills-CLI route.

### Impeccable (design dependency, tracked separately)

wp2next's most-used companion, with its own reference: `references/impeccable.md` (detection,
per-agent install, telemetry, hooks, files, the commands wp2next calls). Summary:

- **Source:** pbakaus/impeccable, created by Paul Bakaus (https://www.paulbakaus.com), Apache-2.0,
  docs https://impeccable.style/docs/. It started from Anthropic's frontend-design skill.
  Independent project, not made by or affiliated with MTRC or wp2next. When a report or summary
  carries its findings, name Impeccable as the source.
- **Config:** `quality.useImpeccable` (asked in `init`'s Quality question,
  `references/interview.md`), not `companions.installed` and not the section 3 bundles. `false` =
  don't suggest it; use the fallbacks.
- **Install:** `npx impeccable install` outside a repo, `pnpm dlx impeccable install` inside one.
  Same yes-first rule as section 1.
- **When wp2next loads it:** `critique` (report), `audit` (report + deterministic detector),
  `polish` (isolated branch, diff for review), `facelift` end to end (`init`, `document`, critique
  and audit, optional `shape`, redesign, then `polish`, `harden`, `adapt`, `optimize`), `migrate`
  phase 10 (critique and audit as side processes); `doctor` detects it and checks its version.
- **Gate:** `critique` and `audit` never change code. In pixel mode, any desktop change from
  `polish` is a departure needing approval; `facelift` needs the user's approval of the new
  direction before any code changes. Section 4 rules and wp2next process rules (tokens only, no
  inline styles, shared components) beat its suggestions.
- **Missing:** every sub-command that uses it has a fallback checklist
  (`references/commands/<cmd>.md`).

### Install commands

Print the row for the user's agent. Claude Code users (desktop app or terminal) can choose the plugin
or the skills CLI; not both for the same skill (duplicate names). The `npx …` commands work in bash and
PowerShell alike.

**Claude Code: desktop app (most users).** Plugin rows below with `@claude-plugins-official`: the user
installs them from **+ → Add plugins** (search for the part before `@`: `sanity`, `vercel`,
`playwright`, `resend`). Rows with another marketplace (`nextjs@nextjs`, `humanizer@humanizer`):
**Customize → Plugins → Add → Add marketplace** with the repo (`vercel/next.js`, `blader/humanizer`),
then install, or the shell commands if `claude --version` works. Skills-CLI rows: you run them after a
yes, exactly as listed (they install into `~/.claude/skills`, which the app reads).

**Claude Code: terminal.** "Shell" commands you run after a yes. "In a session" is the same thing as a
slash command the user types instead; use it only if they prefer it.

| Id | Plugin route: shell (you run it) | Plugin route: in a session (user types) | Skills-CLI route (shell) |
|---|---|---|---|
| `sanity-toolkit` | `claude plugin install sanity@claude-plugins-official` (if not found: `claude plugin marketplace update claude-plugins-official` first) | `/plugin install sanity@claude-plugins-official` | `npx skills add sanity-io/agent-toolkit -g -a claude-code`; MCP: `claude mcp add Sanity -t http https://mcp.sanity.io --scope user` |
| `react-best-practices` | — | — | `npx skills add vercel-labs/agent-skills --skill react-best-practices -g -a claude-code` |
| `composition-patterns` | — | — | `npx skills add vercel-labs/agent-skills --skill composition-patterns -g -a claude-code` |
| `web-design-guidelines` | — | — | `npx skills add vercel-labs/agent-skills --skill web-design-guidelines -g -a claude-code` |
| `vercel-optimize` | — | — | `npx skills add vercel-labs/agent-skills --skill vercel-optimize -g -a claude-code` |
| `vercel-plugin` | `claude plugin install vercel@claude-plugins-official`, or `vercel setup plugin --agent claude-code` | `/plugin install vercel@claude-plugins-official` | — |
| `vercel-cli-skill` | — | — | `vercel setup skills` (writes `~/.agents/skills/vercel-cli`; re-run after each CLI upgrade) |
| `next-skills` | `claude plugin marketplace add vercel/next.js`, then `claude plugin install nextjs@nextjs` (the marketplace add clones the large next.js repo) | `/plugin marketplace add vercel/next.js`, `/plugin install nextjs@nextjs` | `npx skills add vercel/next.js --skill next-dev-loop -g -a claude-code` (repeat per skill: `next-bundle-optimizer`, …) |
| `next-devtools-mcp` | — | — | `npx add-mcp next-devtools-mcp@latest`, or project `.mcp.json` (inside the repo, so `pnpm dlx`): `{"mcpServers":{"next-devtools":{"command":"pnpm","args":["dlx","next-devtools-mcp@latest"]}}}` |
| `playwright` | `claude plugin install playwright@claude-plugins-official` | `/plugin install playwright@claude-plugins-official` | `npx skills add microsoft/playwright-cli --skill playwright-cli -g -a claude-code` |
| `resend` | `claude plugin install resend@claude-plugins-official` (skills + hosted MCP) | `/plugin install resend@claude-plugins-official` | `npx skills add resend/resend-skills -g -a claude-code` (skills only) |
| `humanizer` | `claude plugin marketplace add blader/humanizer`, then `claude plugin install humanizer@humanizer` | `/plugin marketplace add blader/humanizer`, `/plugin install humanizer@humanizer` | `npx skills add blader/humanizer -g -a claude-code` |

After a plugin install the user types `/reload-plugins` in the terminal, or starts a new session in the
desktop app; you can't do this step for them. After a skills-CLI install: nothing (if a skill doesn't show up, the user types
`/reload-skills`).

**Codex** (all shell; you run them after a yes)

| Id | Command |
|---|---|
| `sanity-toolkit` | `npx skills add sanity-io/agent-toolkit -g -a codex`; MCP: `codex mcp add Sanity --url https://mcp.sanity.io` |
| vercel-labs skills | `npx skills add vercel-labs/agent-skills --skill <react-best-practices\|composition-patterns\|web-design-guidelines\|vercel-optimize> -g -a codex` |
| `vercel-plugin` | `vercel setup plugin --agent codex` (Codex must be logged in), or `npx plugins add vercel/vercel-plugin` |
| `vercel-cli-skill` | `vercel setup skills` (`~/.agents/skills` is a Codex skill folder) |
| `next-skills` | `npx skills add vercel/next.js --skill <name> -g -a codex` |
| `next-devtools-mcp` | `npx add-mcp next-devtools-mcp@latest` |
| `playwright` | `npx skills add microsoft/playwright-cli --skill playwright-cli -g -a codex` |
| `resend` | `npx skills add resend/resend-skills -g -a codex`; the MCP server is optional (Resend's hosted `https://mcp.resend.com/mcp`, added the way Codex adds HTTP MCP servers) |
| `humanizer` | `npx skills add blader/humanizer -g -a codex` |

Codex's default sandbox blocks network and port binding: `vercel-optimize` needs network, and
`next-bundle-optimizer` says its `next analyze --output` capture must run outside a sandbox that
blocks ports. Ask the user to approve or run those steps.

**Cursor**

| Id | Command |
|---|---|
| `sanity-toolkit` | `npx skills add sanity-io/agent-toolkit -g -a cursor` (shell); MCP: `npx sanity@latest mcp configure` (shell). Or the Sanity plugin from the Cursor Marketplace (the user installs it in Cursor) |
| vercel-labs skills, `next-skills`, `playwright`, `resend`, `humanizer` | Same as Codex with `-a cursor` |
| `vercel-plugin` | `npx plugins add vercel/vercel-plugin` (`vercel setup plugin` does not target Cursor) |
| `vercel-cli-skill` | `vercel setup skills` (Cursor reads `~/.agents/skills`) |
| `next-devtools-mcp` | `npx add-mcp next-devtools-mcp@latest` |

Cursor's skills docs now redirect to a different vendor's site; treat Cursor paths as UNVERIFIED and
check with `doctor`.

**Other agents:** skills CLI with that agent's `-a` id (Humanizer documents `--agent '*'` for every
agent the CLI supports); MCP servers through `npx add-mcp` or the agent's own MCP config; or copy the
skill folder into `~/.agents/skills/`. Claude.ai and Claude Desktop: the user uploads the skill folder
as a ZIP in Settings.

### Detecting what is installed (doctor)

- Skill folders: `<name>/SKILL.md` under `~/.claude/skills`, `~/.agents/skills`, `~/.cursor/skills`,
  `.claude/skills`, `.agents/skills` (names from the table, e.g. `vercel-react-best-practices`,
  `humanizer`, `resend`).
- Skills CLI records: `~/.agents/.skill-lock.json` (or `$XDG_STATE_HOME/skills/.skill-lock.json`),
  project `./skills-lock.json`.
- Claude Code plugins: `claude plugin list` lists `sanity@claude-plugins-official`,
  `vercel@claude-plugins-official`, `playwright@claude-plugins-official`,
  `resend@claude-plugins-official`, `nextjs@nextjs`, `humanizer@humanizer` (account-synced ones as
  `<name>@synced`). Desktop app without the CLI: the user reads them from **Customize → Plugins**.
- MCP: `claude mcp list` / `codex mcp list` / the agent's MCP settings show `Sanity`, `vercel`,
  `resend`, `next-devtools`.
- Missing = WARN, never FAIL. Update `companions.installed` to match what was found.

## 3. Bundles that `init` offers

Ask once (multiSelect), recommendation first:

1. **Build helpers (Recommended):** `sanity-toolkit`, `react-best-practices`, `composition-patterns`.
   Safe before parity; wp2next's overrides apply.
2. **Deploy helper:** `vercel-cli-skill` (Recommended, light) or `vercel-plugin` (adds MCP, hooks,
   telemetry; see section 5).
3. **Forms email:** `resend` (Recommended when the forms go through Resend, which is the default).
4. **Content editing:** `humanizer` (for the `content` command).
5. **After-parity review (`optimize`):** `web-design-guidelines`, `vercel-optimize`, `next-skills`,
   `next-devtools-mcp`.
6. **Browser checks:** `playwright`.
7. None.

Impeccable is not in this list: the Quality question offers it (section 2, Impeccable).

## 4. Overrides: wp2next rules beat companion advice

When a companion recommends any of the following, **do not follow it**. In a report, mark the finding
`[conflict]` and cite the rule; never apply it, even when it would score better.

| Companion advice | wp2next rule that wins | Why |
|---|---|---|
| Use `next/image`, `next-sanity/image`, a `SanityImage` component | Images go through the shared `<Img>` (`getImageProps`, style stripped). Allowed: better `sizes`, width/height, `preload` on the LCP image, lazy loading, all through `<Img>` | `next/image` changes markup and inline styles; breaks pixel parity and the no-inline-styles rule |
| Use `next/font` / `next/font/google` | Fonts load as WP did (`<link>` to Google Fonts or the Typekit kit) until the user approves a departure | Font metrics and fallbacks change line breaks and heights |
| Tailwind utilities, `prose` (Typography), `create-next-app --tailwind`, shadcn/ui, `/vercel-plugin:bootstrap` | Tailwind is the token engine only; CSS Modules with semantic class names; shared components in `components/ui`; no helper classes | Process rules (SKILL.md §6), enforced by `pnpm lint` |
| Inline styles, CSS-in-JS, `style={{…}}` for dynamic values | `data-*` variants and CSS Modules | Same |
| Rewrite copy, headings, titles, meta descriptions, canonical URLs, slugs | Content, metadata and URLs equal WP unless the user approves a departure | Parity and SEO continuity |
| `defineLive` / `<SanityLive>`, `sanityFetch` with live tags | Webhook → `/api/revalidate` → `revalidatePath`, plus `export const revalidate = 3600` | Known request/ISR overages; wp2next's pattern is simpler |
| Turn on `cacheComponents`, `'use cache'`, `cacheLife`, partial prefetching | `cacheComponents` stays off unless the user opts in. Opting in is its own change: branch, baseline, parity, departure entry (run it like `upgrade`) | It removes `export const revalidate` and changes rendering |
| `reactCompiler: true` | Off | Slower builds; no parity benefit |
| Middleware for redirects | `redirects()` in `next.config.ts` (`proxy.ts` only if the site truly needs request logic) | Fewer moving parts |
| Change Vercel project settings, plan, functions region, firewall, add storage or integrations | External action: confirm each one (SKILL.md §5) | Global safety rule |
| `vercel-optimize` / Vercel `performance-optimizer`: "unoptimized `<img>`", "use next/image/next/font" | Rejected as above; keep the rest of the finding if it can be done through `<Img>` | Same |
| `web-design-guidelines` flags CSS copied from WP (`transition: all`, `outline: none`, missing focus style, small hit areas) | Before `parity.signedOff`: report only. After: triage in `optimize`; desktop changes in pixel mode are departures | Deliberate WP reproduction |
| `sanity-migration` extraction steps (REST, WXR, WP-CLI) | wp2next's Local DB export (`export-wp.py`), self-signed cert handling and PII table ban win; use the skill's schema-discovery and deterministic-ID advice | Read-only WP, no PII |
| `sanity-migration` / content-model changes written straight to published documents, `createOrReplace` | Deterministic ids with `--` (no dots), createIfNotExists + patch, dry-run first, drafts the client publishes (`references/structure.md`) | Editors keep control; reruns don't wipe Studio edits |
| `portable-text-conversion` | Use it, but keep wp2next's `texturize()` pass | Typographic parity |
| Commit or print tokens, `VERCEL_TOKEN=…` in commands, `.env` reads | `scripts/secrets.py run -- …`; never print secrets | Global safety rule |
| `next-dev-loop` / `/_next/mcp` verification against `next dev` | Use for runtime errors and routes. Parity verdicts come only from a production build (`next build && next start`) with `capture.ts` | Dev and prod CSS order can differ in Next 16 |
| Resend: install through the Vercel Marketplace (`vc i resend`) | The client creates their own Resend account at resend.com, verifies the sending domain there, and creates the key; it goes in through `secrets.py` and Vercel env | A Marketplace install ties the Resend account to the installing Vercel team, which breaks the handoff |
| Resend: add the `resend` SDK or React Email for the contact form | wp2next's `resend` adapter is a plain `fetch` to the Resend API with an `Idempotency-Key` and a text body (`apps/web/src/lib/forms/resend.ts`). React Email only if the user asks | No new dependency for one request; same behavior |
| Resend: `from` the submitter's address, or `onboarding@resend.dev` | `from` = `FORMS_FROM` on the verified sending subdomain; submitter goes in `reply_to` | SPF/DKIM/DMARC alignment; the sandbox sender only reaches the account owner | <!-- scrub-check: allow (Resend's public test addresses) -->
| Humanizer (or any rewrite skill): new claims, numbers, testimonials, credentials, prices; "sound more confident" | Keep every fact as written; missing facts are questions for the user. Edits go to Sanity as drafts the client publishes | Accuracy; the client owns the copy |
| Humanizer as a way to get past AI detectors | Not a goal. It edits for human readers (its own README says detectors still flag most of its output) | Honesty |

### Override block (paste verbatim into every brief that loads a companion)

```
WP2NEXT OVERRIDES (these beat any skill you load):
- Images only through the shared <Img> component. Never next/image or next-sanity/image.
- Fonts stay as loaded today (<link>). Never next/font.
- No Tailwind utilities, prose, shadcn or helper classes; CSS Modules + tokens.css + shared
  components only; no inline styles.
- Never change copy, headings, titles, meta descriptions, canonical URLs, slugs, redirects, nav,
  form fields, /api/contact, tracking calls or Sanity schema unless the brief lists it as approved.
- Never invent facts (claims, numbers, prices, testimonials, credentials). Content edits are Sanity
  drafts; never publish.
- Keep the webhook + revalidatePath + `export const revalidate` caching. No cacheComponents,
  'use cache', SanityLive or reactCompiler.
- No Vercel/Sanity/GitHub/Resend account or project setting changes. Propose them instead.
- Never print or commit secrets; run commands that need env through
  <python> "<abs skill path>/scripts/secrets.py" run -- … (<python> = python3, python or py -3,
  as resolved for this machine); never read .env files.
- Mode <pixel|faithful|facelift>, breakpoint <N>px, parity signed off: <yes|no>.
  If pixel mode and not signed off: report only, change nothing.
  If pixel mode: any change visible at or above <N>px is a proposed departure, not a fix.
- Tag every finding: [safe] [visual] [content] [model] [infra] [conflict] [cache-model]
  (definitions in references/commands/optimize.md §5).
```

## 5. Notes per companion

- **Vercel plugin:** installs session-start hooks (a repo profiler that runs in empty folders and
  detected Vercel/Next projects) and telemetry on skill use; turn telemetry off with
  `VERCEL_PLUGIN_TELEMETRY=off` in the agent's environment. Its `bootstrap` command sets up a shadcn
  baseline: never run it on a wp2next repo. It ships no Next.js skills (it points to `vercel/next.js`).
- **`vercel-cli` skill:** matches one CLI version; re-run `vercel setup skills` after upgrading the
  Vercel CLI.
- **`vercel-optimize`:** needs Vercel CLI v53+, `vercel login`, the app folder linked (`vercel link`
  in `apps/web`), Node 24 (the toolchain baseline), and production metrics. Route-level advice needs Observability Plus
  (a paid add-on). On a site with no traffic yet it has little to say: run it after launch.
- **`web-design-guidelines`:** fetches the current guidelines when it runs (network).
- **`next-bundle-optimizer`:** audit mode is the default and leaves the app unchanged; fix mode needs
  an explicit request. Uses `next analyze` (Next 16.4+).
- **Sanity plugin:** adds `/sanity`, `/sanity-review`, `/deploy-schema`, `/typegen` (slash commands
  the user types). `/deploy-schema` changes the Sanity project: confirm first.
- **Resend:** the plugin adds the hosted MCP server (`https://mcp.resend.com/mcp`, OAuth). With it the
  agent can read domains, logs and usage; anything that creates or deletes (domains, API keys,
  webhooks) or sends email is an external action needing its own yes. Test sends go to
  `delivered@resend.dev` (they count against the quota). A local MCP alternative (`npx -y resend-mcp`) <!-- scrub-check: allow (Resend's public test address) -->
  needs `RESEND_API_KEY` in its environment: start it through `secrets.py run`, never paste the key.
  Setup steps for people: `docs/guides/forms-and-crm.md`.
- **Humanizer:** run it on text wp2next generated (`content refresh`, alt text, meta descriptions,
  FAQ drafts), after the facts are settled. Read its diff: it may cut a sentence that carried a fact;
  put the fact back. In Claude Code run it with `/humanizer` (user) or load the skill (agent).
- **GA4 MCP** (`googleanalytics/google-analytics-mcp`) reads reports only; useful after launch.
  Exact install command UNVERIFIED; no first-party GTM skill or MCP was found.
- No first-party Tailwind skill exists; don't install third-party Tailwind skills (they push utilities).

## 6. Updating and removing companions

- Skills CLI: `npx skills check`, `npx skills update <name> -g -y`, `npx skills remove <name> -g`.
- Claude Code plugins (shell): `claude plugin update <plugin>@<marketplace>`, then the user types
  `/reload-plugins`; remove with `claude plugin uninstall <plugin>@<marketplace>`. In a terminal
  session: `/plugin` → Installed. Desktop app: **+ → Plugins → Manage plugins** or **Customize**.
- `vercel-cli` skill: `vercel setup skills` again.
- `wp2next uninstall` never removes companions unless the user asks.

## 7. Sources

https://github.com/sanity-io/agent-toolkit · https://github.com/vercel-labs/agent-skills ·
https://github.com/vercel/vercel-plugin · https://vercel.com/docs/agent-resources/vercel-plugin ·
https://vercel.com/docs/cli/setup · https://github.com/vercel/next.js/tree/canary/skills ·
https://nextjs.org/docs/app/guides/ai-agents · https://nextjs.org/docs/app/guides/mcp ·
https://github.com/microsoft/playwright-cli · https://github.com/vercel-labs/skills ·
https://code.claude.com/docs/en/plugin-marketplaces · https://code.claude.com/docs/en/desktop ·
https://code.claude.com/docs/en/plugins/install · https://claude.com/docs/plugins/overview ·
https://github.com/googleanalytics/google-analytics-mcp · https://github.com/resend/resend-skills ·
https://resend.com/docs/mcp-server · https://github.com/blader/humanizer ·
https://github.com/pbakaus/impeccable · https://impeccable.style/docs/ ·
https://www.paulbakaus.com · https://github.com/anthropics/skills/tree/main/skills/frontend-design

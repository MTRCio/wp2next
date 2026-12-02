# wp2next audit [target]

Read-only technical audit (accessibility, performance, theming, responsive, anti-patterns) run as a
side process. Never edits code. Background on the tool: `references/impeccable.md`.

## 1. Resolve the target

Same rules as `references/commands/critique.md` §1:
- No target: `site` (home, one inner page, contact, one post, one archive, the 404).
- URL path → slug via `slugOf()`; source path → path after `src/` with `/` → `__`.
- Base URL `http://localhost:3000`; start `pnpm dev` in the background if nothing is running.
  For performance numbers prefer a production build: `pnpm build`, then `pnpm start`.
- Report: `.impeccable/reports/<YYYY-MM-DD>-audit-<slug>.md`.
- Quality bar from `wp2next.json` / `config.json` `quality.wcag` (default `2.2-AA`) and
  Core Web Vitals "good" (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1).

## 2. Preconditions

- `wp2next.json` at the repo root, else ask for the repo path.
- impeccable installed (`references/impeccable.md`). If not: print the install row for the user's
  agent and the telemetry note, then ask "install and rerun, or continue with the built-in
  checklist?" Built-in = section 6, report header `Method: wp2next fallback checklist`.
- Always run the deterministic detector first if `pnpm dlx` works (it does not need the skill):
  `pnpm dlx impeccable detect --json apps/web/src > .impeccable/reports/<date>-detect-<slug>.json`
  Exit 2 = findings (expected, keep going); exit 1 = scan failed (note it in the report).

## 3. Run as a side process

### Claude Code

Agent tool call:
- `description`: `audit <slug>`
- `subagent_type`: `general-purpose`
- `run_in_background`: `true`
- `prompt`:

```
You are running a read-only technical audit for a wp2next site. Do not edit, create or delete any
file except the report path below. Do not commit. Do not run installers. Do not print secrets or
read .env files.

Repo: <abs repo path>
Target: <target> (slug <slug>), base URL <base url>
Mode: <pixel|faithful|facelift>; desktop parity breakpoint: <N>px; bar: WCAG <2.2-AA>, CWV good
Detector output (may be absent): <abs path to detect json>
Report: <abs repo path>/.impeccable/reports/<YYYY-MM-DD>-audit-<slug>.md

1. Load the impeccable skill and run its audit command on the target
   (or, if told "fallback": apply the checklist pasted below instead).
   Fold in the detector output; mark detector false positives as such.
2. Also check the wp2next rules: no inline styles, no utility/helper classes in markup, no raw hex or
   arbitrary values in CSS Modules (tokens only), shared components used, every form posts to
   /api/contact. `pnpm lint` covers the first two; report its result.
3. Write the report. First lines:
   # Audit: <target> (<date>)
   Method: impeccable <version> | wp2next fallback checklist
   Then: a score table (a11y, performance, theming, responsive, anti-patterns, wp2next rules; 0–4),
   findings (P0–P3, each with WCAG criterion or metric, page, width, element, evidence, fix).
4. Tag every finding [mobile], [desktop-parity], [content] or [wp-quirk] (the WP original in
   content/rendered/<slug>.html has the same issue).
5. Final message: the report path, the score table, and counts by priority and tag.
```

### Codex, Cursor, others

- Second session or terminal tab in the same repo with the same brief (`$impeccable audit` in Codex,
  `/impeccable audit` in Cursor). Codex CLI: `codex exec "<brief>"`.
- No parallelism: run it inline.

## 4. Main thread: use the result

1. Read the report; confirm the `Method:` line and the score table.
2. Show the scores and every P0/P1 to the user.
3. WCAG failures (P0/P1) are fixed even in pixel mode, but on desktop they need approval and a
   departure entry (contrast tokens, focus rings, labels, link underlines). Propose the smallest
   change: a token value, a focus style in the shared component, a `<VisuallyHidden>` label.
4. Performance findings: fix in code (image sizes via `<Img>`, font loading, third-party tags
   gated by consent and loaded through GTM or `Analytics.tsx`, per `wp2next.json` `tracking.tagManager`).
   Never remove a tracking tag or the consent banner (`tracking.cmp`) to win a score without asking.
5. Queue mobile and polish-level items for `wp2next polish`.
6. Stop any server this command started.
7. migrate phase 10 and facelift: keep the report path in `wp2next.json` notes or CLAUDE.md
   "Current state" so the next audit can be compared against it.

## 5. Map into CLAUDE.md "Intentional departures"

- Every approved desktop change from an audit finding:
  `- <what> — <WCAG x.y.z / metric, finding id> — approved by <name> — <YYYY-MM-DD>`
  under **Intentional departures from WP**, and the same in `wp2next.json` `departures[]`
  (shape in `references/config.md`).
- Token changes also get a comment in `tokens.css` next to the value (see process-rules "Tokens").
- A finding the user chooses to keep (e.g. WP brand color that fails contrast on a decorative
  element) goes into CLAUDE.md as a known issue with the reason, so later sessions don't re-raise it.

## 6. Fallback checklist (no impeccable)

Accessibility (WCAG 2.2 AA):
- Landmarks (`header`, `nav`, `main`, `footer`); one H1; no skipped heading levels.
- Every image has meaningful `alt` or `alt=""` if decorative.
- Text contrast 4.5:1 (3:1 for ≥24px or ≥19px bold); UI and focus indicators 3:1.
- Keyboard: every control reachable; visible focus; focus not hidden by sticky header (2.4.11);
  skip link; drawer traps focus and closes on Escape.
- Targets ≥24×24 CSS px (2.5.8). Forms: labels tied to inputs, errors announced, `autocomplete` set.
- `lang` on `<html>`; link text makes sense out of context; no autoplay with sound.
Performance:
- LCP image not lazy, has width/height, preloaded or `priority`; fonts `display=swap`.
- No layout shift from late fonts, embeds or cookie banners (the CMP banner should overlay, not push
  content). Third-party scripts only via GTM, or via `Analytics.tsx` when `tracking.tagManager` is `none`.
- Page weight and request count compared with the WP page (note both).
Theming: all colors, fonts, spacing from `tokens.css`; no raw hex in modules (`pnpm lint`).
Responsive: 320, 390, 768, 1024, 1440, 1920 — no horizontal scroll, no clipped text, tables scroll.
Anti-patterns: inline styles, utility classes, one-off markup outside shared components,
`<div onClick>`, `<Image>` instead of `<Img>`.
Tools if available: `pnpm dlx impeccable detect`, Lighthouse in the browser pane, Playwright + axe.

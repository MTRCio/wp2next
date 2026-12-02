// Doc-page pieces for the /components/ library, each shown with fixture data before it goes into a
// docs route. Fixtures are plain examples, not claims.

import { Specimen, State } from "@/app/components/Specimen";
import { Callout } from "@/components/docs/Callout";
import { CodeBlock } from "@/components/docs/CodeBlock";
import { DocBody } from "@/components/docs/DocBody";
import { DocFact, DocFacts, GlossaryMeta, GlossaryMetaLine } from "@/components/docs/DocParts";
import { DocPager } from "@/components/docs/DocPager";
import { DocBands, HeroFacts, HeroGroup, PageHero, StepNumber } from "@/components/docs/PageBands";
import { splitAtFirstH2, splitOpening, splitSections } from "@/components/docs/bands";
import { DocCell, DocRow, DocTable } from "@/components/docs/DocTable";
import { GlossaryTerm } from "@/components/docs/GlossaryTerm";
import { HeroPickers } from "@/components/docs/HeroPickers";
import { LegalHero, LegalText } from "@/components/docs/LegalPage";
import { DocIndex } from "@/components/docs/DocIndex";
import { MoveProgress } from "@/components/docs/MoveProgress";
import { RunOverview } from "@/components/docs/RunOverview";
import { ResumeProgress } from "@/components/docs/ResumeProgress";
import { ProgressSummary, StepCheck, StepStatus, StepTick } from "@/components/docs/StepProgress";
import { OsPanel, OsTabs, ToolPanel, ToolTabs } from "@/components/docs/ToolTabs";
import { Link } from "@/components/ui/Link";
import { OSPicker } from "@/components/ui/OSPicker";
import { ToolPicker } from "@/components/ui/ToolPicker";
import { Section } from "@/components/layout/Section";
import { buildMatchers, parseGlossary } from "@/lib/markdown/glossary";
import { renderDoc } from "@/lib/markdown/pipeline";
import { getLegal } from "@/lib/legal";
import type { Element, Root } from "hast";
import type { ReactNode } from "react";
import styles from "./DocsLibrary.module.css";

/** A full-width labeled cell that lets wide content (tables, code) scroll instead of widening the page. */
function Wide({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className={styles.wide}>
      <figcaption className={styles.label}>{label}</figcaption>
      {children}
    </figure>
  );
}

const TABS = [
  { id: "claude-desktop", label: "Claude desktop" },
  { id: "claude-code", label: "Claude Code (terminal)" },
  { id: "codex", label: "Codex" },
  { id: "cursor", label: "Cursor" },
];

const OS_TABS = [
  { id: "macos", label: "macOS" },
  { id: "windows", label: "Windows" },
];

// The library's own fixture routes: ticks set here are stored like real progress, under these keys.
const FIXTURE_STEPS = ["/components/#fixture-step-1", "/components/#fixture-step-2", "/components/#fixture-step-3"];

const FIXTURE_GLOSSARY = `# Glossary

## Redirect

A rule that sends visitors and search engines from an old URL to the new one.

Aliases: 301 redirect

## Parity

How closely the new page matches the old one, measured page by page.
`;

const FIXTURE_DOC = `# Step 2: Fixture step
<!-- step: required -->

Every old URL gets a redirect, and each page is checked for parity before launch.

**Time:** about 10 min · **Cost:** free · **You need:** a terminal

## Do this

1. Run the command for your tool.

<!-- tools -->
**Claude desktop**
In the Code tab, type:
\`\`\`text
/wp2next:status
\`\`\`
**Claude Code (terminal)**
\`\`\`text
/wp2next:status
\`\`\`
**Codex**
\`\`\`bash
$wp2next status
\`\`\`
**Cursor**
\`\`\`bash
/wp2next status
\`\`\`
<!-- /tools -->

2. Check the version in a terminal.

<!-- os -->
**macOS**
\`\`\`bash
node --version
\`\`\`
**Windows**
\`\`\`powershell
node --version
\`\`\`
<!-- /os -->

> [!TIP]
> A redirect here is already marked, so this one is plain text.

| | |
|---|---|
| Synopsis | \`wp2next status\` |
| Changes code | No |

**Next:** [Step 3](3-x.md)
`;

// The pipeline's other conventions, each in the smallest page that shows it: a rows table, a table
// that stacks on phones, a closed expander, and links whose text is a bare address.
const FIXTURE_EXTRAS = `# Fixture extras

Bare addresses show only their root domain: [https://code.example.com/docs/en/desktop-linux](https://code.example.com/docs/en/desktop-linux) and [learn.example.org/pricing](https://learn.example.org/pricing). Written link text stays as written: [the example pricing page](https://example.com/pricing).

<!-- table: rows -->
| Item | What it is for | Typical cost |
|---|---|---|
| Hosting | Example service. Runs the new site | $20/month |
| Content editing | Example service. Where you change the words | Usually $0 |
| Domain name | You keep it and pay your registrar as today | No change |

<details>
<summary>What the expander holds</summary>

A closed expander: plain words in the summary, any Markdown inside (a tools or os block may sit here too).

1. First line inside.
2. Second line inside.

</details>
`;

const FIXTURE_STACK = `# Fixture stack

| Account | Why you need it | Time |
|---|---|---|
| Example code host | Stores the code | 5 min |
| Example hosting | Runs the site | 5 min |
`;

const extrasFixture = (source: string, stackTables = false) =>
  renderDoc(source, { file: "fixture-extras.md", resolve: (href) => ({ href: href.endsWith(".md") ? "/components/" : href }), matchers: [], stackTables });

function pipelineFixture() {
  const { entries } = parseGlossary(FIXTURE_GLOSSARY);
  return renderDoc(FIXTURE_DOC, {
    file: "fixture.md",
    resolve: (href) => ({ href: href.endsWith(".md") ? "/components/" : href }),
    matchers: buildMatchers(entries),
    stripPager: true,
  });
}

function visitElements(node: Root | Element, fn: (el: Element) => void) {
  for (const c of node.children) {
    if (c.type === "element") {
      fn(c);
      visitElements(c, fn);
    }
  }
}

/** The pipeline fixture on the banded template, split as a step page is (hero, then one band per H2). */
function BandsFixture({ hast }: { hast: Root }) {
  // The DocBody specimen renders the same fixture: prefix the heading ids so they stay unique.
  const copy = structuredClone(hast);
  visitElements(copy, (el) => {
    if (typeof el.properties.id === "string") el.properties.id = `lib-bands-${el.properties.id}`;
    if (typeof el.properties.href === "string" && el.properties.href.startsWith("#")) el.properties.href = `#lib-bands-${el.properties.href.slice(1)}`;
  });
  const { intro, rest } = splitAtFirstH2(copy);
  const opening = splitOpening(intro);
  return (
    <div>
      <PageHero
        titleLevel={3}
        titleId="lib-bands-title"
        title={
          <>
            <StepNumber number={2} of={3} />
            Fixture step
          </>
        }
      >
        <HeroGroup>
          {opening.facts && <HeroFacts facts={opening.facts} />}
          <StepStatus route={FIXTURE_STEPS[1]} checkId="lib-bands-check" />
        </HeroGroup>
        <DocBody hast={opening.lead} density="calm" />
      </PageHero>
      <DocBands
        sections={splitSections(rest)}
        bleed={false}
        closing={<StepCheck id="lib-bands-check" route={FIXTURE_STEPS[1]} label="I've finished step 2 (fixture)" />}
      />
    </div>
  );
}

/** A hero without a step number: the extras and help pages (the "Optional" tag), a lead band, the front page's answer rhythm. */
function OptionalHeroFixture() {
  const { hast } = extrasFixture(`# Fixture extra

An optional page's opening paragraph: what it is for and who needs it.

Content before the first heading that is not the opening becomes a lead band without a heading.

## Who needs it

The first paragraph under a heading is the answer, at lede size (answers).

More detail in reading size.

## How to set it up

A second band, white after the gray one; the closing band then gets a rule.
`);
  const copy = structuredClone(hast);
  visitElements(copy, (el) => {
    if (typeof el.properties.id === "string") el.properties.id = `lib-optional-${el.properties.id}`;
  });
  const { intro, rest } = splitAtFirstH2(copy);
  const opening = splitOpening(intro);
  return (
    <div>
      <PageHero titleLevel={3} titleId="lib-optional-title" title="Fixture extra" tag="Optional">
        <DocBody hast={opening.lead} density="calm" />
      </PageHero>
      <DocBands lead={opening.rest} sections={splitSections(rest)} answers bleed={false} closing={<p>Closing band: the source line and the pager.</p>} />
    </div>
  );
}

/** The accessibility statement's hero and first two sections, ids prefixed so they don't clash. */
function LegalFixture() {
  const page = getLegal("/accessibility/");
  const body = structuredClone(page.body);
  const third = body.children.filter((n) => n.type === "element" && n.tagName === "h2")[2];
  if (third) body.children = body.children.slice(0, body.children.indexOf(third));
  visitElements(body, (el) => {
    if (typeof el.properties.id === "string") el.properties.id = `lib-legal-${el.properties.id}`;
    if (typeof el.properties.href === "string" && el.properties.href.startsWith("#")) el.properties.href = `#lib-legal-${el.properties.href.slice(1)}`;
  });
  return (
    <div>
      <LegalHero page={page} titleId="lib-legal-title" titleLevel={3} />
      <LegalText body={body} bleed={false} />
    </div>
  );
}

/** Rendered by src/app/components/page.tsx. */
export function DocsLibrary() {
  const fixture = pipelineFixture();
  const extras = extrasFixture(FIXTURE_EXTRAS);
  const stacked = extrasFixture(FIXTURE_STACK, true);
  return (
    <>
      <Specimen
        id="docs-body"
        title="DocBody (docs pipeline, end to end)"
        note="Markdown from docs/ → src/lib/markdown/pipeline.ts → DocBody. This fixture uses every convention: step marker (read into page data), Time/Cost line, glossary terms (first use only), a tools block, an os block, a callout, a keyed table, and a Next line (dropped; the template draws the pager). On a Move my site page the template splits the body at the first H2: the opening goes in the hero, each H2 in a band of its own (see PageHero and DocBands below)."
        api={`renderDoc(markdown, { file, resolve, matchers, glossaryPage?, stepRoutes?, stripPager? }) → { title, description, step, hast, headings, links, issues }\n<DocBody hast density="calm|dense" part="main|intro|glossary" />`}
      >
        <Section as="div" tone="plain" space="sm" width="none" aria-label="Rendered fixture">
          <p>
            Title: <strong>{fixture.title}</strong> · step: <strong>{fixture.step}</strong> · description: {fixture.description}
          </p>
          <DocBody hast={fixture.hast} density="calm" />
        </Section>
      </Specimen>

      <Specimen
        id="docs-bands"
        title="PageHero, HeroFacts, DocBands (the banded Move my site template)"
        note="The one template for /start/ and every step page (BandedPage wraps these with the step list or “On this page” in the right margin). The hero: the title with its step number, the Time / Cost / You need strip (one run of text per fact on phones; three columns from 960px, a long Time on its own row), the step's finished state, what the step does, then the pickers (folded to one line once they're known, and on phones until then). After it, one band per H2, alternating light gray and white from the first, then a closing band for the tick, the source line and the pager. The rendered fixture below is split exactly as a step page is; the grounds don't bleed here."
        api={`splitAtFirstH2(hast) → { intro, rest }; splitOpening(intro) → { lead, facts, rest }; splitSections(rest) → [{ id, hast }]\n<BandedPage nav? navPlacement="before|after" hero>…</BandedPage>\n<PageHero title tag?>…</PageHero>  <HeroFacts facts />  <StepNumber number of />\n<DocBands lead? sections answers? closing? bleed? />`}
      >
        <BandsFixture hast={fixture.hast} />
      </Specimen>

      <Specimen
        id="docs-hero-states"
        title="PageHero states, StepStatus, HeroPickers"
        note="An optional or help page's hero: no step number, a plain “Optional” tag after the title (never above it); content before the first H2 that isn't the opening becomes a lead band without a heading; answers sets the first paragraph under each H2 at lede size (the /start/ index). StepStatus is a step's finished state under its facts: “Not done yet” links to the tick at the end of the page; “Done” once ticked (tick the fixture StepChecks below to switch these). HeroPickers folds the pickers to one line once the tool and computer are known (a pick, or the detected system) with Change; unset, the pickers show in full from 960px and fold to “Pick yours” on phones; open, a Done button folds them again. Folded and unset follow the pickers on this page (Clear them to see unset); the open state is fixed here."
        api={`<PageHero title tag? titleLevel?={1|2|3} titleId?>…</PageHero>\n<DocBands lead? sections answers? closing? bleed? />\n<StepStatus route checkId />\n<HeroPickers tools os defaultOpen?>{pickers}</HeroPickers>`}
      >
        <OptionalHeroFixture />
        <div>
          <State label="StepStatus, fixture 1 (not done until ticked)">
            <StepStatus route={FIXTURE_STEPS[0]} checkId="docs-progress" />
          </State>
          <State label="StepStatus, fixture 3">
            <StepStatus route={FIXTURE_STEPS[2]} checkId="docs-progress" />
          </State>
          <Wide label="HeroPickers, tool and computer (folded once both are known, else unset)">
            <HeroPickers tools os>
              <ToolPicker legend="Your AI tool (hero fixture)" />
              <OSPicker legend="Your computer (hero fixture)" />
            </HeroPickers>
          </Wide>
          <Wide label="HeroPickers, computer only (an os-only page)">
            <HeroPickers tools={false} os>
              <OSPicker legend="Your computer (os-only fixture)" />
            </HeroPickers>
          </Wide>
          <Wide label="HeroPickers, open">
            <HeroPickers tools os defaultOpen>
              <ToolPicker legend="Your AI tool (open fixture)" />
              <OSPicker legend="Your computer (open fixture)" />
            </HeroPickers>
          </Wide>
        </div>
      </Specimen>

      <Specimen id="docs-callout" title="Callout" note="GitHub alerts: NOTE, TIP, WARNING only (docs/CONVENTIONS.md 5)." api={`<Callout kind="note|tip|warning">…</Callout>`}>
        <Section as="div" tone="plain" space="sm" width="none" aria-label="Callouts">
          <div>
            <State label="note">
              <Callout kind="note">
                <p>Useful background. Nothing to do here.</p>
              </Callout>
            </State>
            <State label="tip">
              <Callout kind="tip">
                <p>A shortcut or recommendation.</p>
              </Callout>
            </State>
            <State label="warning">
              <Callout kind="warning">
                <p>Something that can cost money, lose data or break the live site.</p>
              </Callout>
            </State>
          </div>
        </Section>
      </Specimen>

      <Specimen
        id="docs-code"
        title="CodeBlock"
        note="The block variant of CopyField, for fenced code. Copied state lasts 2.4s and is announced; a blocked clipboard selects the code."
        api={`<CodeBlock value lang? />`}
      >
        <Section as="div" tone="muted" space="sm" width="none" aria-label="Code blocks">
          <Wide label="bash, multi-line">
            <CodeBlock lang="bash" value={"node --version     # v24.x\npnpm --version     # 11.10.0"} />
          </Wide>
          <Wide label="text, long line (scrolls)">
            <CodeBlock lang="text" value="Inside Claude Code (type claude in Terminal first), type these lines one at a time and wait for each to finish before the next." />
          </Wide>
        </Section>
      </Specimen>

      <Specimen
        id="docs-tools"
        title="ToolTabs and ToolPanel"
        note="A docs tools block. Follows the site-wide tool (pick one in the ToolPicker above): picked → only that panel with “Show other tools”; unset → a tab per tool (arrow keys, Home, End). Claude desktop comes first."
        api={`<ToolTabs tabs={[{ id, label }]}>\n  <ToolPanel tool="claude-desktop">…</ToolPanel>\n</ToolTabs>`}
      >
        <Section as="div" tone="plain" space="sm" width="none" aria-label="Tool tabs">
          <ToolTabs tabs={TABS}>
            <ToolPanel tool="claude-desktop">
              <p>In the Code tab, type:</p>
              <CodeBlock lang="text" value="/wp2next:init" />
            </ToolPanel>
            <ToolPanel tool="claude-code">
              <CodeBlock lang="text" value="/wp2next:init" />
            </ToolPanel>
            <ToolPanel tool="codex">
              <CodeBlock lang="bash" value="$wp2next init" />
            </ToolPanel>
            <ToolPanel tool="cursor">
              <p>Open the agent chat (Cmd+I), then type:</p>
              <CodeBlock lang="bash" value="/wp2next init" />
            </ToolPanel>
          </ToolTabs>
        </Section>
      </Specimen>

      <Specimen
        id="docs-os"
        title="OsTabs and OsPanel"
        note="A docs os block. Follows the site-wide system (OSPicker): detected from this browser until the reader picks one, then remembered. Here one sits inside a tool panel, ruled in from the margin; os inside tools (and tools inside os) is allowed, a block inside its own kind is not."
        api={`<OsTabs tabs={[{ id: "macos", label: "macOS" }, { id: "windows", label: "Windows" }]}>\n  <OsPanel os="windows">…</OsPanel>\n</OsTabs>`}
      >
        <Section as="div" tone="plain" space="sm" width="none" aria-label="OS tabs">
          <OsTabs tabs={OS_TABS}>
            <OsPanel os="macos">
              <p>Open Terminal, then type:</p>
              <CodeBlock lang="bash" value="node --version" />
            </OsPanel>
            <OsPanel os="windows">
              <p>Open PowerShell in Windows Terminal, then type:</p>
              <CodeBlock lang="powershell" value="node --version" />
            </OsPanel>
          </OsTabs>
          <ToolTabs tabs={TABS.slice(0, 2)}>
            <ToolPanel tool="claude-desktop">
              <p>Fixture: os block nested in a tool panel.</p>
              <OsTabs tabs={OS_TABS}>
                <OsPanel os="macos">
                  <p>Press Ctrl+` to open the terminal pane.</p>
                </OsPanel>
                <OsPanel os="windows">
                  <p>Press Ctrl+` to open the terminal pane (PowerShell).</p>
                </OsPanel>
              </OsTabs>
            </ToolPanel>
            <ToolPanel tool="claude-code">
              <p>Fixture: the terminal you started Claude Code in.</p>
            </ToolPanel>
          </ToolTabs>
        </Section>
      </Specimen>

      <Specimen id="docs-term" title="GlossaryTerm" note="First use of a glossary term on a page. A Toggletip linking to /glossary/#slug." api={`<GlossaryTerm slug term tip>{text}</GlossaryTerm>`}>
        <Section as="div" tone="muted" space="sm" width="none" aria-label="Glossary term">
          <p>
            Every old URL gets a{" "}
            <GlossaryTerm slug="redirect" term="Redirect" tip="A rule that sends visitors and search engines from an old URL to the new one.">
              redirect
            </GlossaryTerm>{" "}
            before launch.
          </p>
        </Section>
      </Specimen>

      <Specimen
        id="docs-table"
        title="DocTable"
        note="Markdown tables: bold column heads over an ink rule, thin rules between rows. keyed = no header row (command synopsis tables): the first column becomes row headers. steps = the Move my site step table, with a Done mark per row. Wide tables scroll in a focusable region."
        api={`<DocTable kind="default|keyed|steps" caption?>…</DocTable>\n<DocRow step? stepHead?> <DocCell as="th|td" data-align?>`}
      >
        <Section as="div" tone="plain" space="sm" width="none" aria-label="Tables">
          <Wide label="default">
            <DocTable caption="Table: default specimen">
              <thead>
                <DocRow>
                  <DocCell as="th" scope="col">Item</DocCell>
                  <DocCell as="th" scope="col">Typical cost</DocCell>
                </DocRow>
              </thead>
              <tbody>
                <DocRow>
                  <DocCell as="td">wp2next</DocCell>
                  <DocCell as="td">$0</DocCell>
                </DocRow>
                <DocRow>
                  <DocCell as="td">Example service</DocCell>
                  <DocCell as="td">See its pricing page</DocCell>
                </DocRow>
              </tbody>
            </DocTable>
          </Wide>
          <Wide label="keyed">
            <DocTable kind="keyed" caption="Table: keyed specimen">
              <tbody>
                <DocRow>
                  <DocCell as="th" scope="row">Synopsis</DocCell>
                  <DocCell as="td">
                    <code>wp2next status</code>
                  </DocCell>
                </DocRow>
                <DocRow>
                  <DocCell as="th" scope="row">Changes code</DocCell>
                  <DocCell as="td">No</DocCell>
                </DocRow>
              </tbody>
            </DocTable>
          </Wide>
          <Wide label="steps (marks are live)">
            <DocTable kind="steps" caption="Table: steps specimen">
              <thead>
                <DocRow stepHead>
                  <DocCell as="th" scope="col">Step</DocCell>
                  <DocCell as="th" scope="col">What you do</DocCell>
                </DocRow>
              </thead>
              <tbody>
                {FIXTURE_STEPS.map((r, i) => (
                  <DocRow key={r} step={r}>
                    <DocCell as="td">
                      <Link href="/components/#docs-table">{`${i + 1}. Fixture step`}</Link>
                    </DocCell>
                    <DocCell as="td">Example row</DocCell>
                  </DocRow>
                ))}
              </tbody>
            </DocTable>
          </Wide>
        </Section>
      </Specimen>

      <Specimen
        id="docs-extras"
        title="Rows and stacking tables, expanders, bare-address links (docs pipeline)"
        note="Rendered from Markdown, as the docs are. rows (<!-- table: rows --> before a table, the docs/start cost and step tables): each row is a title with its body under it, then short values at the end; on phones the values follow the body as labeled lines. stack (every Move my site page): on phones each row becomes a block, its first cell the title, every other cell under its column head. <details><summary> becomes a closed expander (a chevron, plain words; tools and os blocks may sit inside; they don't nest). A link whose text is a bare address shows only the root domain, with an external mark and the full host and path as hidden words; written link text stays as written."
        api={`<!-- table: rows -->  →  <DocTable rows> with <DocCellTitle> <DocCellBody> <DocCellValue>\nrenderDoc(md, { stackTables: true })  →  <DocTable stack> with <DocCell label lead?>\n<details><summary>Plain words</summary> … </details>  →  doc-details\n[https://code.example.com/docs](…)  →  <Link external>example.com<VisuallyHidden>, code.example.com, docs</VisuallyHidden></Link>`}
      >
        <Section as="div" tone="plain" space="sm" width="none" aria-label="Pipeline extras">
          <DocBody hast={extras.hast} density="calm" />
        </Section>
        <Wide label="stack (narrow the window below 960px to see the blocks)">
          <DocBody hast={stacked.hast} density="calm" />
        </Wide>
      </Specimen>

      <Specimen
        id="docs-progress"
        title="StepCheck, StepTick, ProgressSummary"
        note="Ticks are saved in this browser (localStorage key wp2next.progress, falls back to this page view). Summary states: none, partial, complete."
        api={`<StepCheck route label />\n<StepTick route size="sm|md" />\n<ProgressSummary routes noun? />`}
      >
        <Section as="div" tone="plain" space="sm" width="none" aria-label="Progress">
          <div>
            {FIXTURE_STEPS.map((r, i) => (
              <State key={r} label={`StepCheck, fixture ${i + 1}`}>
                <StepCheck route={r} label={`Step ${i + 1} done`} />
              </State>
            ))}
            <State label="StepTick (fixture 1)">
              <StepTick route={FIXTURE_STEPS[0]} />
            </State>
            <Wide label="ProgressSummary (tick the boxes to see partial and complete)">
              <ProgressSummary routes={FIXTURE_STEPS} />
            </Wide>
          </div>
        </Section>
      </Specimen>

      <Specimen
        id="docs-resume"
        title="ResumeProgress"
        note="“Your progress” at the top of /start/: none done → “Start with step 1”; some done → “Continue with step N: title” to the first unfinished step and “N of 7 done”; all done → “All seven steps done” and a plain link to the last step. The button is the view's only orange action. “Reset progress” (quiet, shown once anything is ticked) asks inline, Clear or Keep (Escape keeps), clears every tick in this browser and announces it in a live region; every mark on the page updates without a reload. Driven here by the fixture ticks above."
        api={`<ResumeProgress steps={[{ route, number, title }]} id? title? />`}
      >
        <Section as="div" tone="plain" space="sm" width="none" aria-label="Your progress">
          <ResumeProgress
            id="fixture-progress"
            steps={FIXTURE_STEPS.map((route, i) => ({ route, number: i + 1, title: ["Fixture step one", "Fixture step two", "Fixture step three"][i] }))}
          />
        </Section>
      </Specimen>

      <Specimen id="docs-facts" title="DocFacts, GlossaryMeta" note="A step page's Time / Cost / You need line as label and value pairs (it sits in the step's gray opening block); a glossary entry's Related and Aliases lines." api={`<DocFacts><DocFact label>…</DocFact></DocFacts>\n<GlossaryMeta><GlossaryMetaLine label="Related|Aliases">…</GlossaryMetaLine></GlossaryMeta>`}>
        <Section as="div" tone="muted" space="sm" width="none" aria-label="Facts and glossary meta">
          <DocFacts>
            <DocFact label="Time">about 10 min</DocFact>
            <DocFact label="Cost">free</DocFact>
            <DocFact label="You need">a terminal and the AI tool from step 1</DocFact>
          </DocFacts>
          <GlossaryMeta>
            <GlossaryMetaLine label="Related">
              <Link href="/glossary/#parity">Parity</Link>
            </GlossaryMetaLine>
            <GlossaryMetaLine label="Aliases">301 redirect</GlossaryMetaLine>
          </GlossaryMeta>
        </Section>
      </Specimen>

      <Specimen
        id="docs-progress-list"
        title="MoveProgress"
        note="The Move my site progress list: the seven steps with done / current / not-yet marks, then the optional extras and help pages. In the right margin on desktop; below 960px a bar pinned to the top of the viewport (“Step 2 of 7 · 1 done”, All steps) opens it. Marks follow the ticks saved in this browser; tick the fixture StepChecks above to see done."
        api={`<MoveProgress steps={[{ route, label }]} extras={[{ route, label }]} help={[{ route, label }]} current />`}
      >
        <div className={styles.narrow}>
          <MoveProgress
            steps={[
              { route: FIXTURE_STEPS[0], label: "Fixture step one" },
              { route: FIXTURE_STEPS[1], label: "Fixture step two" },
              { route: FIXTURE_STEPS[2], label: "Fixture step three" },
            ]}
            extras={[{ route: "/components/#fixture-extra", label: "Fixture extra" }]}
            help={[{ route: "/components/#docs-progress-list", label: "If it stops" }]}
            current={FIXTURE_STEPS[1]}
          />
        </div>
      </Specimen>

      <Specimen
        id="docs-index"
        title="DocIndex and DocPager"
        note="The side index of Run migrations, the FAQ and the glossary (a full-width button opens it on phones), and the previous / next links at the foot of every doc page. Run migrations uses flat links at the top, then folding groups: each is a 44px heading button with its page count, closed unless the current page is inside, remembering nothing; so every group heading fits on one screen. The current page's link is scrolled into the index box on load."
        api={`<DocIndex label groups={[{ label, href?, hrefLabel?, collapsible?, flat?, items: [{ href, label, tick?, code?, children? }] }]} current footer? />\n<DocPager prev? next? />  // { href, label }`}
      >
        <div>
          <State label="DocIndex, folding groups: current page in Commands, so only Commands is open">
            <div className={styles.narrow}>
              <DocIndex
                label="Run migrations (fixture, folding)"
                current="/components/#docs-index"
                groups={[
                  { label: "Start", flat: true, items: [{ href: "/components/#docs-body", label: "Overview" }, { href: "/components/#docs-tools", label: "Quick start" }] },
                  {
                    label: "Commands",
                    href: "/components/#docs-code",
                    hrefLabel: "All commands",
                    collapsible: true,
                    items: [
                      { href: "/components/#docs-index", label: "status", code: true, children: [{ href: "#docs-index", label: "A section" }] },
                      { href: "/components/#docs-os", label: "doctor", code: true },
                    ],
                  },
                  { label: "Reference", href: "/components/#docs-table", hrefLabel: "About the reference", collapsible: true, items: [{ href: "/components/#docs-facts", label: "Fixture setting" }] },
                  { label: "Guides", collapsible: true, items: [{ href: "/components/#docs-callout", label: "Fixture guide" }] },
                ]}
              />
            </div>
          </State>
          <State label="DocIndex, plain groups (the FAQ), current = the second page, with its sections">
            <div className={styles.narrow}>
              <DocIndex
                label="Run migrations (fixture)"
                current="/components/#docs-index"
                groups={[
                  {
                    label: "Guides",
                    items: [
                      { href: "/components/#docs-body", label: "Fixture guide" },
                      { href: "/components/#docs-index", label: "Fixture guide, current", children: [{ href: "#docs-index", label: "A section" }] },
                    ],
                  },
                  { label: "Commands", items: [{ href: "/components/#docs-code", label: "status", code: true }] },
                ]}
              />
            </div>
          </State>
          <Wide label="DocPager">
            <DocPager prev={{ href: "/components/#docs-body", label: "Step 1: Fixture step" }} next={{ href: "/components/#docs-tools", label: "Step 3: Fixture step" }} />
          </Wide>
        </div>
      </Specimen>

      <Specimen
        id="docs-legal"
        title="LegalPage, LegalHero, LegalText"
        note="The legal pages (/privacy/, /terms/, /accessibility/) from content/legal/*.md, approved text that is never edited here. The docs pipeline renders it with no glossary tooltips; the hero holds the title, the effective date and the plain-language summary on light gray as the lead; the numbered sections follow in one white band (a legal text reads as one document, so no band per section), with “On this page” from the H2s in the right margin (a bar under the hero on phones). Tables stack on phones. A bare address of this site stays a site link showing its host; other bare addresses show their root domain. Shown: the accessibility statement's first two sections."
        api={`getLegal("/terms/") → { title, description, effective, summary, body, headings }\n<LegalPage route="/privacy/|/terms/|/accessibility/" />  (BandedPage + ScrollNav + the two below)\n<LegalHero page titleId? titleLevel? />  <LegalText body bleed? />\nlegalMetadata(route) → title "Terms of use · wp2next", description from the summary, canonical`}
      >
        <Wide label="LegalHero and LegalText (grounds don't bleed here)">
          <LegalFixture />
        </Wide>
      </Specimen>

      <Specimen
        id="docs-run-overview"
        title="RunOverview"
        note="The Run migrations landing (/guides/): a title, one sentence, then entry blocks divided by 1px rules, never cards. On desktop each block's heading sits in a narrow column beside its links. Only the quick start block's link is the primary button (the view's one orange). Numbered lists mean an order to follow; grouped lists use small headings."
        api={`<RunOverview title lead note? blocks={[{ id, title, summary, href?, more?, primary?, ordered?, links?: [{ href, label, code?, note? }], groups?: [{ label, links }] }]}>{footer?}</RunOverview>`}
      >
        <Wide label="RunOverview with fixture pages (Example)">
          <RunOverview
            title="Run migrations (fixture)"
            level={3}
            titleId="lib-run-overview-title"
            lead="Example: one sentence that says who these pages are for."
            note="Example: a muted line pointing first-timers elsewhere."
            blocks={[
              {
                id: "lib-overview-start",
                title: "Fixture start",
                summary: "Example: the short path, in order.",
                href: "/components/#docs-body",
                more: "Open the fixture start",
                primary: true,
                ordered: true,
                links: [
                  { href: "/components/#docs-body", label: "Install" },
                  { href: "/components/#docs-code", label: "init", code: true, note: "Example note" },
                ],
              },
              {
                id: "lib-overview-commands",
                title: "Fixture commands",
                summary: "Example: the ones used most.",
                href: "/components/#docs-code",
                more: "All fixture commands",
                links: [{ href: "/components/#docs-code", label: "status", code: true, note: "Example note" }],
              },
              {
                id: "lib-overview-guides",
                title: "Fixture guides",
                summary: "Example: grouped as their index groups them.",
                groups: [
                  { label: "Setup", links: [{ href: "/components/#docs-tools", label: "Fixture guide" }] },
                  { label: "Upkeep", links: [{ href: "/components/#docs-os", label: "Fixture guide" }] },
                ],
              },
            ]}
          />
        </Wide>
      </Specimen>
    </>
  );
}

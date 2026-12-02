import type { Root } from "hast";
import type { ReactNode } from "react";
import { Heading } from "@/components/ui/Heading";
import { Link } from "@/components/ui/Link";
import { OSPicker } from "@/components/ui/OSPicker";
import { SkipLink } from "@/components/ui/SkipLink";
import { ToolPicker } from "@/components/ui/ToolPicker";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { QUICK_START_ROUTE, glossaryEntries, moveSteps, neighbors, runNav, type DocPage } from "@/lib/docs";
import { DocBody } from "./DocBody";
import { DocIndex, type DocIndexGroup } from "./DocIndex";
import { DocPager, type PagerLink } from "./DocPager";
import { MoveProgress } from "./MoveProgress";
import { RunOverview, type OverviewBlock } from "./RunOverview";
import { HeroPickers } from "./HeroPickers";
import { BandedPage, DocBands, HeroFacts, HeroGroup, PageHero, StepNumber } from "./PageBands";
import { ProgressSummary, StepCheck, StepStatus } from "./StepProgress";
import { hasContent, splitAtFirstH2, splitOpening, splitSections } from "./bands";
import styles from "./DocTemplate.module.css";

// Page templates for the docs routes. Server components: they read the build-time docs engine.

const TOOL_HINT = "Pick the AI tool you'll use. Every command on these pages switches to it, and this browser remembers.";
const OS_HINT = "Pick your computer's system. Steps that differ switch to it, and this browser remembers.";

const sections = (p: DocPage) => p.headings.map((h) => ({ href: `#${h.id}`, label: h.text }));

/** Split off a page's opening paragraphs (what the page is about), so the pickers can follow them. */
function splitLead(hast: Root): { lead: Root; rest: Root } {
  let i = 0;
  while (i < hast.children.length) {
    const n = hast.children[i];
    if (n.type === "element" && n.tagName === "p") i++;
    else if (n.type === "text" && !n.value.trim()) i++;
    else break;
  }
  return { lead: { ...hast, children: hast.children.slice(0, i) }, rest: { ...hast, children: hast.children.slice(i) } };
}

type Layout = "aside-start" | "single";

function Frame({ track, layout, aside, children, pager }: { track: string; layout: Layout; aside?: ReactNode; children: ReactNode; pager?: ReactNode }) {
  return (
    <main id="main" className={styles.page} data-track={track}>
      {/* With a side index, keyboard users can pass it: the index comes first in source order. */}
      {aside && <SkipLink target="page-content">Skip to the page</SkipLink>}
      <div className={styles.layout} data-layout={layout}>
        {aside && <div className={styles.aside}>{aside}</div>}
        <div id="page-content" className={styles.main}>
          {children}
          {pager}
        </div>
      </div>
    </main>
  );
}

export function SourceLine({ page }: { page: DocPage }) {
  return (
    <p className={styles.source}>
      This page is <code>docs/{page.file}</code> in the wp2next repository.{" "}
      <Link href={page.sourceUrl} external>
        Read or edit it on GitHub
      </Link>
    </p>
  );
}

/** "Your AI tool" and "Your computer", as the page needs them. */
export function PickerSet({ tools, os }: { tools: boolean; os: boolean }) {
  return (
    <>
      {tools && <ToolPicker legend="Your AI tool" unsetHint={TOOL_HINT} />}
      {os && <OSPicker legend="Your computer" unsetHint={OS_HINT} />}
    </>
  );
}

function Pickers({ tools, os }: { tools: boolean; os: boolean }) {
  if (!tools && !os) return null;
  return (
    <div className={styles.pickers}>
      <PickerSet tools={tools} os={os} />
    </div>
  );
}

// --- Move my site -----------------------------------------------------------------------------

const link = (p: DocPage) => ({ route: p.route, label: p.shortTitle });
const pagerLink = (p: DocPage | undefined, label: (p: DocPage) => string): PagerLink | undefined => (p ? { href: p.route, label: label(p) } : undefined);

/** Where "Tick it at the end of the page" jumps to. */
const CHECK_ID = "step-finished";

/**
 * "Move my site": one step per page (and the extras overview, If it stops), on the banded template
 * shared with the /start/ index. The hero holds the title, the Time / Cost / You need strip, the
 * step's finished state, what the step does and the pickers; each H2 is a band; the seven steps sit
 * in the margin (a sticky bar on phones).
 */
export function MovePage({ page }: { page: DocPage }) {
  const steps = moveSteps();
  const required = steps.required.map((p) => p.route);
  const optional = steps.optional.map((p) => p.route);
  const { prev, next } = neighbors(page);
  const isExtrasIndex = page.route === "/start/optional/";
  const isStep = page.step !== undefined;
  const stepLabel = (p: DocPage) => (p.stepNumber !== undefined ? `Step ${p.stepNumber}: ${p.shortTitle}` : p.shortTitle);
  const { intro, rest } = splitAtFirstH2(page.hast);
  const opening = splitOpening(intro);

  const hero = (
    <PageHero
      title={
        <>
          {page.stepNumber !== undefined && <StepNumber number={page.stepNumber} of={required.length} />}
          {page.shortTitle}
        </>
      }
      tag={page.step === "optional" ? "Optional" : undefined}
    >
      {isStep && (
        <HeroGroup>
          {opening.facts && <HeroFacts facts={opening.facts} />}
          <StepStatus route={page.route} checkId={CHECK_ID} />
        </HeroGroup>
      )}
      {hasContent(opening.lead) && <DocBody hast={opening.lead} density="calm" part={isStep ? "main" : "intro"} />}
      {isStep && hasContent(opening.rest) && <DocBody hast={opening.rest} density="calm" />}
      {isExtrasIndex && <ProgressSummary routes={optional} noun="extras" />}
      {(page.hasTools || page.hasOs) && (
        <HeroPickers tools={page.hasTools} os={page.hasOs}>
          <PickerSet tools={page.hasTools} os={page.hasOs} />
        </HeroPickers>
      )}
    </PageHero>
  );

  return (
    <BandedPage
      nav={isExtrasIndex ? undefined : <MoveProgress key={page.route} steps={steps.required.map(link)} extras={steps.optional.map(link)} help={steps.other.map(link)} current={page.route} />}
      hero={hero}
    >
      <DocBands
        lead={isStep ? null : opening.rest}
        sections={splitSections(rest)}
        closing={
          <>
            {isStep && <StepCheck id={CHECK_ID} route={page.route} label={page.stepNumber ? `I've finished step ${page.stepNumber}` : `I've done this: ${page.shortTitle}`} />}
            <SourceLine page={page} />
            <DocPager prev={pagerLink(prev, stepLabel)} next={pagerLink(next, stepLabel)} />
          </>
        }
      />
    </BandedPage>
  );
}

// --- Run migrations -------------------------------------------------------------------------

/** The landing's title: the header link's words, so the two match. */
export const RUN_TITLE = "Run migrations";

function runIndex(): DocIndexGroup[] {
  const nav = runNav();
  const item = (p: DocPage, code = false) => ({ href: p.route, label: p.shortTitle, code, children: sections(p) });
  // Commands come before Reference and Guides: they are what people look up most. Each group folds
  // to one heading row (opening only where the current page is), so every group fits one screen.
  return [
    { label: "Start", flat: true, items: [{ href: "/guides/", label: "Overview" }, ...(nav.quickStart ? [item(nav.quickStart)] : [])] },
    { label: "Commands", href: "/reference/commands/", hrefLabel: "All commands", collapsible: true, items: nav.commands.map((p) => item(p, true)) },
    { label: "Reference", href: "/reference/", hrefLabel: "About the reference", collapsible: true, items: nav.reference.map((p) => item(p)) },
    { label: "Guides", collapsible: true, items: nav.guides.map((p) => ({ ...item(p), label: nav.guideLabel(p) })) },
  ];
}

/** Notes beside the most used commands on the overview (from the commands README's table, shortened). */
const TOP_COMMANDS: [string, string][] = [
  ["init", "Save your default answers, then run doctor"],
  ["doctor", "Check tools, logins and the install, and how to fix gaps"],
  ["migrate", "The whole move, in 12 checkpointed phases"],
  ["status", "Which phase a site is in, and what blocks it"],
  ["seo", "WordPress to Next parity (a launch gate), audit, AI search"],
  ["handoff", "Transfer the site's accounts to the client"],
];

const REFERENCE_NOTES: Record<string, string> = {
  "/reference/config/": "Every key in your user config and a site's wp2next.json",
  "/reference/environment-variables/": "Every variable a wp2next site uses",
  "/reference/scripts/": "The skill's helper scripts and how to call them",
};

function runOverviewBlocks(): OverviewBlock[] {
  const nav = runNav();
  const commandNote = new Map(TOP_COMMANDS);
  const topCommands = TOP_COMMANDS.map(([name]) => nav.commands.find((p) => p.route === `/reference/commands/${name}/`)).filter((p): p is DocPage => !!p);
  const qs = QUICK_START_ROUTE;
  return [
    {
      id: "quick-start",
      title: "Quick start",
      summary: "The short path, in order, for people at home in a terminal.",
      href: qs,
      more: "Open the quick start",
      primary: true,
      ordered: true,
      links: [
        { href: `${qs}#install`, label: "Install wp2next" },
        { href: `${qs}#init-save-your-defaults`, label: "init", code: true, note: "Save your defaults once" },
        { href: `${qs}#migrate`, label: "migrate", code: true, note: "Move a site, phase by phase" },
      ],
    },
    {
      id: "commands",
      title: "Commands",
      summary: `All ${nav.commands.length} commands, one page each. The ones used most:`,
      href: "/reference/commands/",
      more: `All ${nav.commands.length} commands`,
      links: topCommands.map((p) => ({ href: p.route, label: p.shortTitle, code: true, note: commandNote.get(p.route.split("/").at(-2) ?? "") })),
    },
    {
      id: "reference",
      title: "Reference",
      summary: "The exact details: settings, variables and scripts.",
      href: "/reference/",
      more: "About the reference",
      links: nav.reference.map((p) => ({ href: p.route, label: p.title, note: REFERENCE_NOTES[p.route] })),
    },
    {
      id: "guides",
      title: "Guides",
      summary: "How to do each part of a migration, from setup to upkeep.",
      groups: nav.guideGroups.map((g) => ({ label: g.label, links: g.pages.map((p) => ({ href: p.route, label: nav.guideLabel(p) })) })),
    },
  ];
}

function TrackLinks() {
  return (
    <>
      <Link href="/docs/" variant="quiet">
        All docs
      </Link>
      <Link href="/glossary/" variant="quiet">
        Glossary
      </Link>
      <Link href="/faq/" variant="quiet">
        Common questions
      </Link>
    </>
  );
}

/** "Run migrations": the same system, denser, with the index on the left. */
export function RunPage({ page }: { page: DocPage }) {
  const { prev, next } = neighbors(page);
  const isCommand = page.section === "/reference/commands/" && !page.isIndex;
  const hasPickers = page.hasTools || page.hasOs;
  const { lead, rest } = hasPickers ? splitLead(page.hast) : { lead: null, rest: page.hast };
  const aside = <DocIndex label="Run migrations" groups={runIndex()} current={page.route} footer={<TrackLinks />} />;
  const pager = <DocPager prev={pagerLink(prev, (p) => p.title)} next={pagerLink(next, (p) => p.title)} />;

  // The landing (docs/guides/README.md's route): a short overview instead of the long guides list.
  if (page.route === "/guides/") {
    return (
      <Frame track="run" layout="aside-start" aside={aside} pager={pager}>
        <RunOverview
          title={RUN_TITLE}
          lead="The commands, settings and guides for people who move WordPress sites with wp2next."
          note={
            <>
              Moving your own site for the first time? <Link href="/start/">Move my site</Link> is the plain-language path.
            </>
          }
          blocks={runOverviewBlocks()}
        >
          <footer className={styles.foot}>
            <SourceLine page={page} />
          </footer>
        </RunOverview>
      </Frame>
    );
  }

  return (
    <Frame track="run" layout="aside-start" aside={aside} pager={pager}>
      <article aria-labelledby="doc-title" className={styles.article}>
        <header className={styles.head} data-density="dense">
          <Heading level={1} size="2" id="doc-title" className={styles.title} code={isCommand}>
            {page.title}
          </Heading>
        </header>
        {lead && lead.children.length > 0 && <DocBody hast={lead} density="dense" />}
        <Pickers tools={page.hasTools} os={page.hasOs} />
        <DocBody hast={rest} density="dense" />
        <footer className={styles.foot}>
          <SourceLine page={page} />
        </footer>
      </article>
    </Frame>
  );
}

// --- Glossary, FAQ, docs index -----------------------------------------------------------------

/** All glossary terms with anchors, and a letter index. */
export function GlossaryPage({ page }: { page: DocPage }) {
  const entries = glossaryEntries();
  const first = new Map<string, string>();
  for (const e of entries) {
    const letter = e.term.replace(/^[^\p{L}\p{N}]+/u, "").charAt(0).toUpperCase();
    if (!first.has(letter)) first.set(letter, e.slug);
  }
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  return (
    <Frame
      track="docs"
      layout="aside-start"
      aside={
        <nav className={styles.letters} aria-label="Glossary by letter">
          <p className={styles.lettersLabel}>
            <data value={entries.length}>{entries.length}</data> terms, A to Z
          </p>
          <ul className={styles.letterList}>
            {letters.map((l) => (
              <li key={l}>
                {first.has(l) ? (
                  <Link variant="bare" className={styles.letter} href={`#${first.get(l)}`}>
                    {l}
                  </Link>
                ) : (
                  <span className={styles.letter} data-empty="">
                    {l}
                    <VisuallyHidden> (no terms)</VisuallyHidden>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </nav>
      }
    >
      <article aria-labelledby="doc-title" className={styles.article}>
        <header className={styles.head} data-density="dense">
          <Heading level={1} size="2" id="doc-title" className={styles.title}>
            {page.title}
          </Heading>
        </header>
        <DocBody hast={page.hast} density="dense" part="glossary" />
        <footer className={styles.foot}>
          <SourceLine page={page} />
        </footer>
      </article>
    </Frame>
  );
}

/** FAQ and the docs index; the FAQ lists its questions on the side. */
export function PlainPage({ page }: { page: DocPage }) {
  const isFaq = page.route === "/faq/";
  return (
    <Frame
      track="docs"
      layout={isFaq ? "aside-start" : "single"}
      aside={isFaq ? <DocIndex label="Questions" groups={[{ label: "Questions", items: sections(page) }]} current="" footer={<TrackLinks />} /> : undefined}
    >
      <article aria-labelledby="doc-title" className={styles.article}>
        <header className={styles.head} data-density="dense">
          <Heading level={1} size="2" id="doc-title" className={styles.title}>
            {page.title}
          </Heading>
        </header>
        <DocBody hast={page.hast} density="calm" />
        <footer className={styles.foot}>
          <SourceLine page={page} />
        </footer>
      </article>
    </Frame>
  );
}

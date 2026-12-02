import type { Element, Root } from "hast";
import type { ReactNode } from "react";
import { Container } from "@/components/layout/Container";
import { Section } from "@/components/layout/Section";
import { Heading } from "@/components/ui/Heading";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { DocBody } from "./DocBody";
import { factPairs, hasContent, type DocSection } from "./bands";
import styles from "./PageBands.module.css";

// The banded page of "Move my site" (/start/, every step, the extras, If it stops): a hero band, then
// one full-width band per H2, alternating light gray and white like the front page, then a closing
// band (the tick, the source line, the pager). The step list or "On this page" sits in the right
// margin from 960px, and is a sticky bar on phones. One template for the whole track: the index
// and the step pages differ only in what they put in the hero and the margin.

export type BandedPageProps = {
  /** The id of the page's h1 (the article is labeled by it). */
  titleId?: string;
  /** The margin: the step list or "On this page". */
  nav?: ReactNode;
  /** Phones: the nav's bar sits above the hero (the step list) or under it (a contents list, like the front page). */
  navPlacement?: "before" | "after";
  /** The hero band (PageHero). */
  hero: ReactNode;
  /** The bands (DocBands). */
  children: ReactNode;
  className?: string;
};

export function BandedPage({ titleId = "doc-title", nav, navPlacement = "before", hero, children, className }: BandedPageProps) {
  const margin = nav ? <div className={styles.nav}>{nav}</div> : null;
  return (
    <main id="main" className={className ? `${styles.page} ${className}` : styles.page} data-track="move">
      <Container width="page">
        <article aria-labelledby={titleId} className={styles.layout} data-nav={nav ? navPlacement : undefined}>
          {navPlacement === "before" && margin}
          <div className={styles.hero}>{hero}</div>
          {navPlacement === "after" && margin}
          <div className={styles.bands}>{children}</div>
        </article>
      </Container>
    </main>
  );
}

export type PageHeroProps = {
  titleId?: string;
  /** The h1's content. */
  title: ReactNode;
  /** A plain label after the title ("Optional"). */
  tag?: string;
  /** The title's level: the page's h1, or a lower level in a preview. */
  titleLevel?: 1 | 2 | 3;
  /** Under the title, in order: facts, status, the opening, pickers, "Your progress". */
  children?: ReactNode;
};

/** The first band: the title, then what the page is for, with the one thing to do first. */
export function PageHero({ titleId = "doc-title", title, tag, titleLevel = 1, children }: PageHeroProps) {
  return (
    <Section as="header" tone="plain" width="none" className={styles.heroBand}>
      <div className={styles.heroBody}>
        <div className={styles.heroHead}>
          <Heading level={titleLevel} size="1" id={titleId} className={styles.title}>
            {title}
          </Heading>
          {tag && <p className={styles.tag}>{tag}</p>}
        </div>
        {children}
      </div>
    </Section>
  );
}

/** A step's "Step N" before its title, in the h1 (never a label above it). */
export function StepNumber({ number, of }: { number: number; of: number }) {
  return (
    <span className={styles.stepNumber}>
      Step {number}
      <VisuallyHidden>{` of ${of}`}</VisuallyHidden>:{" "}
    </span>
  );
}

/**
 * A step's Time / Cost / You need as one compact strip under the title. Phones: one line per fact,
 * the label leading its value in the same line of text, so a long value wraps under the whole width.
 * From 960px: three columns, Time narrow; a long Time (the pipeline marks it) takes its own row.
 */
export function HeroFacts({ facts }: { facts: Element }) {
  const pairs = factPairs(facts);
  if (pairs.length === 0) return null;
  return (
    <dl className={styles.facts} data-long={"dataLong" in facts.properties ? "" : undefined}>
      {pairs.map((p) => (
        <div key={p.label} className={styles.fact} data-label={p.label.toLowerCase().replace(/\s+/g, "-")}>
          <dt className={styles.factLabel}>{p.label}</dt>
          <dd className={styles.factValue}>
            <DocBody hast={p.value} density="calm" />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A group of pieces in the hero that sit together (the facts strip and the step's status). */
export function HeroGroup({ children }: { children: ReactNode }) {
  return <div className={styles.group}>{children}</div>;
}

export type DocBandsProps = {
  /** Content before the first H2 that isn't in the hero: a band without a heading. */
  lead?: Root | null;
  /** One band per H2. */
  sections: DocSection[];
  /** The front page's rhythm: the first paragraph under each heading is the answer, at lede size. */
  answers?: boolean;
  /** The closing band: the tick, the source line, the pager. Always white, with a rule after a white band. */
  closing?: ReactNode;
  /** Paint the grounds to the viewport edges (pages). Off for previews inside a narrower frame. */
  bleed?: boolean;
};

/** The bands after the hero, alternating light gray and white from the first. */
export function DocBands({ lead, sections, answers = false, closing, bleed = true }: DocBandsProps) {
  const bands: { key: string; id?: string; hast: Root }[] = [];
  if (lead && hasContent(lead)) bands.push({ key: "lead", hast: lead });
  for (const s of sections) bands.push({ key: s.id, id: s.id, hast: s.hast });
  const lastTone = bands.length === 0 ? "plain" : bands.length % 2 === 1 ? "muted" : "plain";

  return (
    <>
      {bands.map((b, i) => (
        <Section
          key={b.key}
          as={b.id ? "section" : "div"}
          aria-labelledby={b.id}
          tone={i % 2 === 0 ? "muted" : "plain"}
          width="none"
          bleed={bleed}
          className={styles.band}
        >
          <div className={styles.bandBody} data-answers={answers && b.id ? "" : undefined}>
            <DocBody hast={b.hast} density="calm" />
          </div>
        </Section>
      ))}
      {closing && (
        <Section as="div" tone="plain" width="none" bleed={bleed} rule={lastTone === "plain"} className={styles.closing}>
          <div className={styles.closingBody}>{closing}</div>
        </Section>
      )}
    </>
  );
}

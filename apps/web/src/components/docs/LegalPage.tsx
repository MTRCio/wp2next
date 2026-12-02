import type { Root } from "hast";
import type { Metadata } from "next";
import { Section } from "@/components/layout/Section";
import { ScrollNav } from "@/components/ui/ScrollNav";
import { getLegal, type LegalPage as LegalDoc } from "@/lib/legal";
import { sharedOpenGraph } from "@/lib/seo";
import type { LegalRoute } from "@/lib/site";
import { DocBody } from "./DocBody";
import { BandedPage, PageHero } from "./PageBands";
import styles from "./LegalPage.module.css";

// The legal pages (/privacy/, /terms/, /accessibility/): the banded page template in Read mode.
// The hero holds the title, the effective date and the plain-language summary as the lead; the
// numbered sections follow in ONE white band at the reading measure (not a band per section: a
// legal text reads as one document, and 21 alternating grounds would chop it up), with "On this
// page" built from the H2s in the right margin (a sticky bar under the hero on phones). No orange,
// no glossary tooltips, no pager.

/** "Terms of use · wp2next": the root layout's title template adds the site name. */
export function legalMetadata(route: LegalRoute): Metadata {
  const page = getLegal(route);
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: route },
    openGraph: { ...sharedOpenGraph, title: page.title, description: page.description, url: route },
  };
}

/** "December 1, 2026" → "2026-12-01" for <time dateTime>; empty when it isn't a date. */
function isoDate(text: string) {
  const d = new Date(text);
  if (Number.isNaN(d.getTime())) return undefined;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The hero: the title, the effective date and the plain-language summary (the lead). */
export function LegalHero({ page, titleId, titleLevel }: { page: LegalDoc; titleId?: string; titleLevel?: 1 | 2 | 3 }) {
  return (
    <PageHero title={page.title} titleId={titleId} titleLevel={titleLevel}>
      {page.effective && (
        <p className={styles.effective}>
          Effective date: <time dateTime={isoDate(page.effective)}>{page.effective}</time>
        </p>
      )}
      <div className={styles.summary}>
        <DocBody hast={page.summary} density="calm" />
      </div>
    </PageHero>
  );
}

/** The numbered sections, in one white band after a rule. */
export function LegalText({ body, bleed = true }: { body: Root; bleed?: boolean }) {
  return (
    <Section as="div" tone="plain" width="none" rule bleed={bleed} className={styles.band}>
      <div className={styles.text}>
        <DocBody hast={body} density="dense" />
      </div>
    </Section>
  );
}

/** One legal page, rendered from content/legal at build time. */
export function LegalPage({ route }: { route: LegalRoute }) {
  const page = getLegal(route);
  return (
    <BandedPage nav={<ScrollNav items={page.headings.map((h) => ({ id: h.id, label: h.text }))} />} navPlacement="after" hero={<LegalHero page={page} />}>
      <LegalText body={page.body} />
    </BandedPage>
  );
}

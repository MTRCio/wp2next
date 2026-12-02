import { ScrollNav, type ScrollNavItem } from "@/components/ui/ScrollNav";
import { moveSteps, neighbors, type DocPage } from "@/lib/docs";
import { DocPager } from "./DocPager";
import { HeroPickers } from "./HeroPickers";
import { PickerSet, SourceLine } from "./DocTemplate";
import { BandedPage, DocBands, PageHero } from "./PageBands";
import { ResumeProgress, type ResumeStep } from "./ResumeProgress";
import { splitAtFirstH2, splitSections } from "./bands";
import styles from "./StartIndex.module.css";

// The Move my site index (/start/, docs/start/README.md), on the same banded template as the step
// pages: a hero with the title, one sentence and "Your progress" (the view's one orange action);
// then the README's opening paragraphs as a band of their own, and one band per H2, alternating
// light gray and white with the front page's rhythm. "On this page" lists "Your progress" first,
// then the H2s: a sticky bar under the hero on phones, a sticky rail in the right margin from 960px.

const PROGRESS = { id: "your-progress", label: "Your progress" } as const;

/** The hero's one sentence: the README's own summary of the seven steps, shortened. */
const SUMMARY = "Seven steps move your WordPress site to a setup you own: you do the first four, and from step 5 the AI tool does the rebuild.";

export function StartIndex({ page }: { page: DocPage }) {
  const steps: ResumeStep[] = moveSteps().required.map((p, i) => ({ route: p.route, number: p.stepNumber ?? i + 1, title: p.shortTitle }));
  const { intro, rest } = splitAtFirstH2(page.hast);
  const items: ScrollNavItem[] = [PROGRESS, ...page.headings.map((h) => ({ id: h.id, label: h.text }))];
  const { next } = neighbors(page);
  const nextLabel = next && (next.stepNumber !== undefined ? `Step ${next.stepNumber}: ${next.shortTitle}` : next.shortTitle);

  const hero = (
    <PageHero title={page.shortTitle}>
      <p className={styles.summary}>{SUMMARY}</p>
      <ResumeProgress steps={steps} id={PROGRESS.id} title={PROGRESS.label} />
      {(page.hasTools || page.hasOs) && (
        <HeroPickers tools={page.hasTools} os={page.hasOs}>
          <PickerSet tools={page.hasTools} os={page.hasOs} />
        </HeroPickers>
      )}
    </PageHero>
  );

  return (
    <BandedPage nav={<ScrollNav items={items} />} navPlacement="after" hero={hero}>
      <DocBands
        lead={intro}
        sections={splitSections(rest)}
        answers
        closing={
          <>
            <SourceLine page={page} />
            <DocPager next={next && nextLabel ? { href: next.route, label: nextLabel } : undefined} />
          </>
        }
      />
    </BandedPage>
  );
}

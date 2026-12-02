import type { ReactNode } from "react";
import { Section } from "@/components/layout/Section";
import { Heading } from "@/components/ui/Heading";
import styles from "./HomeSection.module.css";

export type HomeSectionProps = {
  id: string;
  /** The question the section answers, as its heading. */
  title: string;
  /** The answer in one sentence, at lede size: the most prominent thing after the question. */
  answer?: ReactNode;
  /** Supporting lines under the answer (muted), or the section's short intro when there is no answer. */
  lede?: ReactNode;
  children?: ReactNode;
  /** plain = white; muted = the light gray ground, painted edge to edge. */
  tone?: "plain" | "muted";
  /** A thin rule along the top edge, edge to edge (where two white bands meet). */
  rule?: boolean;
  /** The detail may use the band's full width (e.g. a two-column layout); the head keeps the reading measure. */
  wide?: boolean;
};

/**
 * One front-page band: a heading that asks one question, the answer in one large sentence, supporting
 * lines, then the detail. The band sets no width of its own; the page layout does, and the ground
 * reaches both edges of the viewport. The heading takes focus when the page's ScrollNav jumps to it.
 */
export function HomeSection({ id, title, answer, lede, children, tone = "plain", rule = false, wide = false }: HomeSectionProps) {
  const headingId = `${id}-title`;
  return (
    <Section id={id} aria-labelledby={headingId} tone={tone} rule={rule} space="lg" width="none" bleed>
      <div className={styles.body} data-wide={wide ? "" : undefined}>
        <header className={styles.head}>
          <Heading level={2} id={headingId} tabIndex={-1}>
            {title}
          </Heading>
          {answer && <p className={styles.answer}>{answer}</p>}
          {lede && (
            <div className={styles.lede} data-support={answer ? "" : undefined}>
              {lede}
            </div>
          )}
        </header>
        {children}
      </div>
    </Section>
  );
}

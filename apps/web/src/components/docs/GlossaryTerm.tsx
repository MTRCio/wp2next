import type { ReactNode } from "react";
import { Toggletip } from "@/components/ui/Toggletip";
import styles from "./GlossaryTerm.module.css";

/**
 * The first use of a glossary term on a page: a footnote-style toggletip linking to the entry.
 * `tail` is punctuation that followed the term in the text; it stays on the line with the term's
 * last word, and the term's other words wrap normally.
 */
export function GlossaryTerm({ slug, term, tip, tail, children }: { slug: string; term: string; tip: string; tail?: string; children: ReactNode }) {
  const tipEl = (
    <Toggletip trigger={children} moreHref={`/glossary/#${slug}`} moreLabel={`Glossary: ${term}`}>
      {tip}
    </Toggletip>
  );
  if (!tail) return tipEl;
  return (
    <span className={styles.keep}>
      {tipEl}
      {tail}
    </span>
  );
}

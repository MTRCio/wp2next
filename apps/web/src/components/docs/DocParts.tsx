import type { ReactNode } from "react";
import { Fact, Facts } from "@/components/ui/Facts";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import styles from "./DocParts.module.css";

/**
 * A step page's "**Time:** … · **Cost:** … · **You need:** …" line, as label / value pairs. `long`:
 * the Time value runs past a few words, so it takes its own row on wide screens.
 */
export function DocFacts({ long = false, children }: { long?: boolean; children: ReactNode }) {
  return <Facts className={long ? `${styles.facts} ${styles.long}` : styles.facts}>{children}</Facts>;
}

export function DocFact({ label, children }: { label: string; children: ReactNode }) {
  return <Fact label={label}>{children}</Fact>;
}

/**
 * The docs' UNVERIFIED marker as readers see it: "Not yet confirmed", a small outlined label in the
 * line of text (docs/CONVENTIONS.md → 4. Volatile facts). `paren`: the source wrote "(UNVERIFIED)";
 * the box replaces the brackets on screen, and screen readers still hear them.
 */
export function Unconfirmed({ paren = false }: { paren?: boolean }) {
  return (
    <span className={styles.unconfirmed}>
      {paren && <VisuallyHidden>(</VisuallyHidden>}
      Not yet confirmed
      {paren && <VisuallyHidden>)</VisuallyHidden>}
    </span>
  );
}

/** A glossary entry's Related: / Aliases: lines. */
export function GlossaryMeta({ children }: { children: ReactNode }) {
  return <dl className={styles.meta}>{children}</dl>;
}

export function GlossaryMetaLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.metaLine} data-label={label.toLowerCase()}>
      <dt className={styles.metaLabel}>{label === "Aliases" ? "Also called" : label}</dt>
      <dd className={styles.metaValue}>{children}</dd>
    </div>
  );
}

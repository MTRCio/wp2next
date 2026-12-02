import type { ReactNode } from "react";
import { Heading } from "@/components/ui/Heading";
import styles from "./Library.module.css";

/** One library entry: a heading, what it is for, the props that matter, then every state. */
export function Specimen({ id, title, note, api, children }: { id: string; title: string; note?: ReactNode; api?: string; children: ReactNode }) {
  return (
    <section className={styles.specimen} aria-labelledby={`lib-${id}`} id={id}>
      <header className={styles.specimenHead}>
        <Heading level={2} id={`lib-${id}`}>
          {title}
        </Heading>
        {note && <p className={styles.specimenNote}>{note}</p>}
        {api && <pre className={styles.api}>{api}</pre>}
      </header>
      {children}
    </section>
  );
}

/** A labeled cell inside a specimen. ground="muted" shows it on the light gray ground. */
export function State({ label, children, wide, ground }: { label: string; children: ReactNode; wide?: boolean; ground?: "muted" }) {
  return (
    <figure className={styles.state} data-wide={wide ? "" : undefined} data-ground={ground}>
      <figcaption className={styles.stateLabel}>{label}</figcaption>
      <div className={styles.stateBody}>{children}</div>
    </figure>
  );
}

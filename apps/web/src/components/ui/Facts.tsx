import type { ReactNode } from "react";
import styles from "./Facts.module.css";

/** Short label / value pairs: a step's time, cost and what you need; a site's details. A <dl>. */
export function Facts({ children, layout = "row", className }: { children: ReactNode; layout?: "row" | "stack"; className?: string }) {
  return (
    <dl className={className ? `${styles.facts} ${className}` : styles.facts} data-layout={layout}>
      {children}
    </dl>
  );
}

export function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  );
}

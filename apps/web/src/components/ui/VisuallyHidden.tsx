import type { ReactNode } from "react";
import styles from "./VisuallyHidden.module.css";

/** Text for assistive tech only (replaces any .sr-only helper). */
export function VisuallyHidden({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <span className={styles.hidden} id={id}>
      {children}
    </span>
  );
}

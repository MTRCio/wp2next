import type { ReactNode } from "react";
import styles from "./SkipLink.module.css";

/**
 * First focusable element on every page. Every page renders <main id="main">.
 * Pages with a side index add a second one ("Skip to the page") before it, targeting the reading column.
 */
export function SkipLink({ target = "main", children = "Skip to content" }: { target?: string; children?: ReactNode }) {
  return (
    <a className={styles.skip} href={`#${target}`}>
      {children}
    </a>
  );
}

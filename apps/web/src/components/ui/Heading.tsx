import type { ReactNode } from "react";
import styles from "./Heading.module.css";

export type HeadingSize = "display" | "1" | "2" | "3" | "4" | "5" | "6";

export type HeadingProps = {
  level: 1 | 2 | 3 | 4 | 5;
  /**
   * Visual size; defaults to the level. "display" is the front page's one sentence. "5" is a sub-head
   * at reading size (600 weight), for groups inside a band, below the band's answer. "6" is a
   * small label heading over a short list (a group of links).
   */
  size?: HeadingSize;
  id?: string;
  children: ReactNode;
  className?: string;
  /** -1 makes the heading a programmatic focus target (an in-page jump moves focus here). */
  tabIndex?: -1;
  /** The heading is a command ("wp2next migrate"): set in the mono (Mono-Means-Command). */
  code?: boolean;
};

/** Headings in Public Sans: hierarchy from size and weight only. */
export function Heading({ level, size, id, children, className, tabIndex, code }: HeadingProps) {
  const Tag = `h${level}` as "h1";
  return (
    <Tag id={id} tabIndex={tabIndex} className={className ? `${styles.heading} ${className}` : styles.heading} data-size={size ?? String(level)} data-code={code ? "" : undefined}>
      {children}
    </Tag>
  );
}

import type { ReactNode } from "react";
import { Container, type ContainerWidth } from "./Container";
import styles from "./Section.module.css";

export type SectionProps = {
  children: ReactNode;
  /** plain = white; muted = the light gray ground, for an alternate band. */
  tone?: "plain" | "muted";
  /** Vertical padding. */
  space?: "sm" | "md" | "lg";
  /** Inner width; "none" leaves the children to lay themselves out. */
  width?: ContainerWidth | "none";
  /** A thin rule along the top edge. */
  rule?: boolean;
  /**
   * Paint the ground (and the rule) out to both edges of the viewport, for a band inside a narrower
   * layout column. The box keeps its width; the page clips the overflow (overflow-x: clip).
   */
  bleed?: boolean;
  as?: "section" | "div" | "article" | "aside" | "header" | "footer";
  id?: string;
  className?: string;
  "aria-labelledby"?: string;
  "aria-label"?: string;
};

/** A full-width band of the page: ground, vertical rhythm and a centered container. */
export function Section({ children, tone = "plain", space = "md", width = "page", rule = false, bleed = false, as: Tag = "section", id, className, ...aria }: SectionProps) {
  return (
    <Tag {...aria} id={id} className={className ? `${styles.section} ${className}` : styles.section} data-tone={tone} data-space={space} data-rule={rule ? "" : undefined} data-bleed={bleed ? "" : undefined}>
      {width === "none" ? children : <Container width={width}>{children}</Container>}
    </Tag>
  );
}

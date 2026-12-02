import type { ReactNode } from "react";
import styles from "./Container.module.css";

export type ContainerWidth = "page" | "text";

/** Centers content with the side gutter. page = the full layout width; text = one reading column (68ch). */
export function Container({ width = "page", children, className }: { width?: ContainerWidth; children: ReactNode; className?: string }) {
  return (
    <div className={className ? `${styles.container} ${className}` : styles.container} data-width={width}>
      {children}
    </div>
  );
}

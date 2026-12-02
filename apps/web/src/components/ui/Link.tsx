import NextLink from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Icon } from "./Icon";
import { VisuallyHidden } from "./VisuallyHidden";
import styles from "./Link.module.css";

export type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "href" | "children"> & {
  href: string;
  children: ReactNode;
  /**
   * inline: underlined text in running copy. quiet: no underline until hover (nav, lists). chevron: bold
   * label + a right chevron (a "go there" link on a line of its own). bare: no look of its own, for a link whose component draws the whole row (a nav
   * item, an index entry, the pager, a logo); Link still decides router or plain <a>, and adds the
   * hidden "(external site)" but no external mark.
   */
  variant?: "inline" | "quiet" | "chevron" | "bare";
  /** Another site: a plain <a> with an external mark and a hidden "(external site)". */
  external?: boolean;
  /**
   * The link sits on a line of its own (a "Full answer" or "How it's checked" row), not in running
   * text. On phones its tap area grows to the 44px target without moving anything. Chevron links are
   * always standalone.
   */
  standalone?: boolean;
  className?: string;
  /** Passed to the Next router link (site paths only). */
  prefetch?: boolean;
};

/** The one link component. Site paths go through the Next router. */
export function Link({ href, children, variant = "inline", external, standalone, className, prefetch, ...rest }: LinkProps) {
  const cls = className ? `${styles.link} ${className}` : styles.link;
  const alone = standalone || variant === "chevron" ? "" : undefined;
  const body = (
    <>
      {children}
      {variant === "chevron" && <Icon name="chevron-right" className={styles.icon} />}
      {external && (
        <>
          {/* A word joiner keeps the mark on the same line as the last word. */}
          {variant !== "chevron" && variant !== "bare" && (
            <>
              {"\u2060"}
              <Icon name="external" className={styles.icon} />
            </>
          )}
          <VisuallyHidden> (external site)</VisuallyHidden>
        </>
      )}
    </>
  );
  if (external) {
    return (
      <a {...rest} href={href} className={cls} data-variant={variant} data-standalone={alone} rel={rest.rel ?? "noopener"}>
        {body}
      </a>
    );
  }
  return (
    <NextLink {...rest} href={href} prefetch={prefetch} className={cls} data-variant={variant} data-standalone={alone}>
      {body}
    </NextLink>
  );
}

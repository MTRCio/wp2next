import NextLink from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "quiet";
export type ButtonSize = "sm" | "md" | "lg";

type Shared = {
  children: ReactNode;
  /**
   * primary: the orange button, for the one main action in a view (never two per view).
   * secondary: ink outline. quiet: underlined label only.
   */
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconPosition?: "start" | "end";
  className?: string;
};

export type ButtonProps = Shared &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
    /** Shows a busy state and sets aria-busy; the button stays focusable. */
    busy?: boolean;
  };

export type ButtonLinkProps = Shared &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "children" | "href"> & {
    href: string;
    /** A plain <a> (another site) instead of the Next router link. */
    external?: boolean;
  };

const cx = (extra?: string) => (extra ? `${styles.button} ${extra}` : styles.button);

function Inner({ children, icon, iconPosition = "end" }: Pick<Shared, "children" | "icon" | "iconPosition">) {
  return (
    <>
      {icon && iconPosition === "start" && <Icon name={icon} />}
      <span className={styles.label}>{children}</span>
      {icon && iconPosition === "end" && <Icon name={icon} />}
    </>
  );
}

/** A <button>. Defaults to type="button". */
export function Button({ children, variant = "primary", size = "md", icon, iconPosition, className, busy, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={cx(className)}
      data-variant={variant}
      data-size={size}
      data-busy={busy ? "" : undefined}
      aria-busy={busy || undefined}
    >
      <Inner icon={icon} iconPosition={iconPosition}>
        {children}
      </Inner>
    </button>
  );
}

/** A link that looks like a button: Next <Link> for site paths, <a> when external. */
export function ButtonLink({ children, variant = "primary", size = "md", icon, iconPosition, className, href, external, ...rest }: ButtonLinkProps) {
  const inner = (
    <Inner icon={icon ?? (external ? "external" : undefined)} iconPosition={iconPosition}>
      {children}
    </Inner>
  );
  if (external) {
    return (
      <a {...rest} href={href} className={cx(className)} data-variant={variant} data-size={size}>
        {inner}
      </a>
    );
  }
  return (
    <NextLink {...rest} href={href} className={cx(className)} data-variant={variant} data-size={size}>
      {inner}
    </NextLink>
  );
}

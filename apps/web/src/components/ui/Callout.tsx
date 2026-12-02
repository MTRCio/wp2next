import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import styles from "./Callout.module.css";

export type CalloutKind = "note" | "tip" | "warning";

const LABEL: Record<CalloutKind, string> = { note: "Note", tip: "Tip", warning: "Warning" };
const ICON: Record<CalloutKind, IconName> = { note: "info", tip: "tip", warning: "warning" };

export type CalloutProps = {
  kind?: CalloutKind;
  /** Replaces the default label ("Note", "Tip", "Warning"). */
  title?: string;
  children: ReactNode;
  className?: string;
};

/**
 * A short aside: note, tip or warning (the docs' GitHub alerts render through it). The label is real
 * text, so a screen reader hears "Warning" before the content. Told apart by icon and label, not color.
 */
export function Callout({ kind = "note", title, children, className }: CalloutProps) {
  const label = title ?? LABEL[kind];
  return (
    <div className={className ? `${styles.callout} ${className}` : styles.callout} role="note" data-kind={kind} aria-label={label}>
      <p className={styles.label} aria-hidden="true">
        <Icon name={ICON[kind]} className={styles.icon} />
        {label}
      </p>
      <div className={styles.body}>{children}</div>
    </div>
  );
}

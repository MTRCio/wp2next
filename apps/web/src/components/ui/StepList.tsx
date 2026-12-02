import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { Link } from "./Link";
import { VisuallyHidden } from "./VisuallyHidden";
import styles from "./StepList.module.css";

export type StepStatus = "done" | "current" | "todo";

/** The words every status is announced (and, in a StepList, shown) with. */
export const STEP_STATUS_LABEL: Record<StepStatus, string> = { done: "Done", current: "You are here", todo: "Not yet" };

export type StepMarkProps = {
  status: StepStatus;
  /** Printed inside the circle for current and not-yet steps (done shows a check). */
  number?: number;
  size?: "sm" | "md";
  /** Accessible status text. Defaults to STEP_STATUS_LABEL; pass "" when the text is shown next to the mark. */
  label?: string;
  className?: string;
};

/** A step's status mark: filled with a check when done, a heavy ring when current, a thin ring when not yet. */
export function StepMark({ status, number, size = "md", label, className }: StepMarkProps) {
  const text = label ?? STEP_STATUS_LABEL[status];
  return (
    <span className={className ? `${styles.mark} ${className}` : styles.mark} data-status={status} data-size={size}>
      {status === "done" ? <Icon name="check" className={styles.markIcon} /> : number !== undefined ? <span aria-hidden="true">{number}</span> : null}
      {text && <VisuallyHidden>{text}</VisuallyHidden>}
    </span>
  );
}

export type StepItem = {
  /** Stable key (a route works). */
  id: string;
  label: ReactNode;
  status: StepStatus;
  href?: string;
  /** One quiet line under the label (e.g. "Optional", a time estimate). */
  note?: ReactNode;
};

export type StepListProps = {
  items: StepItem[];
  /** Number the marks 1, 2, 3… (Move my site). */
  numbered?: boolean;
  /** Show the status words next to each label. Off: they are still announced. */
  showStatus?: boolean;
  size?: "sm" | "md";
  /** Let Next prefetch the step links (default). Pass false in a sidebar that shows on every step page. */
  prefetch?: boolean;
  "aria-label"?: string;
  className?: string;
};

/** An ordered list of steps with done / current / not-yet marks. The current step's link carries aria-current="step". */
export function StepList({ items, numbered = false, showStatus = true, size = "md", prefetch = true, className, ...aria }: StepListProps) {
  return (
    <ol {...aria} className={className ? `${styles.list} ${className}` : styles.list} data-size={size}>
      {items.map((item, i) => {
        const statusText = STEP_STATUS_LABEL[item.status];
        const body = (
          <>
            <span className={styles.label}>{item.label}</span>
            {showStatus ? (
              <span className={styles.status}>{statusText}</span>
            ) : (
              <VisuallyHidden>{`, ${statusText.toLowerCase()}`}</VisuallyHidden>
            )}
          </>
        );
        return (
          <li key={item.id} className={styles.item} data-status={item.status}>
            <StepMark status={item.status} number={numbered ? i + 1 : undefined} size={size} label="" />
            <span className={styles.text}>
              {item.href ? (
                <Link variant="bare" href={item.href} prefetch={prefetch ? undefined : false} className={styles.link} aria-current={item.status === "current" ? "step" : undefined}>
                  {body}
                </Link>
              ) : (
                <span className={styles.link}>{body}</span>
              )}
              {item.note && <span className={styles.note}>{item.note}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

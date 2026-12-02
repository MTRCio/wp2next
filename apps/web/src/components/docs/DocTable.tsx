import type { ComponentProps, ReactNode } from "react";
import { StepTick } from "./StepProgress";
import styles from "./DocTable.module.css";

export type DocTableKind = "default" | "keyed" | "steps";

/**
 * A docs table: a header row, thin rules between rows. "keyed" = a table with no header row (the
 * command pages' synopsis table): its first column becomes row headers. "steps" = the Move my site
 * step list, with a Done mark per row. Wide tables scroll inside a focusable region. `stack` (the
 * Move my site pages): on phones each row becomes a block, its first cell as the title and every
 * other cell under its column head, so nothing scrolls sideways. `rows` (a table marked
 * <!-- table: rows -->): each row is a title with its body under it, then short values (time, cost)
 * at the end, like the home page's cost table; on phones the values follow the body as labeled lines.
 */
export function DocTable({ kind = "default", caption, stack = false, rows = false, children }: { kind?: DocTableKind; caption?: string; stack?: boolean; rows?: boolean; children: ReactNode }) {
  return (
    <div className={styles.scroll} role="region" aria-label={caption ?? "Table"} tabIndex={0}>
      <table className={styles.table} data-kind={kind} data-stack={stack ? "" : undefined} data-layout={rows ? "rows" : undefined} role={stack || rows ? "table" : undefined}>
        {children}
      </table>
    </div>
  );
}

/** A row; step rows get a leading Done cell. */
export function DocRow({ step, stepHead, children, ...rest }: ComponentProps<"tr"> & { step?: string; stepHead?: boolean }) {
  return (
    <tr {...rest}>
      {stepHead && (
        <th scope="col" role="columnheader" className={styles.doneHead}>
          Done
        </th>
      )}
      {step && (
        <td role="cell" className={styles.done}>
          <StepTick route={step} />
        </td>
      )}
      {children}
    </tr>
  );
}

/**
 * A cell; GFM column alignment arrives as data-align. In a stacking table, `label` is the column head
 * (shown above the value on phones only; the table roles name it for screen readers) and `lead`
 * moves the cell up to follow the row's first cell. In a rows table, `part` is "title" (the merged
 * title and body cell) or "value" (a short value at the row's end).
 */
export function DocCell({ as, label, lead = false, part, children, ...props }: ComponentProps<"td"> & { as: "td" | "th"; label?: string; lead?: boolean; part?: "title" | "value"; "data-align"?: string }) {
  const Tag = as as "td";
  return (
    <Tag {...props} className={styles.cell} data-lead={lead ? "" : undefined} data-part={part}>
      {label && (
        <span className={styles.cellLabel} aria-hidden="true">
          {label}
        </span>
      )}
      {children}
    </Tag>
  );
}

/** A rows table's title line: column 1's content (a step link, an item name). */
export function DocCellTitle({ children }: { children: ReactNode }) {
  return <span className={styles.cellTitle}>{children}</span>;
}

/** A rows table's body, under the title: column 2's content. */
export function DocCellBody({ children }: { children: ReactNode }) {
  return <span className={styles.cellBody}>{children}</span>;
}

/** A rows table's short value (time, cost): wraps only past about 10.5rem. */
export function DocCellValue({ children }: { children: ReactNode }) {
  return <span className={styles.cellValue}>{children}</span>;
}

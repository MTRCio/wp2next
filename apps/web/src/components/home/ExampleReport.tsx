import { Icon } from "@/components/ui/Icon";
import type { ExampleRow } from "./sample";
import styles from "./ExampleReport.module.css";

const STATUS_LABEL: Record<ExampleRow["status"], string> = { passed: "Passed", open: "Needs your answer" };

// Table roles are explicit because the rows are restyled as blocks on phones, which drops the
// implicit table semantics in some browsers.

/** One small check summary, clearly labeled "Example": made-up figures that show how the reports read. */
export function ExampleReport({ rows, caption }: { rows: ExampleRow[]; caption: string }) {
  return (
    <figure className={styles.report}>
      <figcaption className={styles.caption}>
        <span className={styles.tag}>Example</span>
        <span>{caption}</span>
      </figcaption>
      <table className={styles.table} role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Check</th>
            <th scope="col" role="columnheader">Result</th>
            <th scope="col" role="columnheader">Status</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((r) => (
            <tr key={r.check} role="row" data-status={r.status}>
              <th scope="row" role="rowheader" className={styles.check}>
                {r.check}
              </th>
              <td role="cell" className={styles.result}>{r.result}</td>
              <td role="cell" className={styles.status}>
                <span className={styles.statusLabel}>
                  <Icon name={r.status === "passed" ? "check" : "info"} className={styles.icon} />
                  {STATUS_LABEL[r.status]}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

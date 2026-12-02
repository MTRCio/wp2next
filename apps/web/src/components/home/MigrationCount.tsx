"use client";

import { Link } from "@/components/ui/Link";
import { useCount, type CountState } from "./useCount";
import { HOME_LINKS } from "./links";
import styles from "./MigrationCount.module.css";

const day = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
};

/**
 * The live count of completed migrations (GET /api/count/). Loading: a quiet placeholder line.
 * Zero: "No migrations reported yet". Unavailable with nothing known: renders nothing.
 * When the API fails but this browser saw a count before, that count is shown with its date.
 */
export function MigrationCount({ state: fixture }: { state?: CountState }) {
  const live = useCount();
  const state = fixture ?? live;

  if (state.status === "unavailable") return null;

  const total = state.status === "loading" ? null : state.total;
  const when = state.status === "stale" ? day(state.at) : null;

  return (
    <div className={styles.count} data-state={state.status} role="status" aria-live="polite" aria-busy={state.status === "loading" || undefined}>
      <p className={styles.line}>
        {total === null && "Checking the count of completed migrations…"}
        {total === 0 && "No migrations reported yet."}
        {total !== null && total > 0 && (
          <>
            <strong className={styles.number}>{total.toLocaleString("en")}</strong> completed {total === 1 ? "migration" : "migrations"} reported since launch
            {when ? ` (last count seen in this browser, ${when})` : ""}.
          </>
        )}
        {total !== null && (
          <>
            {" "}
            Owners choose whether to report a finished migration. <Link href={HOME_LINKS.counting}>How counting works</Link>
          </>
        )}
      </p>
    </div>
  );
}

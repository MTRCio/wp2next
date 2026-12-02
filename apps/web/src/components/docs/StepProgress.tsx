"use client";

import { Button } from "@/components/ui/Button";
import { Link } from "@/components/ui/Link";
import { StepMark } from "@/components/ui/StepList";
import { useProgress } from "./progress";
import styles from "./StepProgress.module.css";

/** Read-only mark for a step (the step table, the side index): done or not yet. */
export function StepTick({ route, size = "md" }: { route: string; size?: "sm" | "md" }) {
  const { done } = useProgress();
  return <StepMark status={done.has(route) ? "done" : "todo"} size={size} />;
}

/** The reader's own "done" checkbox for one step. Remembered in this browser. */
export function StepCheck({ route, label, id }: { route: string; label: string; id?: string }) {
  const { done, set } = useProgress();
  const checked = done.has(route);
  return (
    <label id={id} className={styles.check} data-state={checked ? "checked" : "unchecked"}>
      <input className={styles.input} type="checkbox" checked={checked} onChange={(e) => set(route, e.target.checked)} />
      <span className={styles.checkText}>
        <span className={styles.checkLabel}>{label}</span>
        <span className={styles.checkHint}>{checked ? "Marked as done. Saved in this browser." : "Tick it when you're done. Saved in this browser only."}</span>
      </span>
    </label>
  );
}

/**
 * A step's finished state, for the top of its page: done or not yet, in words and a mark, read from
 * the tick saved in this browser. Not yet points to the tick at the end of the page (`checkId`).
 * The server render (and a browser with nothing saved) shows not yet.
 */
export function StepStatus({ route, checkId }: { route: string; checkId: string }) {
  const { done } = useProgress();
  const isDone = done.has(route);
  return (
    <p className={styles.status} data-state={isDone ? "done" : "todo"}>
      <StepMark status={isDone ? "done" : "todo"} size="sm" label="" className={styles.statusMark} />
      <span>
        {isDone ? (
          <>
            <strong className={styles.statusWord}>Done.</strong> You ticked this step in this browser.
          </>
        ) : (
          <>
            <span className={styles.statusWord}>Not done yet.</span> <Link href={`#${checkId}`}>Tick it at the end of the page</Link>.
          </>
        )}
      </span>
    </p>
  );
}

/** How many of the given steps are done: none, some or all. */
export function ProgressSummary({ routes, noun = "steps" }: { routes: string[]; noun?: string }) {
  const { done, clear } = useProgress();
  const count = routes.filter((r) => done.has(r)).length;
  const state = count === 0 ? "none" : count === routes.length ? "complete" : "partial";
  return (
    <div className={styles.summary} data-state={state}>
      <p className={styles.count} role="status" aria-live="polite">
        {state === "none" && <>Nothing marked as done yet.</>}
        {state === "partial" && (
          <>
            <data value={count}>{count}</data> of <data value={routes.length}>{routes.length}</data> {noun} done.
          </>
        )}
        {state === "complete" && <>All {routes.length} {noun} done.</>}
      </p>
      {state !== "none" && (
        <Button variant="quiet" size="sm" onClick={() => clear(routes)}>
          Clear
        </Button>
      )}
    </div>
  );
}

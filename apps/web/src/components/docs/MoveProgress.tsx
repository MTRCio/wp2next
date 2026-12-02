"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/components/ui/Link";
import { StepList, StepMark, type StepItem } from "@/components/ui/StepList";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { useProgress } from "./progress";
import styles from "./MoveProgress.module.css";

export type MoveLink = { route: string; label: string };

export type MoveProgressProps = {
  /** The seven required steps, in order. */
  steps: MoveLink[];
  /** Optional extras (each can be ticked too). */
  extras: MoveLink[];
  /** Other pages of the track ("If it stops"). */
  help: MoveLink[];
  /** The page being read. */
  current: string;
};

/**
 * The Move my site progress list: the seven steps with done / current / not-yet marks, then the
 * optional extras, folded behind a disclosure and marked with a dash (never the step circle) so
 * they never read as more required steps. In the right margin on desktop; a bar that opens the list on phones. Ticks come
 * from this browser (progress.ts), so the server render shows every step as not yet.
 */
export function MoveProgress({ steps, extras, help, current }: MoveProgressProps) {
  const { done } = useProgress();
  const [open, setOpen] = useState(false);
  const id = useId();
  const index = steps.findIndex((s) => s.route === current);
  const doneCount = steps.filter((s) => done.has(s.route)).length;

  const items: StepItem[] = steps.map((s) => {
    const isCurrent = s.route === current;
    const isDone = done.has(s.route);
    return {
      id: s.route,
      label: s.label,
      href: s.route,
      status: isCurrent ? "current" : isDone ? "done" : "todo",
      note: isCurrent && isDone ? "Done" : undefined,
    };
  });

  const where = index >= 0 ? `Step ${index + 1} of ${steps.length}` : "The seven steps";
  const short = index >= 0 ? `${index + 1}/${steps.length}` : undefined;
  const extrasDone = extras.filter((x) => done.has(x.route)).length;
  // The extras fold away unless the reader is on one of them (or on their overview page).
  const inExtras = current === "/start/optional/" || extras.some((x) => x.route === current);
  const count = doneCount === 0 ? "none done yet" : doneCount === steps.length ? "all done" : `${doneCount} done`;

  return (
    <nav className={styles.progress} aria-label="Move my site steps" data-open={open ? "" : undefined}>
      <button type="button" className={styles.bar} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <span className={styles.barText}>
          {/* At large text sizes the bar shrinks to "6/7"; the full words stay for screen readers. */}
          {short && (
            <span className={styles.barShort} aria-hidden="true">
              {short}
            </span>
          )}
          <span className={styles.barWhere} data-compactable={short ? "" : undefined}>
            {where}
          </span>
          <span className={styles.barCount} data-compactable="">
            {count}
          </span>
        </span>
        <span className={styles.barAction}>
          {open ? "Hide steps" : "All steps"}
          <Icon name="chevron" className={styles.chevron} />
        </span>
      </button>

      <div id={id} className={styles.panel}>
        <p className={styles.heading}>
          <Link variant="bare" href="/start/" prefetch={false} className={styles.headingLink} aria-current={current === "/start/" ? "page" : undefined}>
            Move my site
          </Link>
        </p>
        <StepList items={items} numbered showStatus={false} size="sm" prefetch={false} aria-label="The seven steps" className={styles.steps} />
        <p className={styles.summary} role="status" aria-live="polite">
          {doneCount === 0 ? (
            "Tick a step at the end of its page when you've finished it. This browser remembers."
          ) : (
            <>
              <data value={doneCount}>{doneCount}</data> of <data value={steps.length}>{steps.length}</data> steps done. Saved in this browser.
            </>
          )}
        </p>

        {extras.length > 0 && (
          <details className={styles.extras} open={inExtras}>
            <summary className={styles.extrasSummary}>
              <span className={styles.extrasText}>
                <span className={styles.extrasTitle}>Optional extras</span>
                <span className={styles.extrasNote}>
                  {extrasDone > 0 ? `${extrasDone} of ${extras.length} done. ` : ""}Only if your site needs them.
                </span>
              </span>
              <Icon name="chevron" className={styles.extrasChevron} />
            </summary>
            <ul className={styles.list}>
              <li>
                <Link variant="bare" href="/start/optional/" prefetch={false} className={styles.link} aria-current={current === "/start/optional/" ? "page" : undefined}>
                  <span className={styles.optionalMark} aria-hidden="true" />
                  <span>Overview</span>
                </Link>
              </li>
              {extras.map((x) => (
                <li key={x.route}>
                  <Link variant="bare" href={x.route} prefetch={false} className={styles.link} aria-current={x.route === current ? "page" : undefined}>
                    {done.has(x.route) ? <StepMark status="done" size="sm" label="" className={styles.mark} /> : <span className={styles.optionalMark} aria-hidden="true" />}
                    <span>
                      {x.label}
                      <VisuallyHidden>{done.has(x.route) ? ", optional, done" : ", optional"}</VisuallyHidden>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}

        {help.length > 0 && (
          <ul className={`${styles.list} ${styles.help}`}>
            {help.map((x) => (
              <li key={x.route}>
                <Link variant="bare" href={x.route} prefetch={false} className={styles.link} aria-current={x.route === current ? "page" : undefined}>
                  <Icon name="info" className={styles.helpIcon} />
                  <span>{x.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </nav>
  );
}

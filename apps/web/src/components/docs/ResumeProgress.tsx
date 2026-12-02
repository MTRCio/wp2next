"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Heading";
import { Link } from "@/components/ui/Link";
import { useProgress } from "./progress";
import styles from "./ResumeProgress.module.css";

export type ResumeStep = {
  route: string;
  /** The step's number in the track (1 to 7). */
  number: number;
  /** The step's short title ("Create accounts"). */
  title: string;
};

export type ResumeProgressProps = {
  /** The required steps, in order. */
  steps: ResumeStep[];
  /** The section's id (the ScrollNav jumps here) and heading text. */
  id?: string;
  title?: string;
  className?: string;
};

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (n: number) => WORDS[n] ?? String(n);

/**
 * "Pick up where you left off" for the Move my site index: reads the ticks saved in this browser
 * (progress.ts) and offers the one next action: start with step 1, continue with the first unfinished
 * step, or, when all are done, a link back to the last step. That button is the view's only orange
 * action. "Reset progress" clears every tick after an inline confirmation and says so in a live region.
 * Before hydration (and without JavaScript) it shows the "start" state.
 */
export function ResumeProgress({ steps, id = "your-progress", title = "Your progress", className }: ResumeProgressProps) {
  const { done, clear } = useProgress();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState("");
  const questionId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const restoreFocus = useRef<"primary" | "reset" | null>(null);

  const count = steps.filter((s) => done.has(s.route)).length;
  const next = steps.find((s) => !done.has(s.route));
  const last = steps[steps.length - 1];
  const state = count === 0 ? "none" : next ? "partial" : "complete";
  const hasTicks = done.size > 0;

  // Focus follows the confirmation: into it when it opens, back out when it closes.
  useEffect(() => {
    const focus = (name: string) => rootRef.current?.querySelector<HTMLElement>(`[data-focus="${name}"]`)?.focus();
    if (confirming) {
      focus("keep");
      return;
    }
    const target = restoreFocus.current;
    restoreFocus.current = null;
    if (target) focus(target);
  }, [confirming]);

  const keep = () => {
    restoreFocus.current = "reset";
    setConfirming(false);
  };

  const confirmClear = () => {
    clear();
    restoreFocus.current = "primary";
    setConfirming(false);
    setMessage("Progress cleared. No steps are marked as done in this browser.");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      keep();
    }
  };

  const classes = className ? `${styles.resume} ${className}` : styles.resume;

  return (
    <section ref={rootRef} id={id} className={classes} aria-labelledby={`${id}-title`} data-state={state}>
      <Heading level={2} size="3" id={`${id}-title`} tabIndex={-1}>
        {title}
      </Heading>

      {state === "none" && (
        <>
          <p className={styles.status}>Nothing marked as done yet. Tick a step at the end of its page when you&apos;ve finished it, and this browser remembers.</p>
          <ButtonLink data-focus="primary" href={steps[0]?.route ?? "/start/"} variant="primary" icon="chevron-right" className={styles.action}>
            Start with step 1
          </ButtonLink>
        </>
      )}

      {state === "partial" && next && (
        <>
          <p className={styles.status}>
            <strong className={styles.count}>
              <data value={count}>{count}</data> of <data value={steps.length}>{steps.length}</data> done.
            </strong>{" "}
            Pick up where you left off.
          </p>
          <ButtonLink data-focus="primary" href={next.route} variant="primary" icon="chevron-right" className={styles.action}>
            {`Continue with step ${next.number}: ${next.title}`}
          </ButtonLink>
        </>
      )}

      {state === "complete" && last && (
        <>
          <p className={styles.status}>
            <strong className={styles.count}>All {inWords(steps.length)} steps done.</strong> If you want to look over the launch again, the checks are on the last step.
          </p>
          <p className={styles.action}>
            <Link data-focus="primary" href={last.route} variant="chevron">
              {`Step ${last.number}: ${last.title}`}
            </Link>
          </p>
        </>
      )}

      <div className={styles.reset}>
        {hasTicks && !confirming && (
          <Button data-focus="reset" variant="quiet" size="sm" onClick={() => {
              setMessage("");
              setConfirming(true);
            }}>
            Reset progress
          </Button>
        )}
        {hasTicks && confirming && (
          <div className={styles.confirm} role="group" aria-labelledby={questionId} onKeyDown={onKeyDown}>
            <p id={questionId} className={styles.question}>
              Clear all ticks? This only affects this browser.
            </p>
            <div className={styles.choices}>
              <Button variant="secondary" onClick={confirmClear}>
                Clear
              </Button>
              <Button data-focus="keep" variant="quiet" onClick={keep}>
                Keep
              </Button>
            </div>
          </div>
        )}
        <p className={styles.message} role="status" aria-live="polite">
          {/* A new tick (here or in another tab) makes the "cleared" message stale. */}
          {hasTicks ? "" : message}
        </p>
      </div>
    </section>
  );
}

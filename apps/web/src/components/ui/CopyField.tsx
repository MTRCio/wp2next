"use client";

import { useEffect, useId, useRef, useState } from "react";
import { track, type AnalyticsEvent } from "@/lib/consent";
import { Icon } from "./Icon";
import { VisuallyHidden } from "./VisuallyHidden";
import styles from "./CopyField.module.css";

export type CopyFieldProps = {
  /** The exact text that is copied (a command, a URL). */
  value: string;
  /** Visible label above the field. Also completes the copy button's name ("Copy <label>"). */
  label?: string;
  /** Show a "$" prompt before the value (decorative, never copied). */
  prompt?: boolean;
  id?: string;
  className?: string;
  onCopy?: () => void;
  /**
   * Analytics event pushed after a successful copy, with copy_location = id (sent only when the
   * visitor has analytics on; see src/lib/consent.ts). Serializable, so server components can set it.
   */
  event?: AnalyticsEvent;
};

type State = "idle" | "copied" | "blocked";

/** A command (or any exact text) in a field with a Copy button; the result is announced politely. */
export function CopyField({ value, label, prompt = false, id, className, onCopy, event }: CopyFieldProps) {
  const auto = useId();
  const codeId = `${id ?? auto}-value`;
  const codeRef = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [state, setState] = useState<State>("idle");
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  // A value wider than the field scrolls sideways; it then takes focus so keyboard users can scroll it too.
  useEffect(() => {
    const el = codeRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const check = () => setScrolls(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);

  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
      onCopy?.();
      if (event) track(event, { copy_location: id ?? "unknown" });
      timer.current = setTimeout(() => setState("idle"), 2400);
    } catch {
      // Clipboard blocked (permissions, insecure context): select the text instead.
      const el = codeRef.current;
      const sel = typeof window !== "undefined" ? window.getSelection() : null;
      if (el && sel) sel.selectAllChildren(el);
      setState("blocked");
    }
  };

  const message = state === "copied" ? "Copied to clipboard" : state === "blocked" ? "Copy is blocked here. The text is selected: press Ctrl+C (Cmd+C on a Mac)." : "";

  return (
    <div id={id} className={className ? `${styles.field} ${className}` : styles.field} data-state={state}>
      {label && <span className={styles.label}>{label}</span>}
      <div className={styles.line}>
        <code className={styles.code} id={codeId} ref={codeRef} data-prompt={prompt ? "" : undefined} tabIndex={scrolls ? 0 : undefined}>
          {value}
        </code>
        <button type="button" className={styles.button} onClick={copy} aria-describedby={codeId}>
          <Icon name={state === "copied" ? "check" : "copy"} />
          <span>{state === "copied" ? "Copied" : "Copy"}</span>
          {label && state !== "copied" && <VisuallyHidden> {label}</VisuallyHidden>}
        </button>
      </div>
      {state === "blocked" && (
        <p className={styles.blocked} aria-hidden="true">
          Copy is blocked here. The text is selected: press Ctrl+C (Cmd+C on a Mac).
        </p>
      )}
      <span className={styles.status} role="status" aria-live="polite">
        {message}
      </span>
    </div>
  );
}

"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "./Link";
import styles from "./Toggletip.module.css";

export type ToggletipProps = {
  /** What the reader taps or focuses: a glossary term, or a short note label. */
  trigger: ReactNode;
  /** Accessible name for the trigger when its visible content is not enough (e.g. "About the counter"). */
  triggerLabel?: string;
  /** The explanation shown in the bubble. Keep it to a sentence or two. */
  children: ReactNode;
  /** term: a word in running text (dotted underline). note: a small labeled control. */
  variant?: "term" | "note";
  /** Link to the full entry (e.g. the glossary). */
  moreHref?: string;
  moreLabel?: string;
  className?: string;
};

/**
 * Button-triggered tip (not hover-only): click, tap, Enter or Space toggles it; Escape, an outside
 * click or moving focus away closes it. The bubble is absolutely positioned, so opening it never
 * shifts the layout; it flips below when there is no room above and is clamped to stay 16px
 * inside the viewport. Content is announced through a
 * polite live region when it opens.
 */
export function Toggletip({ trigger, triggerLabel, children, variant = "term", moreHref, moreLabel = "Full entry", className }: ToggletipProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLSpanElement>(null);
  // The trigger: a <button>, or a role="button" span for a term (see below).
  const triggerRef = useRef<HTMLButtonElement & HTMLSpanElement>(null);

  // Place the bubble: above by default, below when there is no room above. Horizontally it centers
  // on the trigger, then is clamped so it keeps a 16px margin from both viewport edges (phones at
  // 320px included). The shift is a measured pixel value, so it goes in a custom property that the
  // stylesheet reads; it is recomputed when the viewport changes while the tip is open.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const bubble = bubbleRef.current;
    const trigger = triggerRef.current;
    if (!open || !root || !bubble || !trigger) return;
    const place = () => {
      const margin = 16;
      const vw = document.documentElement.clientWidth;
      root.dataset.side = "top";
      bubble.style.setProperty("--tip-x", "0px");
      if (bubble.getBoundingClientRect().top < margin) root.dataset.side = "bottom";
      const b = bubble.getBoundingClientRect();
      const rects = trigger.getClientRects();
      const anchor = (root.dataset.side === "top" ? rects[0] : rects[rects.length - 1]) ?? trigger.getBoundingClientRect();
      const center = anchor.left + anchor.width / 2;
      const wanted = Math.min(Math.max(center - b.width / 2, margin), Math.max(margin, vw - margin - b.width));
      bubble.style.setProperty("--tip-x", `${Math.round(wanted - b.left)}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const toggle = () => setOpen((v) => !v);
  const triggerProps = {
    "aria-expanded": open,
    "aria-controls": `${id}-tip`,
    "aria-label": triggerLabel,
    onClick: toggle,
  };

  return (
    <span
      ref={rootRef}
      className={className ? `${styles.root} ${className}` : styles.root}
      data-variant={variant}
      data-open={open ? "" : undefined}
      onBlur={(e) => {
        if (open && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      {variant === "term" ? (
        // A term in running text is an inline span with the button role, not a <button>: a native
        // button is always an atomic inline-block, so a multi-word term could never wrap and would
        // push enlarged text (200%) off a phone screen. Enter and Space work as on a button.
        <span
          ref={triggerRef}
          role="button"
          tabIndex={0}
          className={styles.trigger}
          {...triggerProps}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              toggle();
            } else if (e.key === " ") {
              e.preventDefault();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === " ") toggle();
          }}
        >
          {trigger}
        </span>
      ) : (
        <button ref={triggerRef} type="button" className={styles.trigger} {...triggerProps}>
          {trigger}
        </button>
      )}
      <span id={`${id}-tip`} className={styles.region} role="status" aria-live="polite">
        {open && (
          <span ref={bubbleRef} className={styles.bubble}>
            <span className={styles.body}>{children}</span>
            {moreHref && (
              <Link href={moreHref} variant="chevron" className={styles.more}>
                {moreLabel}
              </Link>
            )}
          </span>
        )}
      </span>
    </span>
  );
}

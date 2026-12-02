"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Icon } from "./Icon";
import { VisuallyHidden } from "./VisuallyHidden";
import styles from "./ScrollNav.module.css";

export type ScrollNavItem = {
  /** The id of the section the link jumps to. */
  id: string;
  /** The section's heading, word for word. */
  label: string;
};

export type ScrollNavProps = {
  items: ScrollNavItem[];
  /** The landmark name and the list heading. */
  label?: string;
  /**
   * adaptive (pages): a sticky bar that opens the list on phones, a sticky rail in the right margin
   * from 960px. bar / rail force one form, unstuck, for previews on /components.
   */
  layout?: "adaptive" | "bar" | "rail";
  /** Fixes the current item (null = none) and turns off scroll tracking. For previews. */
  current?: string | null;
  /** Start with the phone list open. For previews. */
  defaultOpen?: boolean;
  className?: string;
};

/** The reading line: a section is current once its top passes 30% down the viewport. */
const LINE = 0.3;
/** How long a jump may take before the scroll tracking takes over again (no `scrollend`). */
const JUMP_MS = 900;

/**
 * "On this page" for long pages: a contents list that follows the reader and marks where they are.
 * Plain #id links without JavaScript; with it, a jump scrolls (instantly under reduced motion),
 * adds one history entry and moves focus to the section heading.
 */
export function ScrollNav({ items, label = "On this page", layout = "adaptive", current, defaultOpen = false, className }: ScrollNavProps) {
  const controlled = current !== undefined;
  const [tracked, setTracked] = useState<string | null>(null);
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const navRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const lock = useRef<{ id: string; timer: number; release: () => void } | null>(null);
  const activeId = controlled ? current : tracked;
  const ids = items.map((i) => i.id).join(" ");

  // Scroll tracking: the last section whose top has passed the reading line; the last section at the very bottom.
  useEffect(() => {
    if (controlled) return;
    const list = ids.split(" ");
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (lock.current) return;
      const els = list.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
      if (els.length === 0) return;
      let next: string | null = null;
      const atBottom = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (atBottom) {
        next = els[els.length - 1].id;
      } else {
        const line = window.innerHeight * LINE;
        for (const el of els) {
          if (el.getBoundingClientRect().top > line) break;
          next = el.id;
        }
      }
      setTracked((prev) => (prev === next ? prev : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      lock.current?.release();
    };
  }, [controlled, ids]);

  // The phone list closes on a click outside it.
  useEffect(() => {
    if (!open || layout === "rail") return;
    const onPointer = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, layout]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape" && open && layout !== "rail") {
      setOpen(false);
      buttonRef.current?.focus();
    }
  };

  const jump = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    setOpen(false);

    // Hold the mark on the chosen section until the scroll ends, so it doesn't flicker through the ones in between.
    if (!controlled) {
      lock.current?.release();
      const release = () => {
        if (!lock.current) return;
        window.clearTimeout(lock.current.timer);
        window.removeEventListener("scrollend", release);
        lock.current = null;
      };
      lock.current = { id, timer: window.setTimeout(release, JUMP_MS), release };
      window.addEventListener("scrollend", release);
      setTracked(id);
    }

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    if (window.location.hash !== `#${id}`) window.history.pushState(null, "", `#${id}`);

    const heading = target.matches("h1, h2, h3, h4, h5, h6") ? target : target.querySelector<HTMLElement>("h1, h2, h3, h4, h5, h6");
    const focusTarget = heading ?? target;
    if (!focusTarget.hasAttribute("tabindex")) focusTarget.setAttribute("tabindex", "-1");
    focusTarget.focus({ preventScroll: true });
  };

  const currentItem = items.find((i) => i.id === activeId);
  const classes = className ? `${styles.nav} ${className}` : styles.nav;

  return (
    <nav
      ref={navRef}
      className={classes}
      aria-label={label}
      data-layout={layout}
      data-open={open ? "" : undefined}
      data-scroll-nav={layout === "adaptive" ? "" : undefined}
      onKeyDown={onKeyDown}
    >
      <button ref={buttonRef} type="button" className={styles.bar} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
        <span className={styles.barText}>
          {currentItem ? (
            <>
              <VisuallyHidden>{label}: </VisuallyHidden>
              {currentItem.label}
            </>
          ) : (
            label
          )}
        </span>
        <span className={styles.barAction}>
          {open ? "Close" : "Jump to"}
          <Icon name="chevron" className={styles.chevron} />
        </span>
      </button>

      <div id={panelId} className={styles.panel}>
        <p className={styles.heading}>{label}</p>
        <ol className={styles.list}>
          {items.map((item) => (
            <li key={item.id}>
              <a href={`#${item.id}`} className={styles.link} aria-current={item.id === activeId ? "location" : undefined} onClick={(e) => jump(e, item.id)}>
                {item.label}
              </a>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}

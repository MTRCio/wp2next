"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import styles from "./DocIndex.module.css";

/**
 * Phones: the index folds behind a button. Desktop: always shown (the button is hidden by CSS).
 * On desktop the index scrolls inside its own sticky box (or, when its groups fold, only the open
 * group's list scrolls, so every group heading stays in view). On load, the current page's link is
 * scrolled into view inside that box (the box only, never the window, so nothing on the page moves).
 */
export function IndexDisclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    const current = root?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!root || !current) return;
    // The nearest box that scrolls: the open group's list when the index folds (its headings stay
    // put), else the whole index box.
    let box: HTMLElement | null = current.parentElement;
    while (box && box !== root.parentElement && !(box.scrollHeight > box.clientHeight && getComputedStyle(box).overflowY !== "visible")) {
      box = box.parentElement;
    }
    if (!box || box.scrollHeight <= box.clientHeight) return;
    const boxTop = box.getBoundingClientRect().top;
    const itemTop = current.getBoundingClientRect().top - boxTop + box.scrollTop;
    // Leave the current item a third of the way down, so the pages around it stay in view too.
    box.scrollTop = Math.max(0, itemTop - box.clientHeight / 3);
  }, []);

  return (
    <div ref={ref} className={styles.disclosure} data-open={open ? "" : undefined}>
      <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <span>{label}</span>
        <Icon name="chevron" className={styles.chevron} />
      </button>
      <div id={id} className={styles.panel}>
        {children}
      </div>
    </div>
  );
}

/**
 * One foldable group of the index: a full-width heading button (name and page count) that shows or
 * hides its list. It starts open only when the server says the current page is inside, and
 * remembers nothing, so every page load starts from that rule.
 */
export function IndexGroup({ heading, defaultOpen, children }: { heading: ReactNode; defaultOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={styles.fold} data-open={open ? "" : undefined}>
      <button type="button" className={styles.foldToggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        {heading}
        <Icon name="chevron" className={styles.chevron} />
      </button>
      <div id={id} className={styles.foldPanel} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

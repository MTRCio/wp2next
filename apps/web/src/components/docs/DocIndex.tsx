import { Link } from "@/components/ui/Link";
import type { ReactNode } from "react";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { IndexDisclosure, IndexGroup } from "./IndexDisclosure";
import { StepTick } from "./StepProgress";
import styles from "./DocIndex.module.css";

export type DocIndexItem = {
  href: string;
  label: ReactNode;
  /** A step route: show its done mark. */
  tick?: string;
  /** Set in the code face (command names). */
  code?: boolean;
  /** Sections of the current page, listed under it. */
  children?: { href: string; label: string }[];
};

export type DocIndexGroup = {
  label: string;
  /** The group's own index page. */
  href?: string;
  /** Collapsible groups list their index page first under this label ("All commands"). */
  hrefLabel?: string;
  items: DocIndexItem[];
  /**
   * A heading button with the item count that folds the list. Closed by default unless the current
   * page is in the group. Nothing is remembered: every page load starts from that rule.
   */
  collapsible?: boolean;
  /** No heading: the links stand at the top level (Overview, Quick start). */
  flat?: boolean;
};

function Items({ items, current }: { items: DocIndexItem[]; current: string }) {
  return (
    <>
      {items.map((item) => {
        const isCurrent = item.href === current;
        return (
          <li key={item.href} className={styles.item}>
            <Link variant="bare" href={item.href} prefetch={false} className={styles.link} aria-current={isCurrent ? "page" : undefined} data-code={item.code ? "" : undefined}>
              {item.tick && <StepTick route={item.tick} size="sm" />}
              <span className={styles.label}>{item.label}</span>
            </Link>
            {isCurrent && item.children && item.children.length > 0 && (
              <ul className={styles.sections}>
                {item.children.map((c) => (
                  <li key={c.href}>
                    <Link variant="bare" href={c.href} className={styles.section}>
                      {c.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </>
  );
}

function Group({ group: g, current }: { group: DocIndexGroup; current: string }) {
  if (g.flat) {
    return (
      <ul className={styles.list} data-flat="">
        <Items items={g.items} current={current} />
      </ul>
    );
  }

  if (g.collapsible) {
    const items: DocIndexItem[] = g.href ? [{ href: g.href, label: g.hrefLabel ?? `All ${g.label.toLowerCase()}` }, ...g.items] : g.items;
    const open = items.some((i) => i.href === current);
    return (
      <IndexGroup
        defaultOpen={open}
        heading={
          <>
            <span className={styles.groupName}>{g.label}</span>
            <span className={styles.count}>
              <data value={g.items.length}>{g.items.length}</data>
              <VisuallyHidden> pages</VisuallyHidden>
            </span>
          </>
        }
      >
        <ul className={styles.list}>
          <Items items={items} current={current} />
        </ul>
      </IndexGroup>
    );
  }

  return (
    <div className={styles.group}>
      <p className={styles.groupLabel}>
        {g.href ? (
          <Link variant="bare" href={g.href} prefetch={false} className={styles.groupLink} aria-current={g.href === current ? "page" : undefined}>
            {g.label}
          </Link>
        ) : (
          g.label
        )}
      </p>
      <ul className={styles.list}>
        <Items items={g.items} current={current} />
      </ul>
    </div>
  );
}

/**
 * The side index of a docs track: every page, grouped, with the current page marked
 * (aria-current) and its sections listed under it. Groups can fold behind their heading (with a
 * count), so every heading fits on one screen. The whole index folds behind a button on phones.
 * Links don't prefetch: a long index would fetch dozens of pages in the background on every load.
 */
export function DocIndex({ label, groups, current, footer }: { label: string; groups: DocIndexGroup[]; current: string; footer?: ReactNode }) {
  const folding = groups.some((g) => g.collapsible);
  return (
    <nav className={styles.index} aria-label={label} data-folding={folding ? "" : undefined}>
      <IndexDisclosure label={label}>
        <div className={styles.groups} data-folding={folding ? "" : undefined}>
          {groups.map((g) => (
            <Group key={g.label} group={g} current={current} />
          ))}
        </div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </IndexDisclosure>
    </nav>
  );
}

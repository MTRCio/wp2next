import { Link } from "@/components/ui/Link";
import { Icon } from "@/components/ui/Icon";
import styles from "./DocPager.module.css";

export type PagerLink = { href: string; label: string };

/** Previous / next page in the track, as two plain links at the foot of the page. Only Next prefetches. */
export function DocPager({ prev, next }: { prev?: PagerLink; next?: PagerLink }) {
  if (!prev && !next) return null;
  return (
    <nav className={styles.pager} aria-label="Previous and next page">
      {prev ? (
        <Link variant="bare" href={prev.href} prefetch={false} className={styles.link} data-dir="prev" rel="prev">
          <span className={styles.dir}>
            <Icon name="chevron-left" className={styles.chevron} />
            Previous
          </span>
          <span className={styles.label}>{prev.label}</span>
        </Link>
      ) : (
        <span className={styles.spacer} />
      )}
      {next && (
        <Link variant="bare" href={next.href} className={styles.link} data-dir="next" rel="next">
          <span className={styles.dir}>
            Next
            <Icon name="chevron-right" className={styles.chevron} />
          </span>
          <span className={styles.label}>{next.label}</span>
        </Link>
      )}
    </nav>
  );
}

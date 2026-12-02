import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Heading";
import { Link } from "@/components/ui/Link";
import styles from "./RunOverview.module.css";

export type OverviewLink = { href: string; label: string; code?: boolean; note?: string };

export type OverviewBlock = {
  id: string;
  title: string;
  /** One plain line under the title. */
  summary: ReactNode;
  /** Where the block leads, and the words for that link ("All 22 commands"). */
  href?: string;
  more?: string;
  /** Shows `more` as the view's one primary button (the quick start). At most one block. */
  primary?: boolean;
  links?: OverviewLink[];
  /** Numbered list (an order to follow) instead of a plain one. */
  ordered?: boolean;
  /** Links grouped under small headings (the guides). */
  groups?: { label: string; links: OverviewLink[] }[];
};

function Links({ links, ordered }: { links: OverviewLink[]; ordered?: boolean }) {
  const List = ordered ? "ol" : "ul";
  return (
    <List className={styles.links} data-ordered={ordered ? "" : undefined}>
      {links.map((l) => (
        <li key={l.href} className={styles.linkRow}>
          <Link variant="bare" href={l.href} prefetch={false} className={styles.link} data-code={l.code ? "" : undefined}>
            {l.label}
          </Link>
          {l.note && <span className={styles.note}>{l.note}</span>}
        </li>
      ))}
    </List>
  );
}

/**
 * The Run migrations landing: one sentence, then a few plain entry blocks divided by rules (no
 * cards). Each block says what is there, lists the pages people reach for most, and links to the rest.
 */
export function RunOverview({
  title,
  lead,
  note,
  blocks,
  level = 1,
  titleId = "doc-title",
  children,
}: {
  title: string;
  lead: ReactNode;
  note?: ReactNode;
  blocks: OverviewBlock[];
  /** Heading level of the title (blocks and groups follow it): 1 on the page, 3 inside the library. */
  level?: 1 | 3;
  titleId?: string;
  children?: ReactNode;
}) {
  const [h1, h2, h3] = level === 1 ? ([1, 2, 3] as const) : ([3, 4, 5] as const);
  return (
    <article aria-labelledby={titleId} className={styles.overview}>
      <header className={styles.head}>
        <Heading level={h1} size="2" id={titleId} className={styles.title}>
          {title}
        </Heading>
        <p className={styles.lead}>{lead}</p>
        {note && <p className={styles.headNote}>{note}</p>}
      </header>

      {blocks.map((b) => (
        <section key={b.id} id={b.id} aria-labelledby={`${b.id}-title`} className={styles.block}>
          <div className={styles.blockHead}>
            <Heading level={h2} size="3" id={`${b.id}-title`}>
              {b.title}
            </Heading>
            <p className={styles.summary}>{b.summary}</p>
          </div>
          <div className={styles.blockBody}>
            {b.links && <Links links={b.links} ordered={b.ordered} />}
            {b.groups && (
              <div className={styles.groups}>
                {b.groups.map((g) => (
                  <div key={g.label} className={styles.group}>
                    <Heading level={h3} size="6">
                      {g.label}
                    </Heading>
                    <Links links={g.links} />
                  </div>
                ))}
              </div>
            )}
            {b.href && b.more && (
            <p className={styles.more}>
              {b.primary ? (
                <ButtonLink href={b.href} icon="chevron-right">
                  {b.more}
                </ButtonLink>
              ) : (
                <Link href={b.href} variant="chevron">
                  {b.more}
                </Link>
              )}
            </p>
            )}
          </div>
        </section>
      ))}

      {children}
    </article>
  );
}

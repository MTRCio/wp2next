import { ButtonLink } from "@/components/ui/Button";
import { CopyField } from "@/components/ui/CopyField";
import { Heading } from "@/components/ui/Heading";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { HOME_LINKS, INSTALL_COMMAND } from "./links";
import styles from "./StartingPoints.module.css";

export type StartingPointsProps = {
  /** Prefix for the row heading ids (the page shows this twice: first view and closing). */
  idPrefix: string;
  /** Heading level of the two row titles. */
  level?: 2 | 3;
  /** page = the first view's full row width; measure = held to the 68ch reading column of the bands. */
  width?: "page" | "measure";
  /** Id of a heading that names the pair (the first view's "Is this for me?"). It is read before each
   *  row title, so the two rows' landmark names differ from the closing pair's (axe landmark-unique). */
  groupLabelId?: string;
};

/**
 * The two ways in, one row each: site owners get the page's one orange button (Start, step 1);
 * freelancers and agencies get the install command and a quiet Quick start link.
 */
export function StartingPoints({ idPrefix, level = 3, width = "page", groupLabelId }: StartingPointsProps) {
  const labeledBy = (id: string) => (groupLabelId ? `${groupLabelId} ${id}` : id);
  return (
    <div className={styles.rows} data-width={width}>
      <section className={styles.row} aria-labelledby={labeledBy(`${idPrefix}-owner`)}>
        <div className={styles.text}>
          <Heading level={level} size="3" id={`${idPrefix}-owner`}>
            You own a WordPress site
          </Heading>
          <p className={styles.note}>
            Seven steps, one page each, with every command shown. You don&apos;t need to code. Step 1 helps you pick an AI tool; we recommend the Claude desktop
            app.
          </p>
        </div>
        <div className={styles.action}>
          <ButtonLink href={HOME_LINKS.ownerStart} size="lg" icon="chevron-right">
            Start<VisuallyHidden>: step 1, pick your AI tool</VisuallyHidden>
          </ButtonLink>
        </div>
      </section>

      <section className={styles.row} aria-labelledby={labeledBy(`${idPrefix}-builder`)}>
        <div className={styles.text}>
          <Heading level={level} size="3" id={`${idPrefix}-builder`}>
            You build sites for clients
          </Heading>
          <p className={styles.note}>
            For freelancers and agencies. The new site is Next.js and Sanity. Install the skill in your AI tool, then run init and migrate.
          </p>
        </div>
        <div className={styles.action}>
          <CopyField id={`${idPrefix}-install`} label="Install command" value={INSTALL_COMMAND} prompt event="copy_install_command" />
          <ButtonLink href={HOME_LINKS.quickStart} variant="quiet" className={styles.quiet}>
            Quick start
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}

import { Link } from "@/components/ui/Link";
import { REPO_URL } from "@/lib/site";
import { MigrationCount } from "./MigrationCount";
import type { CountState } from "./useCount";
import styles from "./MadeBy.module.css";

/**
 * "Who made it", the detail under the answer: the live count and the code. The license and no-client-sites note is in the support line.
 * The origin sentence itself is the section's answer, in the home page's HomeSection (src/app/page.tsx).
 */
export function MadeBy({ countState }: { countState?: CountState }) {
  return (
    <div className={styles.madeBy}>
      <MigrationCount state={countState} />
      <Link href={REPO_URL} external variant="chevron" className={styles.link}>
        The code on GitHub
      </Link>
    </div>
  );
}

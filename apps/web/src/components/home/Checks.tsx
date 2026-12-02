import { Heading } from "@/components/ui/Heading";
import { Link } from "@/components/ui/Link";
import { ExampleReport } from "./ExampleReport";
import { HOME_LINKS } from "./links";
import { EXAMPLE_SUMMARY } from "./sample";
import styles from "./Checks.module.css";

const CHECKS = [
  {
    title: "Every page is compared with the original",
    text: "Each page is captured on the old site and the new one, at phone and desktop widths, and the two are compared.",
    href: HOME_LINKS.parity,
    link: "How pages are compared",
  },
  {
    title: "Every old link still works",
    text: "Every URL of the old site is visited on the new one. A page that changed URL gets one permanent redirect to its new page.",
    href: HOME_LINKS.seoParity,
    link: "How links are checked",
  },
  {
    title: "Search details match before launch",
    text: "Titles, descriptions, structured data and the sitemap are compared page by page. Launch waits until each problem is fixed or you approve it.",
    href: HOME_LINKS.seoParity,
    link: "What the search check compares",
  },
  {
    title: "Forms are tested",
    text: "A test message is sent through every form, and its arrival is checked.",
    href: HOME_LINKS.formsTest,
    link: "How forms are tested",
  },
  {
    title: "Speed and accessibility are measured before and after",
    text: "Lighthouse runs on both sites. The new site's accessibility and search scores must not be lower, unless you accept the difference in writing.",
    href: HOME_LINKS.lighthouse,
    link: "Where the measurements happen",
  },
] as const;

/**
 * "How you know nothing was lost": the checks in plain words, each linked to its doc, and one
 * example summary. Wide screens: the claims on the left, the example pinned beside them as you read.
 */
export function Checks() {
  return (
    <div className={styles.checks}>
      <ul className={styles.list}>
        {CHECKS.map((c) => (
          <li key={c.title} className={styles.item}>
            <Heading level={3} size="5">
              {c.title}
            </Heading>
            <p className={styles.text}>{c.text}</p>
            <Link href={c.href} standalone className={styles.link}>
              {c.link}
            </Link>
          </li>
        ))}
      </ul>
      <div className={styles.example}>
        <ExampleReport rows={EXAMPLE_SUMMARY} caption="A made-up site with made-up figures, to show how a summary reads." />
      </div>
    </div>
  );
}

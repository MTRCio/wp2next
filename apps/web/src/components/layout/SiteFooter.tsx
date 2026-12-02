import { CookieSettingsButton } from "@/components/analytics/CookieSettingsButton";
import { GpcStatus } from "@/components/analytics/GpcStatus";
import { Heading } from "@/components/ui/Heading";
import { Link } from "@/components/ui/Link";
import { MtrcLogo } from "@/components/ui/MtrcLogo";
import { LEGAL, LICENSE_URL, MTRC_URL, NAV, REPO_URL } from "@/lib/site";
import styles from "./SiteFooter.module.css";

type FooterLink = { href: string; label: string; external?: boolean };

/** The site's pages (the header's links, from NAV), the project on GitHub, and the legal pages. */
const COLUMNS: { id: string; label: string; links: readonly FooterLink[] }[] = [
  { id: "footer-site", label: "Site", links: NAV },
  {
    id: "footer-project",
    label: "Project",
    links: [
      { href: REPO_URL, label: "Source on GitHub", external: true },
      { href: `${REPO_URL}/issues`, label: "Report a problem", external: true },
      { href: `${REPO_URL}/blob/main/CONTRIBUTING.md`, label: "Contribute", external: true },
    ],
  },
  { id: "footer-legal", label: "Legal", links: LEGAL },
];

/**
 * Footer: the MTRC credit (the only place its logo appears), three labeled link columns (Site,
 * Project, Legal; Legal ends with the Cookie settings button), then the license and trademark
 * lines. Quiet: mid-gray text on light gray, ink links, no orange. Columns sit side by side from 960px and stack on phones (44px link rows).
 */
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.top}>
          {/* Text and logo share one baseline: the logo's bottom edge is its wordmark's baseline. */}
          <p className={styles.credit}>
            <span>An open-source project by</span>{" "}
            <Link variant="bare" external href={MTRC_URL} className={styles.mtrc}>
              <MtrcLogo variant="io-lockup" loading="lazy" className={styles.logo} />
            </Link>
          </p>
          <div className={styles.columns}>
            {COLUMNS.map((col) => (
              <nav key={col.id} aria-labelledby={col.id} className={styles.column}>
                <Heading level={2} size="6" id={col.id} className={styles.heading}>
                  {col.label}
                </Heading>
                <ul className={styles.links}>
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} external={l.external} variant="quiet" className={styles.link}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                  {/* Reopens the analytics choice for every visitor (the opt-out outside the consent regions). */}
                  {col.id === "footer-legal" && (
                    <li>
                      <CookieSettingsButton className={`${styles.link} ${styles.settings}`} />
                    </li>
                  )}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className={styles.fine}>
          {/* Only when the browser sends Global Privacy Control: says whether it was honored. */}
          <GpcStatus className={styles.gpc} />
          <p>
            wp2next is free and open source under the{" "}
            <Link href={LICENSE_URL} external>
              MIT License
            </Link>
            . The services your site runs on may cost money.
          </p>
          <p>
            WordPress is a trademark of the WordPress Foundation. wp2next is an independent open-source project and isn&rsquo;t affiliated with or endorsed by the WordPress Foundation, Automattic or Vercel.
          </p>
        </div>
      </div>
    </footer>
  );
}

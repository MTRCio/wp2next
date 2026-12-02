"use client";

import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Img } from "@/components/ui/Img";
import { Link } from "@/components/ui/Link";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { WORDMARK } from "@/lib/marks";
import { NAV, REPO_URL } from "@/lib/site";
import styles from "./SiteHeader.module.css";

/** Wordmark on the left; Move my site, Run migrations, FAQ and GitHub on the right. A Menu button on phones. */
export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const current = NAV.find((n) => n.match.some((m) => pathname.startsWith(m)))?.href;

  return (
    <header
      className={styles.header}
      data-open={open ? "" : undefined}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          setOpen(false);
          menuRef.current?.focus();
        }
      }}
    >
      <div className={styles.bar}>
        <Link variant="bare" href="/" className={styles.home} onClick={() => setOpen(false)}>
          <Img className={styles.wordmark} src={WORDMARK.src} width={WORDMARK.width} height={WORDMARK.height} alt="wp2next" loading="eager" />
          <VisuallyHidden>, home</VisuallyHidden>
        </Link>
        <button ref={menuRef} type="button" className={styles.menu} aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? "close" : "menu"} />
          <span>Menu</span>
        </button>
        <nav id="site-nav" className={styles.nav} aria-label="Main">
          <ul className={styles.list}>
            {NAV.map((item) => (
              <li key={item.href}>
                <Link variant="bare" href={item.href} className={styles.link} aria-current={item.href === current ? "page" : undefined} onClick={() => setOpen(false)}>
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link variant="bare" external href={REPO_URL} className={styles.link} data-kind="github">
                <Icon name="github" />
                <span>GitHub</span>
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

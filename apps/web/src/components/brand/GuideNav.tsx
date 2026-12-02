"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GUIDE_PAGES } from "@/lib/brand";
import styles from "./Guide.module.css";

/** Page index plus a brand switcher that keeps the current sub-page. */
export function GuideNav({ current, brands }: { current: string; brands: { slug: string; label: string }[] }) {
  const pathname = usePathname() ?? "";
  const sub = pathname.split("/").filter(Boolean).slice(2).join("/");
  const href = (slug: string, path: string) => `/brand/${slug}/${path ? `${path}/` : ""}`;
  return (
    <>
      {brands.length > 1 && (
        <nav aria-label="Brands">
          <ul className={styles.switcher}>
            {brands.map((b) => (
              <li key={b.slug}>
                <Link href={href(b.slug, sub)} aria-current={b.slug === current ? "true" : undefined}>
                  {b.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <nav aria-label="Guide">
        <ul className={styles.pages}>
          {GUIDE_PAGES.map((p) => (
            <li key={p.path}>
              <Link href={href(current, p.path)} aria-current={p.path === sub ? "page" : undefined}>
                {p.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

import type { ReactNode } from "react";
import { brands, type Brand } from "@/lib/brand";
import { GuideNav } from "./GuideNav";
import styles from "./Guide.module.css";

/** The guide is drawn in the brand's own identity: data-brand selects its --guide-* variables. */
export function GuideShell({ brand, children }: { brand: Brand; children: ReactNode }) {
  return (
    <div className={styles.shell} data-brand={brand.slug}>
      <div className={styles.rail}>
        <p className={styles.railTitle}>Brand guide</p>
        <GuideNav current={brand.slug} brands={brands.map((b) => ({ slug: b.slug, label: b.short ?? b.name }))} />
      </div>
      <main id="main" className={styles.main}>
        {children}
      </main>
    </div>
  );
}

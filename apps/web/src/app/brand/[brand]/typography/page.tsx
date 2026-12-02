import type { Metadata } from "next";
import { notFound } from "next/navigation";
import styles from "@/components/brand/Guide.module.css";
import { getBrand } from "@/lib/brand";

export const metadata: Metadata = { title: "Typography" };

const LICENSE = { unconfirmed: "License unconfirmed", confirmed: "Licensed (confirmed in writing)", "open-source": "Open source", system: "System font" } as const;

// Live specimens: the site already loads each face through next/font, so no font file is offered.
const SPECIMEN: Record<string, string> = { "Public Sans": "sans", "Source Code Pro": "mono" };
const SAMPLE: Record<string, string> = { "Public Sans": "Every page, checked on the new site.", "Source Code Pro": "npx skills add MTRCio/wp2next -g" };

export default async function Typography({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  return (
    <>
      <h1 className={styles.title}>Typography</h1>
      <ul className={styles.faces}>
        {b.type.map((t) => (
          <li key={t.name} className={styles.face}>
            <p className={styles.specimen} data-face={SPECIMEN[t.name]}>
              {SAMPLE[t.name] ?? t.name}
            </p>
            {SPECIMEN[t.name] === "sans" && (
              <p className={styles.weights}>
                <span data-weight="400">Regular 400</span>
                <span data-weight="600">Semibold 600</span>
                <span data-weight="700">Bold 700</span>
              </p>
            )}
            <h2>{t.name}</h2>
            <p>
              {t.role}. {LICENSE[t.license]}.{t.fallback ? ` Fallback: ${t.fallback}.` : ""}
            </p>
            {t.notes?.map((n) => (
              <p key={n} className={styles.note}>
                {n}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}

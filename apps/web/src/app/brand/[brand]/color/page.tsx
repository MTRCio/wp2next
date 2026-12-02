import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyValue } from "@/components/brand/CopyValue";
import styles from "@/components/brand/Guide.module.css";
import { getBrand } from "@/lib/brand";

export const metadata: Metadata = { title: "Color" };

export default async function Color({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  return (
    <>
      <h1 className={styles.title}>Color</h1>
      <ul className={styles.swatches}>
        {b.colors.map((c) => (
          <li key={c.key} className={styles.swatch}>
            {/* An SVG fill attribute, not a style: the value comes straight from the JSON. */}
            <svg className={styles.chip} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <rect width="1" height="1" fill={c.hex} />
            </svg>
            <h2 className={styles.swatchName}>{c.name}</h2>
            <p>{c.role}</p>
            <dl className={styles.values}>
              <dt>Token</dt>
              <dd>
                <CopyValue value={`--color-${b.tokenPrefix}-${c.key}`} />
              </dd>
              <dt>HEX</dt>
              <dd>
                <CopyValue value={c.hex.toUpperCase()} />
              </dd>
              <dt>RGB</dt>
              <dd>
                <CopyValue value={c.rgb.join(" ")} />
              </dd>
              <dt>CMYK</dt>
              <dd>{c.cmyk ? <CopyValue value={c.cmyk.join(" ")} /> : "not supplied"}</dd>
            </dl>
            {c.notes?.map((n) => (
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

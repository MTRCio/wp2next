import type { Metadata } from "next";
import { notFound } from "next/navigation";
import styles from "@/components/brand/Guide.module.css";
import { getBrand, markUrl } from "@/lib/brand";

export const metadata: Metadata = { title: "Logos" };

export default async function Logos({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  return (
    <>
      <h1 className={styles.title}>Logos</h1>
      {b.marks.map((m) => (
        <section key={m.key} aria-labelledby={`mark-${m.key}`} className={styles.section}>
          <h2 id={`mark-${m.key}`}>
            {m.name}
            {m.status === "proposed" ? " (Proposed)" : ""}
          </h2>
          <p>{m.use}</p>
          <ul className={styles.marks}>
            {m.inks.map((ink) => (
              <li key={ink} className={styles.mark} data-ink={ink}>
                <img className={styles.markImage} src={markUrl(b, m, ink)} alt={`${b.name} ${m.name.toLowerCase()}, ${ink}`} width={240} height={80} />
                <p>
                  {ink} · <a href={markUrl(b, m, ink)} download>SVG</a>
                </p>
              </li>
            ))}
          </ul>
          {m.minSize?.px && <p>Minimum size: {m.minSize.px}px wide.</p>}
          {m.clearSpace && <p>Clear space: {m.clearSpace}.</p>}
        </section>
      ))}
    </>
  );
}

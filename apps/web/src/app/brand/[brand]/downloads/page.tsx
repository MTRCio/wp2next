import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import styles from "@/components/brand/Guide.module.css";
import { getBrand } from "@/lib/brand";

export const metadata: Metadata = { title: "Downloads" };

const FILES = join(process.cwd(), "public", "brand", "files");
const ALLOWED = /\.(svg|png|jpe?g|webp|pdf)$/i; // exports only: never fonts or layered sources

function listExports(dir: string, base = ""): string[] {
  let names: string[] = [];
  try {
    names = readdirSync(dir).sort();
  } catch {
    return [];
  }
  return names.flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return listExports(p, `${base}${n}/`);
    return ALLOWED.test(n) ? [`${base}${n}`] : [];
  });
}

export default async function Downloads({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  // Read at build time (the page is static). Only this brand's files and shared folders.
  const files = listExports(FILES).filter((f) => !f.startsWith("logo/") || f.startsWith(`logo/${b.slug}-`));
  return (
    <>
      <h1 className={styles.title}>Downloads</h1>
      <p>Exported files only. Original artwork and font files are not offered here.</p>
      <ul className={styles.files}>
        {files.map((f) => (
          <li key={f}>
            <a href={`/brand/files/${f}`} download>
              {f}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

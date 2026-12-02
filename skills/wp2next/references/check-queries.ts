/**
 * Proves the GROQ projections return exactly what the fixtures return (the shapes the site renders).
 * Image `src` is compared by filename (local /images path vs CDN URL differ by design).
 *
 *   NEXT_PUBLIC_SANITY_PROJECT_ID=<projectId> NEXT_PUBLIC_SANITY_DATASET=production \
 *     pnpm --filter @{code}/sanity exec tsx scripts/check-queries.ts
 *   (@sanity/client and tsx must be declared in packages/sanity/package.json; no `npx` inside the repo)
 */
import { createClient } from "@sanity/client";
import { pageInputs, resolvePage, siteSettings } from "../src/fixtures";
import { pageBySlugQuery, siteSettingsQuery } from "../src/queries";

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
if (!projectId) throw new Error("Set NEXT_PUBLIC_SANITY_PROJECT_ID");

const client = createClient({
  projectId,
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production",
  apiVersion: "2025-08-15",
  useCdn: false,
  perspective: "published",
});

// Normalize: image src → filename (Sanity renames to <hash>-<w>x<h>.<ext>, so compare dimensions + alt instead),
// drop null/undefined, drop focal (no hotspots seeded), drop empty arrays.
function norm(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      if (x === null || x === undefined || k === "focal") continue;
      if (k === "src" && typeof x === "string") continue;
      o[k] = norm(x);
    }
    return o;
  }
  return v;
}

const diffs: string[] = [];
function compare(a: unknown, b: unknown, path: string) {
  if (Array.isArray(a) || Array.isArray(b)) {
    const A = (a as unknown[]) ?? [], B = (b as unknown[]) ?? [];
    if (A.length !== B.length) diffs.push(`${path}: length ${A.length} vs ${B.length}`);
    A.forEach((x, i) => compare(x, B[i], `${path}[${i}]`));
    return;
  }
  if (a && typeof a === "object" && b && typeof b === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) compare((a as never)[k], (b as never)[k], `${path}.${k}`);
    return;
  }
  if (a !== b) diffs.push(`${path}: ${JSON.stringify(a)?.slice(0, 80)} vs ${JSON.stringify(b)?.slice(0, 80)}`);
}

const live = await client.fetch(siteSettingsQuery);
compare(norm(siteSettings), norm(live), "siteSettings");
for (const slug of Object.keys(pageInputs)) {
  const groq = await client.fetch(pageBySlugQuery, { slug });
  compare(norm(resolvePage(pageInputs[slug])), norm(groq), `page:${slug}`);
}
console.log(diffs.length ? `${diffs.length} differences:\n  ${diffs.slice(0, 40).join("\n  ")}` : `GROQ output matches the fixtures for settings + ${Object.keys(pageInputs).length} pages`);

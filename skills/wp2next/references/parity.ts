/**
 * Pixel diff: parity/wp/<width>/<page>.png vs parity/next/<width>/<page>.png.
 * Copy to apps/web/scripts/parity.ts (devDeps: pixelmatch, pngjs, @types/pngjs).
 * Run `pnpm parity` (captures localhost first; see capture.ts). Writes diff PNGs,
 * parity/report.html, parity/report.json (one row per width × page) and parity/report-meta.json.
 *
 * The Next side must be a PRODUCTION build (`pnpm parity:serve` = next build && next start).
 * capture.ts records which kind of server it measured in parity/next/meta.json; this report
 * marks a dev-server capture as not valid for sign-off. Probes are matched on the Next side by
 * [data-parity=…] attributes only, never by CSS Module class (Turbopack's prod class names
 * differ from dev). Probes that resolve on WP but not on Next are listed so you can add the
 * missing data-parity attribute.
 *
 * report-meta.json `autoChecksPass` = production capture, equal heights, no probe gaps. It is
 * not the sign-off: probe boxes within 0.5px (compare.py) and a human look still decide.
 *
 * Compared region = the overlapping height; a height delta is reported separately because a
 * few px of drift high on a page shifts everything below.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { PAGES as PATHS, slugOf } from "./pages";

const ROOT = join(import.meta.dirname, "..", "parity");
const PAGES = PATHS.map(slugOf);
const WIDTHS = (process.argv.find((a) => a.startsWith("--widths="))?.split("=")[1] ?? "1440,1920,2560").split(",");

type Meta = { base?: string; side?: string; server?: string; date?: string; missing?: Record<string, string[]> };
const readMeta = (side: string): Meta => {
  const p = join(ROOT, side, "meta.json");
  try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {}; } catch { return {}; }
};
const wpMeta = readMeta("wp");
const nextMeta = readMeta("next");

type Row = { width: string; page: string; wpH: number; nextH: number; diffPct: number };
const rows: Row[] = [];

for (const width of WIDTHS) {
  mkdirSync(join(ROOT, "diff", width), { recursive: true });
  for (const page of PAGES) {
    const a = join(ROOT, "wp", width, `${page}.png`);
    const b = join(ROOT, "next", width, `${page}.png`);
    if (!existsSync(a) || !existsSync(b)) continue;
    const wp = PNG.sync.read(readFileSync(a));
    const nx = PNG.sync.read(readFileSync(b));
    const w = Math.min(wp.width, nx.width);
    const h = Math.min(wp.height, nx.height);
    const crop = (img: PNG) => {
      const out = new PNG({ width: w, height: h });
      PNG.bitblt(img, out, 0, 0, w, h, 0, 0);
      return out;
    };
    const diff = new PNG({ width: w, height: h });
    const n = pixelmatch(crop(wp).data, crop(nx).data, diff.data, w, h, { threshold: 0.1, alpha: 0.35 });
    writeFileSync(join(ROOT, "diff", width, `${page}.png`), PNG.sync.write(diff));
    rows.push({ width, page, wpH: wp.height, nextH: nx.height, diffPct: +((n / (w * h)) * 100).toFixed(2) });
  }
}

// Probes found on WP but not on Next = a missing data-parity attribute (or a missing element).
const wpMissing = wpMeta.missing ?? {};
const probeGaps: Record<string, string[]> = {};
for (const [key, miss] of Object.entries(nextMeta.missing ?? {})) {
  const gap = miss.filter((p) => !(wpMissing[key] ?? []).includes(p));
  if (gap.length) probeGaps[key] = gap;
}

const devCapture = nextMeta.server === "dev";
const noMeta = !nextMeta.server;
const warning = devCapture
  ? "The Next side was captured from `next dev`. Not valid for parity sign-off: run `pnpm parity:serve` (production build) and capture again."
  : noMeta
    ? "parity/next/meta.json is missing (old capture.ts?). Make sure the Next side was a production build."
    : "";
const autoChecksPass = !devCapture && !noMeta && rows.length > 0 && rows.every((r) => r.nextH === r.wpH) && !Object.keys(probeGaps).length;

writeFileSync(join(ROOT, "report.json"), JSON.stringify(rows, null, 2));
writeFileSync(
  join(ROOT, "report-meta.json"),
  JSON.stringify({ date: new Date().toISOString(), wp: { base: wpMeta.base, date: wpMeta.date }, next: { base: nextMeta.base, server: nextMeta.server ?? "unknown", date: nextMeta.date }, probeGaps, heightsMatch: rows.every((r) => r.nextH === r.wpH), autoChecksPass }, null, 2),
);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const html = `<!doctype html><meta charset=utf-8><title>Parity report</title>
<style>body{font:14px system-ui;margin:2rem}table{border-collapse:collapse}td,th{padding:.4rem .8rem;border-bottom:1px solid #ddd;text-align:left}
td.bad{color:#c00;font-weight:600}img{width:32%;vertical-align:top;border:1px solid #ccc}details{margin:1rem 0}.warn{background:#fff3cd;border:1px solid #e0c060;padding:.6rem 1rem}</style>
<h1>WP ↔ Next parity</h1>
<p>WP: ${esc(wpMeta.base ?? "?")} · Next: ${esc(nextMeta.base ?? "?")} (${esc(nextMeta.server ?? "unknown")} server)</p>
${warning ? `<p class=warn>${esc(warning)}</p>` : ""}
${Object.keys(probeGaps).length ? `<h2>Probes found on WP but not on Next</h2><p>Add the missing <code>data-parity</code> attribute (or element).</p><ul>${Object.entries(probeGaps).map(([k, v]) => `<li>${esc(k)}: ${esc(v.join(", "))}</li>`).join("")}</ul>` : ""}
<table><tr><th>Width</th><th>Page</th><th>WP height</th><th>Next height</th><th>Δh</th><th>Diff %</th></tr>
${rows.map((r) => `<tr><td>${r.width}</td><td>${r.page}</td><td>${r.wpH}</td><td>${r.nextH}</td><td class="${r.nextH !== r.wpH ? "bad" : ""}">${r.nextH - r.wpH}</td><td class="${r.diffPct > 1 ? "bad" : ""}">${r.diffPct}</td></tr>`).join("")}
</table>${rows.map((r) => `<details><summary>${r.width} / ${r.page}: ${r.diffPct}%</summary><img src="wp/${r.width}/${r.page}.png"><img src="next/${r.width}/${r.page}.png"><img src="diff/${r.width}/${r.page}.png"></details>`).join("")}`;
writeFileSync(join(ROOT, "report.html"), html);
console.table(rows);
if (warning) console.warn(`\nWARNING: ${warning}`);
if (Object.keys(probeGaps).length) console.warn(`\nProbes on WP but not on Next (add data-parity):`, probeGaps);

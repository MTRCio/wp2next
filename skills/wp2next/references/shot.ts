/** Quick full-page screenshots for review: pnpm --filter @{code}/web exec tsx scripts/shot.ts <width> <outdir> <url>... (runs in apps/web) */
import { chromium } from "playwright";

async function main() {
  const [w, out, ...urls] = process.argv.slice(2);
  const b = await chromium.launch();
  const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: +w, height: Math.round(+w * 0.5625) }, reducedMotion: "reduce" });
  const p = await c.newPage();
  for (const u of urls) {
    await p.goto(u, { waitUntil: "load" });
    await p.waitForTimeout(1500);
    const name = new URL(u).pathname.replace(/^\/|\/$/g, "").replaceAll("/", "__") || "home";
    await p.screenshot({ path: `${out}/${name}-${w}.png`, fullPage: true });
    console.log("shot", name);
  }
  await b.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

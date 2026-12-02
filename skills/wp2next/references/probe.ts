/**
 * Read specific computed properties: pnpm --filter @{code}/web exec tsx scripts/probe.ts <url> <width> '<selector>' prop1,prop2 ... (runs in apps/web)
 * Pairs of (selector, props) may repeat. Used alongside inspect.ts when a value is filtered out there.
 */
import { chromium } from "playwright";

async function main() {
  const [url, width, ...pairs] = process.argv.slice(2);
  const browser = await chromium.launch();
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: +width, height: Math.round(+width * 0.5625) } });
  const page = await context.newPage();
  await page.addInitScript("window.__name = (f) => f");
  await page.goto(url, { waitUntil: "load" });
  for (let i = 0; i < pairs.length; i += 2) {
    const [sel, props] = [pairs[i], pairs[i + 1].split(",")];
    const out = await page.evaluate(
      ({ sel, props }) => {
        const el = document.querySelector(sel);
        if (!el) return "not found";
        const cs = getComputedStyle(el);
        return props.map((p) => `${p}: ${cs.getPropertyValue(p)}`).join("; ");
      },
      { sel, props },
    );
    console.log(`${sel} → ${out}`);
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

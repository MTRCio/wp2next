/**
 * Parity capture: screenshots every page in pages.ts and dumps computed geometry/typography for
 * the elements we rebuild. Copy to apps/web/scripts/capture.ts. apps/web package.json scripts:
 *   "capture":      "tsx scripts/capture.ts",
 *   "parity:serve": "next build && next start",
 *   "parity":       "tsx scripts/capture.ts --base=http://localhost:3000 --out=next --widths=1440,1920,2560 && tsx scripts/parity.ts",
 *   "parity:diff":  "tsx scripts/parity.ts"
 *
 *   pnpm capture                      # WP (https://{LOCAL_SLUG}.local) → parity/wp
 *   pnpm parity:serve                 # terminal 1: production build on :3000 (stop `next dev` first)
 *   pnpm parity                       # terminal 2: capture it → parity/next, then diff
 *
 * Always compare a PRODUCTION build (`next build && next start`), never `next dev`. Under
 * Turbopack (Next 16) dev and prod can order CSS Modules differently, prod class names are
 * shorter, and dev adds its own markup. `next dev` writes to `.next/dev` and `next build` to
 * `.next`, so both can exist, but only one server can hold port 3000. This script detects a dev
 * server on the Next side and stops unless you pass --allow-dev (quick look only, never sign-off).
 *
 * Flags: --base=<origin> --out=<wp|next|…> --widths=390,1440 --side=wp|next (default: wp when
 *        --out=wp, else next) --allow-dev --no-vercel-bypass --bypass-env=VAR
 * Protected Vercel deployment: run under `secrets.py run --`. When VERCEL_AUTOMATION_BYPASS_SECRET
 * (or the variable named by --bypass-env) is set, its value goes out as x-vercel-protection-bypass,
 * ONLY to --base's origin (same behavior as compliance-scan.mjs). Never pass the value itself.
 *
 * Local's self-signed cert is why this runs in Playwright with ignoreHTTPSErrors.
 * Writes <out>/<width>/<slug>.png, <out>/measurements.json and <out>/meta.json.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PAGES, slugOf } from "./pages";

const arg = (name: string, fallback: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const has = (name: string) => process.argv.includes(`--${name}`);

const BASE = arg("base", "https://{LOCAL_SLUG}.local").replace(/\/$/, ""); // ← set per client
const OUT_NAME = arg("out", "wp");
const OUT = join(import.meta.dirname, "..", "parity", OUT_NAME);
const WIDTHS = arg("widths", "390,1440,1920,2560").split(",").map(Number);
const SIDE = arg("side", OUT_NAME === "wp" ? "wp" : "next") as "wp" | "next";
const ALLOW_DEV = has("allow-dev");
const BYPASS_ENV = arg("bypass-env", "");
const AUTO_BYPASS = !has("no-vercel-bypass");

/**
 * One entry per rebuilt element: "<WP selector>, [data-parity=<role>] …".
 * - WP side: the theme's own selectors (read them from content/rendered/*.html). Data-parity
 *   alternatives are tried first, then the WP ones.
 * - Next side: ONLY the [data-parity=…] alternatives are used. Never point a probe at a CSS
 *   Module class: Turbopack hashes them differently in dev and prod (prod is shorter), so a
 *   class selector that works in dev silently misses in prod. Put data-parity="<role>" on the
 *   matching root in the component (process-rules.md → Components).
 * Every probe needs a [data-parity=…] alternative. REPLACE the WP selectors with the theme's own.
 */
const PROBES: Record<string, string> = {
  header: "header#masthead, body > header, [data-parity=header]",
  topbar: ".header-top-bar, [data-parity=topbar]",
  logo: ".site-branding a, .logo a, [data-parity=logo]",
  nav: "#primary-menu, .main-menu > ul, [data-parity=nav]",
  navLink: "#primary-menu > li:nth-child(2) > a, [data-parity=nav] li:nth-child(2) > a",
  phone: "header a[href^='tel:'], [data-parity=header] a[href^='tel:']",
  hero: ".hero, .wp-block-cover, [data-parity=hero]",
  heroH1: ".hero h1, .wp-block-cover h1, [data-parity=hero] h1",
  heroBtn: ".hero .wp-block-button__link, [data-parity=hero] [data-button]",
  main: "main, #content, [data-parity=main]",
  mainH1: "main h1, [data-parity=main] h1",
  mainH2: "main h2, [data-parity=main] h2",
  mainP: "main p, [data-parity=main] p",
  mainBtn: "main .wp-block-button__link, [data-parity=main] [data-button]",
  postCard: "article.post, [data-parity=post-card]",
  formInput: "main form input[type=email], [data-parity=contact-form] input[type=email]",
  footer: "footer#colophon, body > footer, [data-parity=footer]",
  footerNav: "footer nav, [data-parity=footer-nav]",
  copyright: ".site-info, .copyright, [data-parity=copyright]",
};

const PROPS = [
  "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textTransform",
  "color", "backgroundColor", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "marginTop", "marginRight", "marginBottom", "marginLeft", "borderTopWidth", "borderRadius",
  "display", "position",
];

/** Selector alternatives for one probe, in the order they are tried on this side. */
function alternatives(sel: string): string[] {
  const alts = sel.split(/,\s*(?![^()]*\))/).map((s) => s.trim()).filter(Boolean);
  const dp = alts.filter((a) => a.includes("[data-parity"));
  return SIDE === "next" ? dp : [...dp, ...alts.filter((a) => !a.includes("[data-parity"))];
}

function checkProbes() {
  const bad: string[] = [];
  for (const [key, sel] of Object.entries(PROBES)) {
    const dp = sel.split(/,\s*(?![^()]*\))/).filter((a) => a.includes("[data-parity"));
    if (!dp.length) bad.push(`${key}: no [data-parity=…] alternative`);
    // A class inside the data-parity half would be a hashed CSS Module class on the Next side.
    for (const a of dp) if (/(^|[\s>+~])\.[A-Za-z_-]/.test(a)) bad.push(`${key}: "${a}" selects a class; use data-* attributes`);
  }
  if (bad.length) {
    console.error(`capture: fix PROBES first:\n  ${bad.join("\n  ")}`);
    process.exit(1);
  }
}

/** Heuristic: `next dev` answers pages with `Cache-Control: no-store` and ships its dev tools. */
function looksLikeDev(headers: Record<string, string>, html: string) {
  return /next-devtools|webpack-hmr|turbopack-hmr|__nextjs_original-stack-frame/.test(html) ||
    (headers["cache-control"] ?? "").trim() === "no-store";
}

async function main() {
  checkProbes();
  const origin = new URL(BASE).origin;
  const bypass = BYPASS_ENV
    ? process.env[BYPASS_ENV]
    : AUTO_BYPASS && SIDE === "next" ? process.env.VERCEL_AUTOMATION_BYPASS_SECRET : undefined;
  if (BYPASS_ENV && !bypass) {
    console.error(`capture: --bypass-env=${BYPASS_ENV} but that variable is empty (run under secrets.py run --)`);
    process.exit(1);
  }

  const browser = await chromium.launch();
  const report: Record<string, unknown> = {};
  const missing: Record<string, string[]> = {};
  let server: "production" | "dev" | "n/a" = SIDE === "wp" ? "n/a" : "production";

  for (const width of WIDTHS) {
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width, height: Math.round(width * 0.5625) },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    if (bypass) {
      // Only the site's own origin gets the secret; fonts, CDNs and trackers never see it.
      await context.route("**/*", (route) => {
        const req = route.request();
        if (new URL(req.url()).origin !== origin) return route.continue();
        return route.continue({ headers: { ...req.headers(), "x-vercel-protection-bypass": bypass } });
      });
    }
    const page = await context.newPage();
    // tsx (esbuild keepNames) wraps named functions in __name(); define it in the page too.
    await page.addInitScript("window.__name = (f) => f");

    for (const path of PAGES) {
      const slug = slugOf(path);
      const res = await page.goto(BASE + path, { waitUntil: "load" });
      if (SIDE === "next" && server !== "dev" && res && looksLikeDev(res.headers(), await page.content())) {
        server = "dev";
        if (!ALLOW_DEV) {
          console.error(
            `capture: ${BASE} looks like \`next dev\`. Parity is measured on a production build:\n` +
              "  stop next dev, run `pnpm parity:serve` (next build && next start), then rerun.\n" +
              "  --allow-dev skips this check for a quick look (never for sign-off).",
          );
          await browser.close();
          process.exit(1);
        }
      }
      await page.evaluate(() => document.fonts.ready);
      // Freeze motion: autoplaying sliders and transitions make diffs noisy.
      // Add the theme's slider preloaders/overlays here.
      await page.addStyleTag({
        content: `*,*::before,*::after{transition:none!important;animation:none!important}
                  iframe{visibility:hidden!important}`,
      });
      await page.evaluate(() => {
        // Swiper: stop autoplay and snap to the first slide.
        document.querySelectorAll<HTMLElement & { swiper?: { autoplay?: { stop(): void }; slideToLoop?(i: number, speed: number): void } }>(".swiper").forEach((el) => {
          el.swiper?.autoplay?.stop();
          el.swiper?.slideToLoop?.(0, 0);
        });
        // Smart Slider 3 / Slick / others: pause here if the theme uses them.
        // Next side: carousels honor [data-paused] and stay on slide 1.
        document.querySelectorAll("[data-autoplay]").forEach((el) => el.setAttribute("data-paused", ""));
      });
      // Walk the page so loading="lazy" images decode before the full-page shot.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 60));
        }
        scrollTo(0, 0);
        const settle = Promise.all([...document.images].map((img) => (img.complete ? null : img.decode().catch(() => null))));
        await Promise.race([settle, new Promise((r) => setTimeout(r, 4000))]);
      });
      await page.waitForTimeout(1200);

      const dir = join(OUT, String(width));
      mkdirSync(dir, { recursive: true });
      await page.screenshot({ path: join(dir, `${slug}.png`), fullPage: true });

      const probes = Object.fromEntries(Object.entries(PROBES).map(([k, s]) => [k, alternatives(s)]));
      const result = await page.evaluate(
        ({ probes, props }) => {
          const out: Record<string, unknown> = { docHeight: document.documentElement.scrollHeight };
          const miss: string[] = [];
          for (const [key, alts] of Object.entries(probes)) {
            const el = alts.map((a) => document.querySelector(a)).find(Boolean);
            if (!el) { miss.push(key); continue; }
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            out[key] = {
              box: [r.x, r.y + scrollY, r.width, r.height].map((n) => Math.round(n * 10) / 10),
              ...Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()))])),
            };
          }
          return { out, miss };
        },
        { probes, props: PROPS },
      );
      report[`${width}${path}`] = result.out;
      if (result.miss.length) missing[`${width}${path}`] = result.miss;
      console.log(`captured ${width} ${path}${result.miss.length ? `  (no match: ${result.miss.join(", ")})` : ""}`);
    }
    await context.close();
  }

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "measurements.json"), JSON.stringify(report, null, 2));
  writeFileSync(
    join(OUT, "meta.json"),
    JSON.stringify({ base: origin, side: SIDE, server, widths: WIDTHS, date: new Date().toISOString(), missing }, null, 2),
  );
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

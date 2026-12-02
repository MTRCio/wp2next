/**
 * Computed-style tree for transcribing WP components into CSS Modules.
 *
 *   pnpm --filter @{code}/web exec tsx scripts/inspect.ts <url> <selector> [depth=4] [width=1440]
 *
 * Prints one line per element: tag.classes [x y w h] then only the style values that
 * differ from the element's parent (inherited noise stripped), so the output reads like
 * the CSS that produced it.
 */
import { chromium } from "playwright";

const PROPS = [
  "display", "position", "top", "left", "zIndex", "boxSizing", "width", "maxWidth", "height", "minHeight",
  "marginTop", "marginRight", "marginBottom", "marginLeft",
  "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "borderTopWidth", "borderTopColor", "borderTopStyle", "borderBottomWidth", "borderLeftWidth", "borderRadius", "boxShadow",
  "backgroundColor", "backgroundImage", "backgroundSize", "backgroundPosition", "opacity",
  "fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "textTransform", "textAlign", "textDecorationLine",
  "color", "listStyleType", "flexDirection", "flexBasis", "flexGrow", "justifyContent", "alignItems", "gap", "columnGap",
  "gridTemplateColumns", "objectFit", "objectPosition", "overflow", "whiteSpace", "verticalAlign",
];

async function main() {
  const [url, selector, depthArg = "4", widthArg = "1440"] = process.argv.slice(2);
  const width = Number(widthArg);
  const browser = await chromium.launch();
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width, height: Math.round(width * 0.5625) },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  // tsx (esbuild keepNames) wraps named functions in __name(); define it in the page too.
  await page.addInitScript("window.__name = (f) => f");
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const lines = await page.evaluate(
    ({ selector, depth, props }) => {
      const kebab = (p: string) => p.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
      const out: string[] = [];
      const walk = (el: Element, d: number, parentStyle: Record<string, string> | null) => {
        const cs = getComputedStyle(el);
        const own: Record<string, string> = {};
        for (const p of props) own[p] = cs.getPropertyValue(kebab(p));
        const r = el.getBoundingClientRect();
        const diff = Object.entries(own)
          .filter(([k, v]) => {
            if (!parentStyle) return !["", "none", "normal", "auto", "0px", "static", "visible", "rgba(0, 0, 0, 0)"].includes(v);
            const inherited = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "textTransform", "textAlign", "color", "listStyleType", "whiteSpace"];
            if (inherited.includes(k)) return parentStyle[k] !== v;
            return !["", "none", "normal", "auto", "0px", "static", "visible", "rgba(0, 0, 0, 0)", "0", "1", "start", "stretch", "row", "0% 0%", "fill", "50% 50%", "content-box", "border-box", "baseline", "solid", "rgb(0, 0, 0)"].includes(v) &&
              !(k === "width" || k === "height" || k === "borderTopColor");
          })
          .map(([k, v]) => `${kebab(k)}:${v}`)
          .join("; ");
        const cls = el.getAttribute("class")?.trim().split(/\s+/).filter((c) => !/^wp-container-|is-layout|wp-block-.*-is-layout/.test(c)).slice(0, 5).join(".") ?? "";
        const text = el.children.length === 0 ? (el.textContent ?? "").trim().slice(0, 50) : "";
        out.push(
          `${"  ".repeat(d)}${el.tagName.toLowerCase()}${cls ? "." + cls : ""} [${[r.x, r.y + scrollY, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(" ")}]` +
            (text ? ` "${text}"` : "") +
            (diff ? `\n${"  ".repeat(d)}  { ${diff} }` : ""),
        );
        if (d < depth) for (const c of el.children) if (!["SCRIPT", "STYLE", "svg", "BR"].includes(c.tagName)) walk(c, d + 1, own);
      };
      const els = document.querySelectorAll(selector);
      // Diff each root against its real parent so the output shows only what the element sets.
      const styleOf = (el: Element) => {
        const cs = getComputedStyle(el);
        return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(kebab(p))]));
      };
      els.forEach((el) => walk(el, 0, el.parentElement ? styleOf(el.parentElement) : null));
      return out;
    },
    { selector, depth: Number(depthArg), props: PROPS },
  );
  console.log(lines.join("\n"));
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/* Generic worked example — every selector in walk() is a placeholder; rewrite each TODO(theme) block for the source theme.
   Recipe, traps and when to use it (template-hardcoded themes, and builder sites whose playbook is a stub):
   references/playbooks/php-template-themes.md */
/* eslint-disable @typescript-eslint/no-explicit-any -- one-off extractor over untyped DOM output */
/**
 * One-off WP → fixtures extractor (phase 6). Loads every WP page from Local in Playwright,
 * walks the theme's section markup and writes typed fixtures:
 *
 *   pnpm --filter @{code}/sanity exec tsx scripts/extract-fixtures.ts     # → packages/sanity/src/fixtures/pages.generated.ts
 *   (declare playwright and tsx as devDependencies of @{code}/sanity: a package only sees what its own package.json declares)
 *
 * Copy comes from the rendered DOM (byte-exact, curly quotes included). Background images,
 * alignment and positions are read from computed styles at 1440px, and mobile art direction
 * from a second pass at 390px. The output is reviewed and committed; it is also the seed source.
 */
import { chromium, type Page as PwPage } from "playwright";
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = "https://{LOCAL_SLUG}.local";
const PUBLIC = join(import.meta.dirname, "..", "public");
const OUT = join(import.meta.dirname, "..", "..", "..", "packages", "sanity", "src", "fixtures", "pages.generated.ts");

/** TODO(theme): every page the walker should extract (from the WP sitemap). */
const PAGES: { path: string; slug: string; title: string }[] = [
  { path: "/", slug: "home", title: "Home" },
  { path: "/about-us/", slug: "about-us", title: "About Us" },
  { path: "/services/", slug: "services", title: "Services" },
  { path: "/contact-us/", slug: "contact-us", title: "Contact Us" },
  { path: "/landing-page/", slug: "landing-page", title: "Landing Page" },
];

/** TODO(theme): pages that use a non-default layout, and pages hidden from the sitemap (e.g. ad landing pages). */
const LAYOUTS: Record<string, "landing" | "campaign"> = { "landing-page": "landing" };
const HIDDEN_FROM_SITEMAP = new Set<string>(["landing-page"]);

/** WP Gravity Forms config, from the phase 1 findings (Forms). TODO(theme): one entry per form id on the source site. */
const FORMS: Record<string, { formType: string; formSubject: string; confirmation: string }> = {
  "1": {
    formType: "contact",
    formSubject: "Contact form",
    confirmation: "Thanks, {DISPLAY_NAME} will be in touch soon.",
  },
  "2": {
    formType: "landing",
    formSubject: "Landing page form",
    confirmation: "Thanks, {DISPLAY_NAME} will be in touch soon.",
  },
};

/* ---------------------------------------------------------------- in-page walker */

// Runs inside the WP page. Returns a raw section list; image URLs are WP URLs.
// Every selector below is a PLACEHOLDER for a generic theme. Each block marked TODO(theme) must be
// rewritten against the source theme's real markup (inspect content/rendered/*.html first).
function walk() {
  const pos = (v: string) => {
    const [x, y] = v.split(" ");
    if (x === "100%") return "right";
    if (x === "0%") return "left";
    if (y === "0%") return "top";
    if (y === "100%") return "bottom";
    return "bottom";
  };
  // Background images come from computed style (the theme may set them in CSS, inline, or via a media query).
  const bg = (el: Element | null) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    const m = [...cs.backgroundImage.matchAll(/url\("([^"]+)"\)/g)].map((x) => x[1]);
    return m.length ? { url: m[m.length - 1], position: pos(cs.backgroundPosition), size: cs.backgroundSize } : null;
  };
  const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  // Relative luminance of a computed rgb() color; > 0.5 means light text (so the section is dark-backed).
  const isLight = (rgb: string) => {
    const [r, g, b] = (rgb.match(/[\d.]+/g) ?? ["0", "0", "0"]).map(Number);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
  };

  let k = 0;
  const key = () => `k${(k++).toString(36)}`;

  // Inline → Portable Text spans.
  const spans = (el: Element, markDefs: { _type: string; _key: string; href: string }[]) => {
    const out: { _type: "span"; _key: string; text: string; marks: string[] }[] = [];
    const walkNode = (n: Node, marks: string[]) => {
      if (n.nodeType === 3) {
        const t = (n.textContent ?? "").replace(/\s+/g, " ");
        if (t) out.push({ _type: "span", _key: key(), text: t, marks });
        return;
      }
      if (n.nodeType !== 1) return;
      const e = n as Element;
      const tag = e.tagName.toLowerCase();
      if (tag === "br") return out.push({ _type: "span", _key: key(), text: "\n", marks });
      if (tag === "p" || tag === "div" || tag === "ul") return; // block children handled by caller
      let next = marks;
      if (tag === "strong" || tag === "b") next = [...marks, "strong"];
      if (tag === "em" || tag === "i") next = [...marks, "em"];
      if (tag === "a") {
        const mk = key();
        markDefs.push({ _type: "link", _key: mk, href: (e as HTMLAnchorElement).getAttribute("href") ?? "" });
        next = [...marks, mk];
      }
      e.childNodes.forEach((c) => walkNode(c, next));
    };
    el.childNodes.forEach((c) => walkNode(c, []));
    // trim + merge newline spans into neighbors
    const merged: typeof out = [];
    for (const s of out) {
      const last = merged[merged.length - 1];
      if (last && last.marks.join() === s.marks.join()) last.text += s.text;
      else merged.push({ ...s });
    }
    if (merged.length) {
      merged[0].text = merged[0].text.replace(/^\s+/, "");
      merged[merged.length - 1].text = merged[merged.length - 1].text.replace(/\s+$/, "");
      merged.forEach((s) => (s.text = s.text.replace(/ *\n */g, "\n")));
    }
    return merged.filter((s) => s.text.length);
  };

  const block = (el: Element, style: string, extra: Record<string, unknown> = {}) => {
    const markDefs: { _type: string; _key: string; href: string }[] = [];
    const children = spans(el, markDefs);
    return children.length ? { _type: "block", _key: key(), style, children, markDefs, ...extra } : null;
  };

  const pt = (root: Element) => {
    const out: unknown[] = [];
    for (const c of root.children) {
      const tag = c.tagName.toLowerCase();
      if (/^h[1-4]$/.test(tag)) {
        out.push(block(c, tag));
        // WP content bug: an unclosed <h2> swallows the following paragraphs (and sometimes another h2).
        for (const inner of c.querySelectorAll(":scope > p")) out.push(block(inner, "normal"));
        for (const inner of c.querySelectorAll(":scope > h2")) {
          if (text(inner)) out.push(block(inner, "h2"));
          for (const p of inner.querySelectorAll(":scope > p")) out.push(block(p, "normal"));
        }
      } else if (tag === "p") out.push(block(c, "normal"));
      else if (tag === "ul") for (const li of c.querySelectorAll(":scope > li")) out.push(block(li, "normal", { listItem: "bullet", level: 1 }));
      // TODO(theme): a styled aside/callout paragraph inside body copy.
      else if (c.classList.contains("note")) out.push(block(c, "note"));
      else if (tag === "div" && !c.classList.length) out.push(...(pt(c) as unknown[]));
    }
    return out.filter(Boolean);
  };

  // Detect a heading variant from computed line-height/padding rather than from class names.
  const headingStyle = (root: Element) => {
    const h2 = root.querySelector("h2");
    if (!h2) return "default";
    const cs = getComputedStyle(h2);
    if (cs.lineHeight === `${parseFloat(cs.fontSize) * 1.2}px` || Math.abs(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) - 1.2) < 0.01)
      return cs.paddingBottom === "0px" ? "tightFlush" : "tight";
    return "default";
  };

  const form = (root: Element) => {
    const id = root.querySelector("[id^=gform_wrapper_]")?.id.replace("gform_wrapper_", "") ?? "";
    // Generic checkbox options (if the form has a checkbox field); the labels become the CMS option list.
    const options = [...root.querySelectorAll(".gfield_checkbox label")].map((l) => text(l));
    return { id, options };
  };

  const sections: Record<string, unknown>[] = [];
  // TODO(theme): the element whose direct children are the page's sections.
  const container = document.querySelector("main") ?? document.body;
  let badge: { text: string; small?: string } | undefined;

  for (const el of container.children) {
    const cls = el.classList;
    if (el.tagName === "HEADER" || el.tagName === "FOOTER" || el.tagName === "SCRIPT") continue;

    // TODO(theme): a small ribbon/badge rendered before the hero; it is attached to the next hero.
    if (cls.contains("badge")) {
      const small = el.querySelector(".badge-small");
      badge = { text: text(el).replace(text(small), "").trim(), small: text(small) || undefined };
      continue;
    }
    // TODO(theme): chrome-only bars the Next layout renders itself.
    if (el.matches(".topbar, .bottombar")) continue;

    // TODO(theme): full-bleed hero with a background image and an h1/h2.
    if (cls.contains("hero")) {
      const h = el.querySelector(":scope h1, :scope h2");
      const hs = h ? getComputedStyle(h) : null;
      sections.push({
        kind: "hero",
        bg: bg(el),
        heading: text(h) || undefined,
        level: h?.tagName === "H2" ? 2 : 1,
        layout: cls.contains("hero--home") ? "home" : "default",
        align: hs?.textAlign === "center" ? "center" : "left",
        tone: hs && isLight(hs.color) ? "white" : "dark",
        badge,
      });
      badge = undefined;
      continue;
    }

    // TODO(theme): image band with a short h2/h3; a ".cta" band is followed by the CTA form.
    if (cls.contains("band")) {
      sections.push({
        kind: cls.contains("cta") ? "ctaBand" : "band",
        bg: bg(el),
        heading: text(el.querySelector("h2")) || undefined,
        subheading: text(el.querySelector("h3")) || undefined,
        compact: cls.contains("band--compact"),
      });
      continue;
    }

    // TODO(theme): background section holding a content column — either prose or a plain "list band"
    // (one entry per line, e.g. a short list of facts over an image).
    if (cls.contains("split") && el.querySelector(".content")) {
      const col = el.querySelector(".content")!;
      if (cls.contains("split--list")) {
        sections.push({ kind: "listBand", bg: bg(el), entries: [...col.querySelectorAll("p, li")].map((p) => text(p)) });
      } else {
        sections.push({ kind: "prose", body: pt(col), headingStyle: headingStyle(col), bg: bg(el) });
      }
      continue;
    }

    // TODO(theme): contact page — one wrapper holding intro, form and a list of locations.
    if (cls.contains("contact") && el.querySelector(".form")) {
      const formCol = el.querySelector(".form");
      if (formCol) {
        const intro = el.querySelector(".contact-intro p");
        sections.push({ kind: "form", ...form(formCol), intro: intro ? text(intro) : undefined });
      }
      const loc = el.querySelector(".locations");
      if (loc) {
        // Each location: <h4>label</h4> <p>address lines</p> <p><a href="tel:…">phone</a></p>
        const locations: { name: string; lines: string[]; phone: string }[] = [];
        let cur: { name: string; lines: string[]; phone: string } | null = null;
        for (const c of loc.children) {
          if (c.tagName === "H4") locations.push((cur = { name: text(c), lines: [], phone: "" }));
          else if (c.tagName === "P" && cur) {
            const a = c.querySelector("a[href^=tel]");
            if (a) cur.phone = text(a);
            else cur.lines = (c as HTMLElement).innerText.split("\n").map((s) => s.trim()).filter(Boolean);
          }
        }
        sections.push({ kind: "locations", heading: text(loc.querySelector("h3")), locations });
      }
      continue;
    }

    // TODO(theme): repeated-item grids. Rewrite each selector set for the source theme.
    if (cls.contains("section")) {
      if (el.querySelector(".cards > .card")) {
        const cards = [...el.querySelectorAll(".cards > .card")].map((c) => ({
          icon: bg(c.querySelector(".card-image"))?.url,
          name: text(c.querySelector(".card-title")),
          meta: text(c.querySelector(".card-meta")).replace(text(c.querySelector(".card-meta i")), "").trim(),
          note: text(c.querySelector(".card-meta i")),
          href: c.querySelector("a")?.getAttribute("href"),
        }));
        sections.push({ kind: "cards", cards });
      } else if (el.querySelector(".features > .feature")) {
        const features = [...el.querySelectorAll(".features > .feature")].map((c) => ({
          icon: bg(c.querySelector(".feature-image"))?.url,
          name: text(c.querySelector(".feature-title")),
          body: text(c.querySelector("p")),
        }));
        sections.push({ kind: "features", features });
      } else if (el.querySelector(".team > .member")) {
        const members = [...el.querySelectorAll(".team > .member")].map((c) => ({
          photo: bg(c.querySelector(".member-photo"))?.url,
          name: text(c.querySelector(".member-name")),
          role: text(c.querySelector(".member-role")),
          bio: text(c.querySelector("p")),
        }));
        sections.push({ kind: "team", members });
      } else if (el.querySelector(".gallery img")) {
        // Live DOM order may be rewritten by a JS gallery; the node side re-reads order from saved HTML.
        const images = [...el.querySelectorAll(".gallery img[data-image]")].map((i) => ({
          url: i.getAttribute("data-image"),
          alt: i.getAttribute("alt"),
        }));
        sections.push({ kind: "gallery", images });
      } else if (el.querySelector(".content")) {
        const col = el.querySelector(".content")!;
        sections.push({ kind: "prose", body: pt(col), headingStyle: headingStyle(col) });
      }
      continue;
    }

    // TODO(theme): landing-page template — logo, an announcement or copy block, an address, then a form.
    if (cls.contains("landing")) {
      const intro = el.querySelector(".landing-intro")!;
      const announce = intro.querySelector(".announce");
      const address = el.querySelector(".address");
      const btn = (a: Element | null | undefined) => (a ? { label: text(a), href: a.getAttribute("href") } : undefined);
      sections.push({
        kind: "landingIntro",
        logo: el.querySelector(".landing-logo img")?.getAttribute("src"),
        variant: announce ? "announce" : "copy",
        announce: announce
          ? {
              top: text(announce.querySelector(".announce-kicker")),
              bold: text(announce.querySelector(".announce-headline")),
              bottom: text(announce.querySelector(".announce-footer")),
              cta: btn(announce.querySelector("a.button")),
            }
          : undefined,
        copy: intro.querySelector("p") ? pt(intro) : undefined,
        address: address
          ? {
              lines: [...address.childNodes].filter((n) => n.nodeType === 3).map((n) => (n.textContent ?? "").trim()).filter(Boolean),
              cta: btn(address.querySelector("a.button")),
            }
          : undefined,
      });
      sections.push({ kind: "form", ...form(el) });
      continue;
    }

    // TODO(theme): campaign page with one long content column — h1 + p, tiles, more p, form.
    // Split it into prose / tiles / prose / form so each part becomes its own block.
    if (cls.contains("campaign")) {
      const col = el.querySelector(".content")!;
      let buf: Element[] = [];
      const flush = () => {
        if (!buf.length) return;
        const tmp = document.createElement("div");
        buf.forEach((b) => tmp.appendChild(b.cloneNode(true)));
        sections.push({ kind: "prose", body: pt(tmp), headingStyle: "default" });
        buf = [];
      };
      for (const c of col.children) {
        if (c.classList.contains("tiles")) {
          flush();
          sections.push({
            kind: "tiles",
            tiles: [...c.querySelectorAll(".tile")].map((t) => ({
              url: t.querySelector("img")?.getAttribute("src"),
              alt: t.querySelector("img")?.getAttribute("alt"),
              caption: text(t.querySelector("span")),
            })),
          });
        } else if (c.classList.contains("form")) {
          flush();
          sections.push({ kind: "form", ...form(c) });
        } else buf.push(c);
      }
      flush();
      continue;
    }
  }
  return sections;
}

/* ---------------------------------------------------------------- node side */

// TODO(theme): map the source theme's asset folders (here /assets/images and /assets/pdfs) and WP uploads to public/ paths.
const local = (url: string) => {
  const u = new URL(url, BASE);
  const m = u.pathname.match(/\/assets\/images\/(.+)$/) ?? u.pathname.match(/\/assets\/pdfs\/(.+)$/);
  if (u.pathname.endsWith(".pdf")) return `/pdfs/${u.pathname.split("/").pop()}`;
  if (u.pathname.includes("/assets/images/")) return `/images/${m![1]}`;
  if (u.pathname.includes("/uploads/")) return `/media/${u.pathname.split("/").pop()}`;
  return u.pathname;
};

// Image dimensions from the file header: same rules as scripts/fsutil.py image-size, no shell tools
// (works on macOS, Linux and Windows). PNG, GIF, JPEG, WebP, BMP, AVIF/HEIC and SVG.
const readHead = (file: string, max: number) => {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(Math.min(max, statSync(file).size));
    readSync(fd, buf, 0, buf.length, 0);
    return buf;
  } finally {
    closeSync(fd);
  }
};
const svgSize = (text: string): [number, number] => {
  const tag = text.match(/<svg\b[^>]*>/is)?.[0] ?? "";
  const attr = (n: string) => tag.match(new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1].trim();
  const px = (v?: string) => (v && /^[\d.]+\s*(px)?$/.test(v) ? parseFloat(v) : undefined);
  let w = px(attr("width"));
  let h = px(attr("height"));
  const vb = attr("viewBox")?.split(/[\s,]+/).filter(Boolean).map(Number);
  if (vb?.length === 4 && vb[2] > 0 && vb[3] > 0) {
    if (w && !h) h = (w * vb[3]) / vb[2];
    else if (h && !w) w = (h * vb[2]) / vb[3];
    else if (!w && !h) [w, h] = [vb[2], vb[3]];
  }
  return w && h ? [Math.round(w), Math.round(h)] : [300, 150];
};
const heifSize = (b: Buffer): [number, number] | undefined => {
  let best: [number, number] | undefined;
  const walk = (start: number, end: number) => {
    for (let i = start; i + 8 <= end; ) {
      let size = b.readUInt32BE(i);
      const type = b.toString("latin1", i + 4, i + 8);
      let hdr = 8;
      if (size === 1) { size = Number(b.readBigUInt64BE(i + 8)); hdr = 16; }
      else if (size === 0) size = end - i;
      if (size < hdr) return;
      const s = i + hdr, e = Math.min(i + size, end);
      if (type === "meta") walk(s + 4, e);
      else if (type === "iprp" || type === "ipco") walk(s, e);
      else if (type === "ispe" && e - s >= 12) {
        const w = b.readUInt32BE(s + 4), h = b.readUInt32BE(s + 8);
        if (!best || w * h > best[0] * best[1]) best = [w, h];
      }
      i += size;
    }
  };
  walk(0, b.length);
  return best;
};
const imageSize = (file: string): [number, number] => {
  const b = readHead(file, 4 * 1024 * 1024);
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length >= 10 && b.toString("latin1", 0, 3) === "GIF") return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0x01 || (m >= 0xd0 && m <= 0xd9)) { i += 2; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  if (b.length >= 16 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const chunk = b.toString("latin1", 12, 16);
    if (b.length < (chunk === "VP8L" ? 25 : 30)) throw new Error(`truncated WebP header: ${file}`);
    if (chunk === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (chunk === "VP8L") { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
    if (chunk === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  }
  if (b.length >= 12 && b.toString("latin1", 4, 8) === "ftyp") {
    const s = heifSize(b);
    if (s) return s;
  }
  if (b.length >= 26 && b.toString("latin1", 0, 2) === "BM") return [b.readInt32LE(18), Math.abs(b.readInt32LE(22))];
  const text = b.subarray(0, 65536).toString("utf8");
  if (/<svg\b/i.test(text)) return svgSize(text);
  throw new Error(`unknown image format: ${file}`);
};

const dims = new Map<string, [number, number]>();
const size = (src: string) => {
  if (!dims.has(src)) {
    // Content images live in the gitignored media copy (assets/site-media, phase 2); chrome assets in public/.
    const file = [join(PUBLIC, "..", "..", "..", "assets", "site-media", src), join(PUBLIC, src)].find((f) => existsSync(f)) ?? join(PUBLIC, src);
    if (!existsSync(file)) throw new Error(`missing image ${src}`);
    dims.set(src, imageSize(file));
  }
  return dims.get(src)!;
};

const img = (url: string | null | undefined, alt = "") => {
  if (!url) return undefined;
  const src = local(url);
  const [width, height] = size(src);
  return { src, alt, width, height };
};

let n = 0;
const k = () => `b${(n++).toString(36)}`;

async function load(page: PwPage, path: string) {
  await page.goto(BASE + path, { waitUntil: "load" });
  return (await page.evaluate(walk)) as Record<string, any>[];
}

/** Hand-typed WP links ("/Service One/", "/service-two") that WP resolved leniently; Next needs the canonical relative slug. */
const canonical = (href: string) =>
  href.startsWith("/") ? `/${href.replace(/^\/|\/$/g, "").toLowerCase().replace(/\s+/g, "-")}/` : href;

/** Gallery photos often have only camera filenames as alt text; use a neutral alt until real alts are written. */
const GALLERY_ALT = "Photo from {DISPLAY_NAME}";

async function main() {
  const browser = await chromium.launch();
  const desktop = await (await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } })).newPage();
  const mobile = await (await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } })).newPage();
  for (const p of [desktop, mobile]) await p.addInitScript("window.__name = (f) => f");

  const pages: Record<string, unknown> = {};
  let serviceCards: unknown[] = [];
  let cta: Record<string, unknown> | null = null;

  for (const { path, slug, title } of PAGES) {
    const D = await load(desktop, path);
    const seo = await desktop.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? undefined,
    }));
    const M = await load(mobile, path);
    const blocks: Record<string, unknown>[] = [];
    for (let i = 0; i < D.length; i++) {
      const s = D[i];
      const m = M[i];
      const mobileImage = m?.bg?.url && s.bg?.url && m.bg.url !== s.bg.url ? img(m.bg.url) : undefined;
      switch (s.kind) {
        case "hero":
          blocks.push({
            _type: "heroBlock", _key: k(), image: img(s.bg?.url)!, mobileImage, heading: s.heading,
            level: s.level, layout: s.layout, align: s.align, tone: s.tone, position: s.bg?.position ?? "bottom", badge: s.badge,
          });
          break;
        case "band":
        case "ctaBand": {
          const band = {
            image: img(s.bg?.url)!, mobileImage, heading: s.heading, subheading: s.subheading,
            fit: s.bg?.size === "cover" ? "cover" : "natural", position: s.bg?.position ?? "right", compact: s.compact,
          };
          if (s.kind === "ctaBand") {
            const f = D[i + 1];
            cta ??= { ...band, form: { ...FORMS[f.id] } };
            blocks.push({ _type: "ctaFormBlock", _key: k() });
            i++; // the CTA form belongs to the CTA block
          } else blocks.push({ _type: "bandBlock", _key: k(), ...band });
          break;
        }
        case "prose":
          blocks.push({
            _type: "proseBlock", _key: k(), body: s.body, headingStyle: s.headingStyle,
            background: s.bg ? img(s.bg.url) : undefined,
          });
          break;
        case "cards":
          serviceCards = s.cards.map((c: any) => ({
            _key: c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), ...c, href: canonical(c.href), icon: img(c.icon, "")!,
          }));
          blocks.push({ _type: "servicesBlock", _key: k() });
          break;
        case "features":
          blocks.push({
            _type: "featuresBlock", _key: k(),
            features: s.features.map((x: any) => ({ _key: k(), name: x.name, body: x.body, icon: img(x.icon)! })),
          });
          break;
        case "listBand":
          blocks.push({
            _type: "listBandBlock", _key: k(), background: img(s.bg.url)!, position: s.bg.position,
            entries: s.entries.map((text: string) => ({ _key: k(), text })),
          });
          break;
        case "team":
          blocks.push({
            _type: "teamBlock", _key: k(),
            members: s.members.map((x: any) => ({ _key: k(), name: x.name, role: x.role, bio: x.bio, photo: img(x.photo, `${x.name}, ${x.role}`)! })),
          });
          break;
        case "form":
          blocks.push({
            _type: "contactFormBlock", _key: k(), ...FORMS[s.id],
            options: s.options.length ? s.options : undefined, intro: s.intro,
          });
          break;
        case "locations":
          blocks.push({
            _type: "locationsBlock", _key: k(), heading: s.heading,
            locations: s.locations.map((l: any) => ({
              _key: k(), name: l.name, lines: l.lines,
              // TODO(theme): country code assumed +1 (NANP); adjust for the source site.
              phone: { display: l.phone, e164: `+1${l.phone.replace(/\D/g, "")}` },
            })),
          });
          break;
        case "gallery": {
          // JS gallery plugins rewrite their <img data-image> list at runtime; read the order from the saved HTML.
          const html = readFileSync(join(import.meta.dirname, "..", "..", "..", "content", "rendered", "gallery.html"), "utf8");
          const urls = [...html.matchAll(/data-image="([^"]+)"/g)].map((m) => m[1]);
          blocks.push({
            _type: "galleryBlock", _key: k(),
            images: urls.map((url) => ({ _key: k(), ...img(url, GALLERY_ALT)! })),
          });
          break;
        }
        case "landingIntro":
          blocks.push({
            _type: "landingIntroBlock", _key: k(), logo: img(s.logo, "{DISPLAY_NAME}")!, variant: s.variant,
            announce: s.announce && { ...s.announce, cta: s.announce.cta && { label: s.announce.cta.label, href: local(s.announce.cta.href) } },
            copy: s.copy, address: s.address,
          });
          break;
        case "tiles":
          blocks.push({
            _type: "featureTilesBlock", _key: k(),
            tiles: s.tiles.map((t: any) => ({ _key: k(), image: img(t.url, t.alt)!, caption: t.caption })),
          });
          break;
      }
    }
    const layout = LAYOUTS[slug] ?? "site";
    pages[slug] = {
      slug, title, layout, hideFromSitemap: HIDDEN_FROM_SITEMAP.has(slug),
      pageBuilder: blocks, seo,
    };
    console.log(`extracted ${path}: ${blocks.map((b) => b._type).join(", ")}`);
  }
  await browser.close();

  const json = (v: unknown) => JSON.stringify(v, (_, x) => (x === undefined ? undefined : x), 2);
  writeFileSync(
    OUT,
    `/* Generated by apps/web/scripts/extract-fixtures.ts from the WP site (Local {LOCAL_SLUG}). Review before editing by hand. */
import type { ServiceCard, CtaSettings } from "../types";
import type { PageInput } from "./input";

export const serviceCards: ServiceCard[] = ${json(serviceCards)};

export const ctaSettings: CtaSettings = ${json(cta)};

export const generatedPages: Record<string, PageInput> = ${json(pages)};
`,
  );
  console.log(`wrote ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

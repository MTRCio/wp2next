import type { NextConfig } from "next";

// Same rule as routeEnabled() in src/lib/site.ts. Kept as a copy because next.config.ts
// should not import app code. "on" | "off"; unset = on in dev and Vercel preview, off in production.
const routeOn = (value: string | undefined) => {
  const v = value?.trim().toLowerCase();
  if (v === "on") return true;
  if (v === "off") return false;
  if (process.env.VERCEL_ENV) return process.env.VERCEL_ENV !== "production";
  return process.env.NODE_ENV !== "production";
};
const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
// Same switch as INDEXABLE in src/lib/site.ts (the meta robots tag and robots.txt read it too).
const INDEXABLE = process.env.NEXT_PUBLIC_SITE_INDEXABLE === "true";

// Sent on every response. No Content-Security-Policy yet: Google Tag Manager loads scripts from
// several origins and needs a nonce or a careful allowlist, so a CSP is a separate piece of work.
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  trailingSlash: true,
  poweredByHeader: false,
  devIndicators: false,
  experimental: {
    // Inline the page's CSS into the HTML instead of 3-4 render-blocking <link> requests (mobile
    // LCP). The site's CSS is small (CSS Modules, about 90 KB raw for every route together), so the
    // cost is a slightly larger HTML document. Production builds only; client navigations still
    // use <link> tags.
    inlineCss: true,
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // Until launch, keep everything out of search. NEXT_PUBLIC_SITE_INDEXABLE=true lifts this
      // header and the meta robots tag together; the two internal-route entries below stay for good.
      ...(INDEXABLE ? [] : [{ source: "/:path*", headers: NOINDEX }]),
      // Pages and files: /brand/:path* also covers public/brand/files/**, and the bare /brand.
      { source: "/brand/:path*", headers: NOINDEX },
      { source: "/components/:path*", headers: NOINDEX },
    ];
  },
  async rewrites() {
    // Exported files are plain public files, which layouts cannot switch off. While the guide is
    // off, send them to a brand slug that cannot exist (dynamicParams = false), so they 404 too.
    return {
      beforeFiles: routeOn(process.env.WP2NEXT_BRAND_ROUTE) ? [] : [{ source: "/brand/files/:path*", destination: "/brand/_off/" }],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;

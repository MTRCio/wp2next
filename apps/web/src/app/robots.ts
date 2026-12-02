import type { MetadataRoute } from "next";
import { AI_CRAWLERS } from "@/lib/seo";
import { INDEXABLE, SITE_URL } from "@/lib/site";

const TRAINING = ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot", "Meta-ExternalAgent", "Bytespider"];
const RETRIEVAL = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Amazonbot"];

export default function robots(): MetadataRoute.Robots {
  // Before launch: keep everything out.
  if (!INDEXABLE) return { rules: [{ userAgent: "*", disallow: "/" }] };
  const blocked = AI_CRAWLERS === "block-all" ? [...TRAINING, ...RETRIEVAL] : AI_CRAWLERS === "search-only" ? TRAINING : [];
  return {
    // /brand/ is deliberately NOT disallowed: a crawler must fetch a page to see its noindex.
    // /components/ 404s in production, so blocking it costs nothing.
    rules: [
      ...(blocked.length ? [{ userAgent: blocked, disallow: "/" }] : []),
      { userAgent: "*", allow: "/", disallow: ["/api/", "/components/"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

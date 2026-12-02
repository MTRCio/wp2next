import type { MetadataRoute } from "next";
import { docRoutes } from "@/lib/docs";
import { INTERNAL_PATH, LEGAL, SITE_URL } from "@/lib/site";

// Public pages only. Add each route here as it is built (docs pages come from the repo markdown).
const PATHS = ["/", ...docRoutes(), ...LEGAL.map((l) => l.href)];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.filter((p) => !INTERNAL_PATH.test(p)) // never list /brand/ or /components/
    .map((p) => ({ url: `${SITE_URL}${p}` }));
}

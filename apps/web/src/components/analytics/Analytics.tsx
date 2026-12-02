import { ANALYTICS_IDS, analyticsEnabled } from "@/lib/analytics";
import { ConsentManager } from "./ConsentManager";

/**
 * Root-layout entry for analytics (references/analytics.md → Analytics.tsx, adapted): the
 * wp2next-analytics meta, then the built-in consent banner and the GTM loader. The switch is read
 * at build time (static pages), see analyticsEnabled() in src/lib/analytics.ts.
 */
export function Analytics() {
  const enabled = analyticsEnabled();
  return (
    <>
      {/* Read by scripts/compliance-scan.mjs: "off" means this build loads no trackers, so a consent
          scan of it proves nothing. Public, harmless; React hoists it into <head>. */}
      <meta name="wp2next-analytics" content={enabled ? "on" : "off"} />
      <ConsentManager enabled={enabled} gtmId={ANALYTICS_IDS.gtm} ga4Id={ANALYTICS_IDS.ga4} />
    </>
  );
}

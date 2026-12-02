// Analytics config: IDs, the on/off switch and the consent regions. Read on the server (the root
// layout and /api/region); the browser side lives in src/lib/consent.ts.
//
// Follows skills/wp2next/references/analytics.md (tagManager "gtm", GA4 inside the container, one
// loader, the wp2next-analytics meta, NEXT_PUBLIC_DISABLE_ANALYTICS) with one deliberate difference:
// no third-party CMP. The site has its own small banner (src/components/analytics/), and it runs
// Consent Mode in "basic" form: GTM is not loaded at all until the visitor's choice is known, so
// there is no ConsentHead / beforeInteractive defaults script. Why and how: apps/web/analytics/README.md.

/** Public identifiers, not secrets (they ship in the page). */
export const ANALYTICS_IDS = {
  gtm: "GTM-NFXLGCRL",
  ga4: "G-3VM8YNX50P", // scrub-check: allow (the site's own public GA4 ID)
} as const;

/**
 * Is analytics loaded in this build? Read at build time (the pages are static).
 * - On only for the production deployment: VERCEL_ENV === "production" (Vercel sets it during the build).
 * - Never while NEXT_PUBLIC_DISABLE_ANALYTICS is set to anything (the skill's switch; "1" by convention).
 * - NEXT_PUBLIC_ANALYTICS_FORCE=1 turns it on anywhere else, for testing a local
 *   `next build && next start` (the switch above still wins).
 */
export function analyticsEnabled(): boolean {
  if (process.env.NEXT_PUBLIC_DISABLE_ANALYTICS) return false;
  if (process.env.NEXT_PUBLIC_ANALYTICS_FORCE === "1") return true;
  return process.env.VERCEL_ENV === "production";
}

/**
 * Countries whose visitors are asked first (opt-in): the EU and EEA, the UK and Switzerland
 * (ISO 3166-1 alpha-2). Same list as ConsentHead in references/analytics.md. Everyone else gets
 * analytics on by default with an opt-out (Cookie settings in the footer; GPC is honored).
 */
export const CONSENT_COUNTRIES: ReadonlySet<string> = new Set([
  // EU 27
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV",
  "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  // EEA outside the EU
  "IS", "LI", "NO",
  // UK, Switzerland
  "GB", "CH",
]);

/** An unknown country (no header, local runs, odd values) counts as a consent country: the safe default. */
export function consentRequired(country: string | null | undefined): boolean {
  const c = country?.trim().toUpperCase();
  if (!c || !/^[A-Z]{2}$/.test(c)) return true;
  return CONSENT_COUNTRIES.has(c);
}

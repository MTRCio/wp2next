import type { StaticImageData } from "next/image";
// Marks are imported from the brand package (single source); Next emits them as static files.
import mtrcCompact from "@wp2next/brand/logo/mtrc/mtrc-io-compact-lockup.svg";
import mtrcIoLockup from "@wp2next/brand/logo/mtrc/mtrc-io-lockup.svg";
import mtrcMarkWordmark from "@wp2next/brand/logo/mtrc/mtrc-mark-wordmark.svg";
import mtrcReadingMark from "@wp2next/brand/logo/mtrc/mtrc-reading-mark.svg";
import mtrcWordmark from "@wp2next/brand/logo/mtrc/mtrc-wordmark.svg";
import mark from "@wp2next/brand/logo/wp2next-mark-ink.svg";
import wordmark from "@wp2next/brand/logo/wp2next-wordmark-ink.svg";

/** wp2next wordmark, ink: Public Sans Bold, outlined. */
export const WORDMARK = wordmark as StaticImageData;
/** The 2 on an ink square. */
export const MARK = mark as StaticImageData;
/**
 * MTRC logo variations, attribution only (credit linking to mtrc.io), never recolored. Files live in
 * packages/brand/logo/mtrc; render them through <MtrcLogo>.
 */
export const MTRC_LOGOS = {
  "io-lockup": { image: mtrcIoLockup as StaticImageData, alt: "MTRC.io" },
  compact: { image: mtrcCompact as StaticImageData, alt: "MTRC.io" },
  wordmark: { image: mtrcWordmark as StaticImageData, alt: "MTRC" },
  "reading-mark": { image: mtrcReadingMark as StaticImageData, alt: "MTRC" },
  "mark-wordmark": { image: mtrcMarkWordmark as StaticImageData, alt: "MTRC" },
} as const;

export type MtrcLogoVariant = keyof typeof MTRC_LOGOS;
export const MTRC_LOGO_VARIANTS = Object.keys(MTRC_LOGOS) as MtrcLogoVariant[];

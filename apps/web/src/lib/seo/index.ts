import type { Metadata } from "next";

// AI crawler policy (wp2next's own `seo` default). Only robots.ts reads it, and only after launch.
export type AiCrawlerPolicy = "allow-all" | "search-only" | "block-all";
export const AI_CRAWLERS: AiCrawlerPolicy = "allow-all";

// Shared Open Graph fields; the root layout and each page's generateMetadata spread this.
export const sharedOpenGraph: NonNullable<Metadata["openGraph"]> = {
  siteName: "wp2next",
  locale: "en_US",
  type: "website",
};

/** The site description (root layout default, and the front page). */
export const SITE_DESCRIPTION = "Move a WordPress site to Next.js and Sanity, checked page by page, in accounts you own. An open-source agent skill.";

/**
 * The front page's own title and canonical. The title is absolute (the root layout's "%s · wp2next"
 * template would repeat the name) and stays under 60 characters; the description is the site's.
 */
const HOME_TITLE = "wp2next: move WordPress to Next.js and Sanity, page by page";

export const homeMetadata: Metadata = {
  title: { absolute: HOME_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { ...sharedOpenGraph, title: HOME_TITLE, description: SITE_DESCRIPTION, url: "/" },
};

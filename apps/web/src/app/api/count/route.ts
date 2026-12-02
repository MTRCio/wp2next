import { NextResponse } from "next/server";
import { durableStore, getStore, type Totals } from "@/lib/store";

/**
 * GET /api/count/ — the number the site's counter shows.
 *
 * total = reports received by /api/report/ + GitHub issues on MTRCio/wp2next labeled
 * `migration-completed` (the transport report.py uses when no endpoint is set).
 * The GitHub figure is cached for an hour; GITHUB_TOKEN (read-only, optional) raises the rate limit.
 * In production without a durable store, the endpoint figure is left out (reported as 0): the
 * in-memory stub forgets on every cold start, so only the GitHub count is shown.
 * Maintainers decide what counts on GitHub (see docs/guides/maintainers.md); set COUNT_GITHUB_QUERY to
 * e.g. add `is:closed` once verification is in place.
 */

const REPO = process.env.COUNT_GITHUB_REPO ?? "MTRCio/wp2next";
const QUERY = process.env.COUNT_GITHUB_QUERY ?? `repo:${REPO} is:issue label:migration-completed`;

async function githubCount(): Promise<number | null> {
  try {
    const res = await fetch(`https://api.github.com/search/issues?per_page=1&q=${encodeURIComponent(QUERY)}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { total_count?: number };
    return typeof data.total_count === "number" ? data.total_count : null;
  } catch {
    return null;
  }
}

const NO_TOTALS: Totals = { total: 0, byMode: {}, bySourceType: {}, byPageCountBucket: {}, byAgent: {}, byMonth: {} };
const countEndpoint = durableStore || process.env.VERCEL_ENV !== "production";

export async function GET() {
  const [endpoint, github] = await Promise.all([countEndpoint ? getStore().totals() : NO_TOTALS, githubCount()]);
  return NextResponse.json(
    {
      total: endpoint.total + (github ?? 0),
      sources: { endpoint: endpoint.total, github },
      breakdown: {
        byMode: endpoint.byMode,
        bySourceType: endpoint.bySourceType,
        byPageCountBucket: endpoint.byPageCountBucket,
        byAgent: endpoint.byAgent,
        byMonth: endpoint.byMonth,
      },
      updatedAt: new Date().toISOString(),
    },
    {
      headers: {
        // If GitHub failed, cache briefly so a short outage doesn't pin a low total for an hour.
        "Cache-Control":
          github === null ? "public, s-maxage=60, stale-while-revalidate=60" : "public, s-maxage=300, stale-while-revalidate=3600",
      },
    },
  );
}

import "server-only";
import type { Report } from "./report";

/**
 * Storage for completed-migration reports.
 *
 * STUB. The in-memory store works for `next dev` and tests only: it is per-process and is lost on
 * every deploy or cold start. Before the site launches, pick a durable store and implement
 * `ReportStore` for it (a Redis/KV service from the Vercel Marketplace, or Postgres, are the usual
 * choices). Select it with REPORT_STORE; the store's credentials come from env, never code.
 *
 * What is stored:
 *  - counted report ids (for dedupe) and per-dimension tallies (mode, sourceType, bucket, agent, month)
 *  - showcase submissions in a PENDING list for manual review; never published automatically
 *  - a per-day rate-limit counter keyed by a salted hash of the caller's IP (raw IPs are never kept)
 */

export type Totals = {
  total: number;
  byMode: Record<string, number>;
  bySourceType: Record<string, number>;
  byPageCountBucket: Record<string, number>;
  byAgent: Record<string, number>;
  byMonth: Record<string, number>;
};

export type RecordResult = "counted" | "duplicate";

export interface ReportStore {
  record(report: Report): Promise<RecordResult>;
  totals(): Promise<Totals>;
  /** Returns the number of hits for `key` today, after counting this one. */
  hit(key: string): Promise<number>;
}

const emptyTotals = (): Totals => ({ total: 0, byMode: {}, bySourceType: {}, byPageCountBucket: {}, byAgent: {}, byMonth: {} });
const bump = (m: Record<string, number>, k: string) => { m[k] = (m[k] ?? 0) + 1; };

class MemoryStore implements ReportStore {
  private ids = new Set<string>();
  private t = emptyTotals();
  private pending: Report["showcase"][] = [];
  // Rate-limit counters for the current UTC day only; a new day replaces the map, so old keys go.
  private hitsDay = "";
  private hits = new Map<string, number>();

  async record(r: Report): Promise<RecordResult> {
    if (this.ids.has(r.reportId)) return "duplicate";
    this.ids.add(r.reportId);
    this.t.total += 1;
    bump(this.t.byMode, r.mode);
    bump(this.t.bySourceType, r.sourceType);
    bump(this.t.byPageCountBucket, r.pageCountBucket);
    bump(this.t.byAgent, r.agent);
    bump(this.t.byMonth, r.month);
    if (r.showcase) this.pending.push(r.showcase);
    return "counted";
  }

  async totals(): Promise<Totals> {
    return structuredClone(this.t);
  }

  async hit(key: string): Promise<number> {
    const day = new Date().toISOString().slice(0, 10);
    if (day !== this.hitsDay) {
      this.hitsDay = day;
      this.hits = new Map();
    }
    const n = (this.hits.get(key) ?? 0) + 1;
    this.hits.set(key, n);
    return n;
  }
}

// TODO(store): add a durable implementation, e.g. `class KvStore implements ReportStore` using the
// chosen service's REST API with credentials from env. Keep showcase entries in a separate pending list.

const g = globalThis as unknown as { __wp2nextStore?: ReportStore };

const STORE_KIND = process.env.REPORT_STORE ?? "memory";
// Add a kind here when its ReportStore implementation lands (see the TODO above).
const DURABLE_KINDS: readonly string[] = [];
const IS_PRODUCTION = process.env.VERCEL_ENV === "production";

/**
 * True when reports go to a store that survives deploys. Until one exists, production does not
 * accept reports (/api/report/ answers 503) and the counter shows GitHub issues only.
 */
export const durableStore = DURABLE_KINDS.includes(STORE_KIND);

// Once per server instance, not per request.
if (IS_PRODUCTION && !durableStore) {
  console.warn("report store: no durable store configured (REPORT_STORE); production counts GitHub issues only");
}

export function getStore(): ReportStore {
  if (STORE_KIND !== "memory") throw new Error(`REPORT_STORE=${STORE_KIND} is not implemented yet (see src/lib/store.ts)`);
  return (g.__wp2nextStore ??= new MemoryStore());
}

/**
 * The completed-migration report contract (schema 1).
 *
 * Sent by `skills/wp2next/scripts/report.py send` when the user has set `report.endpoint`.
 * Anonymous by design: no domain, names, IDs or client data. The optional `showcase` block is
 * only present when the user chose "Count and list in the showcase" and confirmed the client's
 * permission; it is stored for manual review and never published automatically.
 *
 * Keep this file and report.py in step. Anything not listed here is rejected.
 */

export const MODES = ["pixel", "faithful", "facelift", "other"] as const;
export const SOURCE_TYPES = [
  "gutenberg", "php-templates", "block-theme", "elementor", "divi", "wpbakery",
  "beaver-builder", "bricks", "oxygen", "avada", "other",
] as const;
export const PAGE_BUCKETS = ["1-10", "11-50", "51-200", "201+", "unknown"] as const;
export const AGENTS = ["claude-code", "codex", "cursor", "other"] as const;

export type Report = {
  schema: 1;
  reportId: string;
  wp2nextVersion: string;
  mode: (typeof MODES)[number];
  sourceType: (typeof SOURCE_TYPES)[number];
  pageCountBucket: (typeof PAGE_BUCKETS)[number];
  agent: (typeof AGENTS)[number];
  month: string;
  showcase?: { displayName: string; domain: string; clientPermission: true };
};

export const MAX_BODY_BYTES = 2048;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;
const DOMAIN = /^(?=.{4,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/i;

const TOP_KEYS = new Set(["schema", "reportId", "wp2nextVersion", "mode", "sourceType", "pageCountBucket", "agent", "month", "showcase"]);
const SHOWCASE_KEYS = new Set(["displayName", "domain", "clientPermission"]);

const oneOf = <T extends readonly string[]>(list: T, v: unknown): v is T[number] =>
  typeof v === "string" && (list as readonly string[]).includes(v);

export type Validation = { ok: true; report: Report } | { ok: false; errors: string[] };

export function validateReport(input: unknown): Validation {
  const errors: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, errors: ["body must be a JSON object"] };
  const r = input as Record<string, unknown>;

  for (const k of Object.keys(r)) if (!TOP_KEYS.has(k)) errors.push(`unknown field: ${k}`);
  if (r.schema !== 1) errors.push("schema must be 1");
  if (typeof r.reportId !== "string" || !UUID.test(r.reportId)) errors.push("reportId must be a UUID v4");
  if (typeof r.wp2nextVersion !== "string" || !SEMVER.test(r.wp2nextVersion)) errors.push("wp2nextVersion must be semver");
  if (!oneOf(MODES, r.mode)) errors.push(`mode must be one of ${MODES.join(", ")}`);
  if (!oneOf(SOURCE_TYPES, r.sourceType)) errors.push(`sourceType must be one of ${SOURCE_TYPES.join(", ")}`);
  if (!oneOf(PAGE_BUCKETS, r.pageCountBucket)) errors.push(`pageCountBucket must be one of ${PAGE_BUCKETS.join(", ")}`);
  if (!oneOf(AGENTS, r.agent)) errors.push(`agent must be one of ${AGENTS.join(", ")}`);
  if (typeof r.month !== "string" || !MONTH.test(r.month)) errors.push("month must be YYYY-MM");

  if (r.showcase !== undefined) {
    const s = r.showcase as Record<string, unknown> | null;
    if (!s || typeof s !== "object" || Array.isArray(s)) errors.push("showcase must be an object");
    else {
      for (const k of Object.keys(s)) if (!SHOWCASE_KEYS.has(k)) errors.push(`unknown showcase field: ${k}`);
      if (s.clientPermission !== true) errors.push("showcase.clientPermission must be true");
      if (typeof s.displayName !== "string" || s.displayName.trim().length < 1 || s.displayName.length > 80) errors.push("showcase.displayName must be 1-80 characters");
      if (typeof s.domain !== "string" || !DOMAIN.test(s.domain)) errors.push("showcase.domain must be a bare domain (no scheme or path)");
    }
  }

  return errors.length ? { ok: false, errors } : { ok: true, report: r as unknown as Report };
}

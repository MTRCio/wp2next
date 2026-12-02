import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { MAX_BODY_BYTES, validateReport } from "@/lib/report";
import { durableStore, getStore } from "@/lib/store";

/**
 * POST /api/report/ — receives an anonymous completed-migration report from
 * `skills/wp2next/scripts/report.py send` (only when the user set `report.endpoint`).
 *
 * 202 {status: "counted" | "duplicate"} · 400 invalid · 413 too large · 415 not JSON · 429 rate limited
 * · 503 not collecting yet (production without a durable store or without REPORT_SALT).
 * Raw IPs are never stored or logged: rate limiting uses a hash of IP + day + REPORT_SALT.
 */

const DAILY_LIMIT = Number(process.env.REPORT_DAILY_LIMIT ?? 20);
const IS_PRODUCTION = process.env.VERCEL_ENV === "production";
// Production never falls back to a salt that is visible in this public repo.
const SALT = process.env.REPORT_SALT ?? (IS_PRODUCTION ? undefined : "dev-only-salt");

function clientKey(req: Request, salt: string): string {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${salt}:${day}:${ip}`).digest("hex").slice(0, 32);
}

export async function POST(req: Request) {
  // Until a durable store exists, production counts GitHub issues only (see /api/count/).
  if (!SALT || (IS_PRODUCTION && !durableStore)) {
    return NextResponse.json(
      { error: "reports are not being collected yet" },
      { status: 503, headers: { "Retry-After": "86400" } },
    );
  }
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ error: "content-type must be application/json" }, { status: 415 });
  }
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return NextResponse.json({ error: `body larger than ${MAX_BODY_BYTES} bytes` }, { status: 413 });
  }
  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) {
    return NextResponse.json({ error: `body larger than ${MAX_BODY_BYTES} bytes` }, { status: 413 });
  }

  const store = getStore();
  if ((await store.hit(clientKey(req, SALT))) > DAILY_LIMIT) {
    return NextResponse.json({ error: "rate limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const v = validateReport(body);
  if (!v.ok) return NextResponse.json({ error: "invalid report", details: v.errors }, { status: 400 });

  const status = await store.record(v.report);
  return NextResponse.json({ status }, { status: 202 });
}

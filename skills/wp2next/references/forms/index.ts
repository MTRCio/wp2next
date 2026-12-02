/**
 * apps/web/src/lib/forms/index.ts — multi-destination form delivery. `/api/contact` (./route.ts)
 * validates the request, then calls submitForm(). Full guide: references/forms.md.
 *
 * Copy this folder to apps/web/src/lib/forms/ (route.ts goes to apps/web/src/app/api/contact/route.ts):
 *   index.ts shared.ts config.ts resend.ts hubspot.ts monday.ts webhook.ts
 * Fill {DISPLAY_NAME} in resend.ts; generate config.ts with `config.py forms-config`.
 * A site that never uses a destination may delete its file and its ADAPTERS entry.
 *
 * Which destinations run: env FORMS_DESTINATIONS (comma list, e.g. "resend,hubspot"), else the
 * older env FORMS_PROVIDER, else FORMS_CONFIG.destinations (wp2next.json `forms.destinations`).
 *
 * Delivery rule:
 *   1. Safety nets (resend, webhook) run first. Every safety net must succeed, or the visitor gets an
 *      error and can retry; CRMs are not called, so a retry creates no CRM duplicates.
 *   2. Then the CRMs (hubspot, monday) run in parallel. When a safety net delivered the lead, a CRM
 *      that is skipped or fails is logged and reported in the response, but the visitor sees success.
 *   3. With no safety net configured, every CRM must succeed (else 502, so the visitor retries).
 *      wp2next recommends against that setup: put "resend" first.
 */
import { FORMS_CONFIG } from "./config";
import { hubspot } from "./hubspot";
import { monday } from "./monday";
import { resend } from "./resend";
import { DESTINATIONS, SAFETY_NETS, brief, type Adapter, type DeliveryResult, type Destination, type Submission } from "./shared";
import { webhook } from "./webhook";

export type { DeliveryResult, Destination, Submission } from "./shared";

const ADAPTERS: Record<Destination, Adapter> = { resend, hubspot, monday, webhook };

export type SubmitOutcome = {
  ok: boolean;
  /** Misconfiguration (unknown or no destinations): a retry will not help. */
  configError?: string;
  /** Per destination: created | skipped | failed. Safe to return to the browser (no error text). */
  delivery: Partial<Record<Destination, DeliveryResult["status"]>>;
  results: Partial<Record<Destination, DeliveryResult>>;
};

export function activeDestinations(): { list: Destination[]; unknown: string[] } {
  // An empty env value (common in Vercel and .env files) means "not set": fall back to the config.
  const raw = (process.env.FORMS_DESTINATIONS || process.env.FORMS_PROVIDER || "").trim();
  const names = raw ? raw.split(",").map((v) => v.trim()).filter(Boolean) : [...FORMS_CONFIG.destinations];
  const unknown = names.filter((n) => !(DESTINATIONS as readonly string[]).includes(n));
  const list = [...new Set(names.filter((n): n is Destination => (DESTINATIONS as readonly string[]).includes(n)))];
  return { list, unknown };
}

async function run(d: Destination, s: Submission): Promise<DeliveryResult> {
  try {
    return await ADAPTERS[d](s);
  } catch (error) {
    // Adapters should never throw; this keeps one broken adapter from hiding the others' results.
    return { status: "failed", error: brief(error) };
  }
}

export async function submitForm(s: Submission): Promise<SubmitOutcome> {
  const { list, unknown } = activeDestinations();
  if (unknown.length || !list.length) {
    const configError = unknown.length ? `Unknown form destination(s): ${unknown.join(", ")}` : "No form destinations configured.";
    return { ok: false, configError, delivery: {}, results: {} };
  }

  const nets = list.filter((d) => SAFETY_NETS.includes(d));
  const crms = list.filter((d) => !SAFETY_NETS.includes(d));
  const results: Partial<Record<Destination, DeliveryResult>> = {};
  const runAll = async (ds: Destination[]) => {
    const out = await Promise.all(ds.map((d) => run(d, s)));
    ds.forEach((d, i) => {
      const r = out[i];
      if (r) results[d] = r;
    });
  };

  let ok: boolean;
  if (nets.length) {
    await runAll(nets);
    ok = nets.every((d) => results[d]?.status === "created");
    if (ok) await runAll(crms);
  } else {
    await runAll(crms);
    ok = crms.every((d) => results[d]?.status === "created");
  }

  const delivery: SubmitOutcome["delivery"] = {};
  for (const [d, r] of Object.entries(results) as [Destination, DeliveryResult][]) {
    delivery[d] = r.status;
    if (r.status === "failed") console.error(`Form ${s.id} → ${d} failed:`, r.httpStatus ?? "", r.error);
    if (r.status === "skipped") console.warn(`Form ${s.id} → ${d} skipped:`, r.reason);
  }
  return { ok, delivery, results };
}

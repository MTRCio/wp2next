/**
 * apps/web/src/lib/forms/resend.ts — email delivery through Resend (the default destination and the
 * safety net). Plain fetch, no SDK.
 *
 * Env (server only, via scripts/secrets.py + Vercel env):
 *   RESEND_API_KEY  sending-only key restricted to the client's sending domain
 *   FORMS_FROM      e.g. "Website Forms <forms@send.example.com>" — a VERIFIED (sub)domain in Resend.
 *                   Never the submitter's address: that is spoofing and fails SPF/DKIM/DMARC.
 *   FORMS_TO        comma-separated recipients (max 50), from forms.recipients / the WP inventory
 *
 * API (checked 2026-12): https://resend.com/docs/api-reference/emails/send-email
 * Idempotency-Key (24 h) = the submission id, so a retried submission is not emailed twice.
 */
import {
  backoff,
  brief,
  describe,
  isRetryableStatus,
  request,
  retryAfterMs,
  withRetries,
  type Adapter,
  type DeliveryResult,
} from "./shared";

const SITE_NAME = "{DISPLAY_NAME}";

/** Resend tag values: ASCII letters, digits, "_" and "-" only. */
const tagValue = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256) || "form";
const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ").trim();

export const resend: Adapter = async (s) => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FORMS_FROM;
  const to = (process.env.FORMS_TO ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  if (!apiKey || !from || !to.length) {
    return { status: "failed", error: "RESEND_API_KEY, FORMS_FROM and FORMS_TO must be set." };
  }
  if (to.length > 50) return { status: "failed", error: "FORMS_TO has more than 50 recipients." };

  const { fields, meta: allMeta } = describe(s);
  // The body must be identical on a retry with the same Idempotency-Key (Resend answers 409 otherwise),
  // so the server-side timestamp stays out of it; the email's own Date header carries the time.
  const meta = allMeta.filter(([k]) => k !== "Submitted");
  const text = [...fields.map(([k, v]) => `${k}: ${v}`), "", "---", ...meta.map(([k, v]) => `${k}: ${v}`)].join("\n");
  const body = JSON.stringify({
    from,
    to,
    subject: oneLine(`[${SITE_NAME}] ${s.formSubject}`).slice(0, 250),
    ...(s.fields.email ? { reply_to: s.fields.email } : {}),
    text,
    tags: [{ name: "form", value: tagValue(s.formType) }],
  });

  return withRetries<DeliveryResult>(async (n) => {
    const reply = await request("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `form-${s.id}`,
      },
      body,
    });
    if (reply.ok) {
      let id: string | undefined;
      try {
        id = (JSON.parse(reply.text) as { id?: string }).id;
      } catch {
        /* id is optional */
      }
      return { value: { status: "created", id } };
    }
    const value: DeliveryResult = { status: "failed", httpStatus: reply.status, error: brief(reply.text) };
    // 409 "concurrent_idempotent_requests" = the same submission is still being sent (double click).
    const retry = isRetryableStatus(reply.status) || (reply.status === 409 && reply.text.includes("concurrent"));
    return retry ? { value, retryInMs: retryAfterMs(reply, backoff(n)) } : { value };
  });
};

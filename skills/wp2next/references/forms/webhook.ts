/**
 * apps/web/src/lib/forms/webhook.ts — POST the submission as JSON to an automation or API you choose
 * (Zapier, Make, n8n, Formspree-style endpoints, your own service). Counts as a safety net, like Resend.
 *
 * Env (server only): FORMS_WEBHOOK_URL (treat as a secret: anyone with it can post leads), optional
 * FORMS_WEBHOOK_TOKEN (sent as `Authorization: Bearer …`).
 * Headers: `Idempotency-Key` and `X-Submission-Id` = the submission id, so the receiver can drop repeats.
 */
import { backoff, brief, isRetryableStatus, request, retryAfterMs, withRetries, type Adapter, type DeliveryResult } from "./shared";

export const webhook: Adapter = async (s) => {
  const url = process.env.FORMS_WEBHOOK_URL;
  if (!url) return { status: "failed", error: "FORMS_WEBHOOK_URL is not set." };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Idempotency-Key": `form-${s.id}`,
    "X-Submission-Id": s.id,
  };
  const token = process.env.FORMS_WEBHOOK_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  // The HubSpot visitor token and the IP are for the HubSpot adapter only (JSON drops undefined keys).
  const body = JSON.stringify({ ...s, hutk: undefined, ipAddress: undefined });
  return withRetries<DeliveryResult>(async (n) => {
    const reply = await request(url, { method: "POST", headers, body });
    if (reply.ok) return { value: { status: "created" } };
    const value: DeliveryResult = { status: "failed", httpStatus: reply.status, error: brief(reply.text) };
    return isRetryableStatus(reply.status) ? { value, retryInMs: retryAfterMs(reply, backoff(n)) } : { value };
  }, 2);
};

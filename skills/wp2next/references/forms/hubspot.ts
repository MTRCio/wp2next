/**
 * apps/web/src/lib/forms/hubspot.ts — HubSpot destination (server-side, plain fetch, no SDK).
 *
 * Env (server only): HUBSPOT_SK = a HubSpot service key (Development → Keys → Service keys; scopes
 * `forms` and `crm.objects.contacts.write`) or, for older accounts, an existing legacy private-app
 * token. Optional: HUBSPOT_FORMS_HOST (default api.hsforms.com; UNVERIFIED whether EU accounts need
 * another host).
 *
 * The portal (Hub) ID is read FROM the key, never from a separate setting: the form-submit endpoint is
 * unauthenticated, so a wrong portal ID would quietly send leads to someone else's account.
 *
 * Per form type, wp2next.json `forms.hubspot.forms` (copied into ./config.ts) says how to record it:
 *   "<guid>" or { guid, mode: "form" }  Forms API → marketing contact, page/visit attribution (hutk),
 *                                       consent recorded. Use for newsletters, and for contact forms
 *                                       when HubSpot runs the client's marketing.
 *   { mode: "crm" }                     CRM upsert by email → NON-marketing contact (does not count
 *                                       toward marketing-contact billing; no visit attribution).
 * A form type with no entry (and no "*") is skipped and reported, never guessed.
 *
 * Docs (checked 2026-12):
 *   service keys   https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys
 *   account info   https://developers.hubspot.com/docs/api-reference/latest/account/account-information/get-account-details.md
 *   form submit    https://developers.hubspot.com/docs/api-reference/legacy/marketing/forms/v3-legacy/submit-data-unauthenticated
 *   contacts       https://developers.hubspot.com/docs/api-reference/latest/crm/objects/contacts/guide.md
 *   limits         https://developers.hubspot.com/docs/developer-tooling/platform/usage-guidelines.md
 */
import { FORMS_CONFIG } from "./config";
import {
  backoff,
  brief,
  request,
  retryAfterMs,
  withRetries,
  type Adapter,
  type DeliveryResult,
  type HttpReply,
  type HubspotFormConfig,
  type Submission,
} from "./shared";

const API = "https://api.hubapi.com";
const CRM_VERSION = "2026-09"; // date-versioned CRM paths; the v3 path is the fallback

// Our field names → HubSpot contact property internal names. Only mapped, non-empty fields are sent:
// a Forms API submission should only carry fields that exist on the HubSpot form (behavior for extra
// fields is UNVERIFIED). Add the WP form's extra fields once the property exists in HubSpot.
const HUBSPOT_FIELDS: Record<string, string> = {
  firstName: "firstname",
  lastName: "lastname",
  email: "email",
  phone: "phone",
  company: "company",
  message: "message",
  // service: "service",   // custom property: create it in HubSpot (and add it to the form) first
};

let portalCache: string | undefined;

/** Hub ID for the key. Service keys: account-info (dated, then v3). Legacy private-app tokens: also
 *  access-token-info. Only a success is cached. */
async function portalId(key: string): Promise<string | { error: string }> {
  if (portalCache) return portalCache;
  const auth = { Authorization: `Bearer ${key}` };
  for (const path of ["/account-info/2026-09/details", "/account-info/v3/details"]) {
    const r = await request(API + path, { headers: auth });
    if (r.ok) {
      const id = (safeJson(r.text) as { portalId?: number | string } | undefined)?.portalId;
      if (id !== undefined && id !== null && String(id)) return (portalCache = String(id));
    }
    if (r.status === 401) break; // a bad key will not get better on another path
  }
  const r = await request(API + "/oauth/v2/private-apps/get/access-token-info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tokenKey: key }),
  });
  const hub = r.ok ? (safeJson(r.text) as { hubId?: number | string } | undefined)?.hubId : undefined;
  if (hub !== undefined && hub !== null && String(hub)) return (portalCache = String(hub));
  return { error: `Could not read the HubSpot portal ID from HUBSPOT_SK (HTTP ${r.status}).` };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** 429 with policyName DAILY = the day's budget is gone (resets at midnight): do not retry.
 *  Other 429s (SECONDLY, TEN_SECONDLY) and 5xx/network errors: retry, honoring Retry-After.
 *  `create` = a non-idempotent call (Forms API submit, no idempotency key): a timeout or network
 *  error (status 0) may already have created the submission, so it is not retried, and a 5xx only
 *  when HubSpot sent an explicit error body. The contact upsert is keyed by email: always retryable. */
function retryIn(reply: HttpReply, n: number, create = false): number | undefined {
  if (reply.status === 429) {
    const policy = (safeJson(reply.text) as { policyName?: string } | undefined)?.policyName;
    return policy === "DAILY" ? undefined : retryAfterMs(reply, 1000 * (n + 1));
  }
  if (create) {
    const explicitError = Boolean((safeJson(reply.text) as { message?: string; errors?: unknown[] } | undefined)?.message);
    return reply.status >= 500 && explicitError ? retryAfterMs(reply, backoff(n)) : undefined;
  }
  if (reply.status === 0 || reply.status >= 500) return retryAfterMs(reply, backoff(n));
  return undefined;
}

function formConfig(
  formType: string,
): { guid?: string | undefined; mode: "form" | "crm"; consent?: Exclude<HubspotFormConfig, string>["consent"] } | undefined {
  const forms = FORMS_CONFIG.hubspot?.forms ?? {};
  const c = forms[formType] ?? forms["*"];
  if (c === undefined) return undefined;
  if (typeof c === "string") return { guid: c, mode: "form" };
  return { guid: c.guid, mode: c.mode ?? (c.guid ? "form" : "crm"), consent: c.consent };
}

export const hubspot: Adapter = async (s) => {
  const key = process.env.HUBSPOT_SK;
  if (!key) return { status: "failed", error: "HUBSPOT_SK is not set." };
  const cfg = formConfig(s.formType);
  if (!cfg) return { status: "skipped", reason: `No forms.hubspot.forms entry for "${s.formType}".` };

  const props: Record<string, string> = {};
  for (const [ours, theirs] of Object.entries(HUBSPOT_FIELDS)) {
    const v = s.fields[ours];
    if (v) props[theirs] = v;
  }
  if (!props.email) return { status: "skipped", reason: "No email address to match a contact." };

  return cfg.mode === "crm" ? upsertContact(key, props) : submitForm(key, s, cfg.guid, props, cfg.consent);
};

async function submitForm(
  key: string,
  s: Submission,
  guid: string | undefined,
  props: Record<string, string>,
  consent: Exclude<HubspotFormConfig, string>["consent"],
): Promise<DeliveryResult> {
  if (!guid) return { status: "skipped", reason: `forms.hubspot.forms.${s.formType} has no form GUID.` };
  const portal = await portalId(key);
  if (typeof portal !== "string") return { status: "failed", error: portal.error };

  const context: Record<string, string> = { pageName: s.formSubject };
  if (s.sourceUrl) context.pageUri = s.sourceUrl;
  if (s.hutk) context.hutk = s.hutk; // only present with analytics consent; absent is normal
  if (s.hutk && s.ipAddress) context.ipAddress = s.ipAddress;

  const body: Record<string, unknown> = {
    submittedAt: String(Date.parse(s.submittedAt)),
    fields: Object.entries(props).map(([name, value]) => ({ objectTypeId: "0-1", name, value })),
    context,
  };
  // GDPR-style consent: only when the HubSpot form has consent options on. The text must match the
  // site form's checkbox labels word for word; the marketing box is never pre-ticked.
  if (consent?.processText) {
    const communications = consent.subscriptionTypeId
      ? [{ value: s.marketingConsent === true, subscriptionTypeId: Number(consent.subscriptionTypeId), text: consent.marketingText ?? "" }]
      : [];
    body.legalConsentOptions = { consent: { consentToProcess: true, text: consent.processText, communications } };
  }

  const host = process.env.HUBSPOT_FORMS_HOST ?? "api.hsforms.com";
  const url = `https://${host}/submissions/v3/integration/submit/${encodeURIComponent(portal)}/${encodeURIComponent(guid)}`;
  return withRetries<DeliveryResult>(async (n) => {
    const reply = await request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (reply.ok) return { value: { status: "created" } };
    // FORM_HAS_RECAPTCHA_ENABLED: turn reCAPTCHA off on the HubSpot form; spam protection is ours.
    const value: DeliveryResult = { status: "failed", httpStatus: reply.status, error: brief(reply.text) };
    const wait = retryIn(reply, n, true);
    return wait === undefined ? { value } : { value, retryInMs: wait };
  });
}

async function upsertContact(key: string, props: Record<string, string>): Promise<DeliveryResult> {
  const body = JSON.stringify({ inputs: [{ idProperty: "email", id: props.email, properties: props }] });
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  let path = `/crm/objects/${CRM_VERSION}/contacts/batch/upsert`;
  return withRetries<DeliveryResult>(async (n) => {
    let reply = await request(API + path, { method: "POST", headers, body });
    if (reply.status === 404 && path.includes(CRM_VERSION)) {
      path = "/crm/v3/objects/contacts/batch/upsert"; // older accounts / API versions
      reply = await request(API + path, { method: "POST", headers, body });
    }
    if (reply.ok) {
      const id = (safeJson(reply.text) as { results?: { id?: string }[] } | undefined)?.results?.[0]?.id;
      return { value: { status: "created", id } };
    }
    const value: DeliveryResult = { status: "failed", httpStatus: reply.status, error: brief(reply.text) };
    const wait = retryIn(reply, n);
    return wait === undefined ? { value } : { value, retryInMs: wait };
  });
}

/** For tests: forget the cached portal ID. */
export const resetHubspotCache = () => {
  portalCache = undefined;
};

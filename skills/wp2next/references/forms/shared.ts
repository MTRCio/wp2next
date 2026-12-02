/**
 * apps/web/src/lib/forms/shared.ts — types and helpers shared by every forms adapter.
 *
 * Copied as-is into the project (no placeholders). See references/forms.md for the whole flow.
 * Every adapter returns a DeliveryResult and NEVER throws; index.ts decides what the visitor sees.
 */

export type Destination = "resend" | "hubspot" | "monday" | "webhook";
export const DESTINATIONS: readonly Destination[] = ["resend", "hubspot", "monday", "webhook"];
/** Destinations that deliver the whole message to a person or system you control: the safety net. */
export const SAFETY_NETS: readonly Destination[] = ["resend", "webhook"];

export type Submission = {
  /** One id per submission. The browser keeps it until the send succeeds, so a retry reuses it. */
  id: string;
  formType: string;
  /** Per-page subject from the contactFormBlock, falling back to formType. */
  formSubject: string;
  source: string;
  sourceUrl?: string | undefined;
  referrer?: string | undefined;
  utmSource?: string | undefined;
  utmMedium?: string | undefined;
  utmCampaign?: string | undefined;
  utmContent?: string | undefined;
  utmTerm?: string | undefined;
  /** HubSpot visitor token (`hubspotutk` cookie). Set only with analytics consent. HubSpot adapter only. */
  hutk?: string | undefined;
  /** Visitor IP, set only together with hutk (analytics consent). HubSpot adapter only. */
  ipAddress?: string | undefined;
  /** The visitor ticked the (never pre-ticked) marketing opt-in checkbox. */
  marketingConsent?: boolean | undefined;
  fields: Record<string, string | undefined>;
  submittedAt: string;
};

export type DeliveryResult =
  | { status: "created"; id?: string | undefined; note?: string | undefined }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string; httpStatus?: number | undefined };

export type Adapter = (s: Submission) => Promise<DeliveryResult>;

/** HubSpot: a form GUID (mode "form"), or an object. Keys are form types; "*" = any other form. */
export type HubspotFormConfig =
  | string
  | {
      guid?: string | undefined;
      /** "form" = Forms API (marketing contact, attribution, consent recorded). "crm" = CRM upsert (non-marketing). */
      mode?: "form" | "crm" | undefined;
      /** Copy the exact wording shown next to the checkboxes on the site form. */
      consent?: { processText: string; marketingText?: string | undefined; subscriptionTypeId?: string | undefined } | undefined;
    };

export type MondayColumnType =
  | "email" | "phone" | "long_text" | "text" | "status" | "dropdown" | "link" | "date" | "numbers";

export type MondayBoardConfig = {
  boardId: string;
  /** topic → group id; "*" = any other topic. No match → skipped (never the board's top group). */
  groups: Record<string, string>;
  /** our field name → monday column. Fields: form fields plus formType, formSubject, sourceUrl, referrer, utm*, submittedAt. */
  columns?: Record<string, { id: string; type: MondayColumnType }> | undefined;
  /** Which field picks the group (default "topic"). */
  topicField?: string | undefined;
  /** Item name template, e.g. "{firstName} {lastName}" (the default). Falls back to the email. */
  itemName?: string | undefined;
};

export type FormsConfig = {
  destinations: Destination[];
  hubspot?: { forms?: Record<string, HubspotFormConfig> | undefined } | undefined;
  monday?: { boards?: Record<string, MondayBoardConfig> | undefined; defaultCountry?: string | undefined } | undefined;
};

export const LABELS: Record<string, string> = {
  firstName: "First name",
  lastName: "Last name",
  email: "Email",
  phone: "Phone",
  company: "Company",
  message: "Message",
  subject: "Subject",
  service: "Service",
  topic: "Topic",
};

/** Every submitted field plus page, referrer and UTM data, as [label, value] pairs. Empty values dropped. */
export function describe(s: Submission): { fields: [string, string][]; meta: [string, string][] } {
  const fields = Object.entries(s.fields)
    .filter((e): e is [string, string] => Boolean(e[1]))
    .map(([k, v]): [string, string] => [LABELS[k] ?? k, v]);
  const meta: [string, string | undefined][] = [
    ["Form", s.formType],
    ["Source", s.source],
    ["Page", s.sourceUrl],
    ["Referrer", s.referrer],
    ["utm_source", s.utmSource],
    ["utm_medium", s.utmMedium],
    ["utm_campaign", s.utmCampaign],
    ["utm_content", s.utmContent],
    ["utm_term", s.utmTerm],
    ["Submitted", s.submittedAt],
    ["Submission ID", s.id],
  ];
  return { fields, meta: meta.filter((e): e is [string, string] => Boolean(e[1])) };
}

/** Flat record for column mappings and templates: form fields plus submission metadata. */
export function flatten(s: Submission): Record<string, string | undefined> {
  return {
    ...s.fields,
    formType: s.formType,
    formSubject: s.formSubject,
    sourceUrl: s.sourceUrl,
    referrer: s.referrer,
    utmSource: s.utmSource,
    utmMedium: s.utmMedium,
    utmCampaign: s.utmCampaign,
    utmContent: s.utmContent,
    utmTerm: s.utmTerm,
    submittedAt: s.submittedAt,
  };
}

export const escapeHtml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Short, single-line error text for logs (API errors can echo the submission back). */
export const brief = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").slice(0, 300);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type HttpReply = { status: number; ok: boolean; text: string; headers: Headers | null };

/** fetch with a timeout. Network errors and timeouts come back as status 0 instead of throwing. */
export async function request(url: string, init: RequestInit, timeoutMs = 8000): Promise<HttpReply> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    return { status: res.status, ok: res.ok, text: await res.text().catch(() => ""), headers: res.headers };
  } catch (error) {
    return { status: 0, ok: false, text: brief(error), headers: null };
  }
}

/** Retry-After (seconds or an HTTP date) in ms; `fallbackMs` when absent or unreadable. */
export function retryAfterMs(reply: HttpReply, fallbackMs: number): number {
  const raw = reply.headers?.get("retry-after");
  if (!raw) return fallbackMs;
  const secs = Number(raw);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const at = Date.parse(raw);
  return Number.isNaN(at) ? fallbackMs : Math.max(0, at - Date.now());
}

/** Each attempt says "done" or "retry after N ms". Gives up after `attempts`, or when the wait is
 *  longer than `maxWaitMs` (a serverless function should not sleep for long), returning the last value. */
export async function withRetries<T>(
  attempt: (n: number) => Promise<{ value: T; retryInMs?: number | undefined }>,
  attempts = 3,
  maxWaitMs = 4000,
): Promise<T> {
  let n = 0;
  for (;;) {
    const { value, retryInMs } = await attempt(n);
    n += 1;
    if (retryInMs === undefined || n >= attempts || retryInMs > maxWaitMs) return value;
    await sleep(retryInMs);
  }
}

/** Default backoff: 0.5 s, 1 s, 2 s … */
export const backoff = (n: number) => 500 * 2 ** n;

export const isRetryableStatus = (status: number) => status === 0 || status === 429 || status >= 500;

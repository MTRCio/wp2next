/**
 * apps/web/src/app/api/contact/route.ts — every form on {DOMAIN} POSTs here (replaces CoBlocks /
 * Gravity Forms / CF7 / … from WordPress). Delivery happens in @/lib/forms (references/forms/).
 *
 * The route validates, checks the `_trap` honeypot, builds a normalized Submission and calls
 * submitForm(). Response: 200 {success, delivery} or an error. `delivery` lists each destination's
 * status (created | skipped | failed), never error details.
 *
 * Browser contract (the shared <ContactForm>):
 *   - Create `submissionId` (crypto.randomUUID()) when the form mounts; send the SAME id on a retry
 *     and make a new one only after a success. It is the idempotency key (no duplicate emails).
 *   - Send `consent: { analytics, marketing }` from the consent banner and the opt-in checkbox
 *     (never pre-ticked). With analytics consent off, the HubSpot cookie and the IP are not used.
 *   - Fire the lead event (track("generate_lead", …)) only after a 200.
 *
 * Recipients, from-address and subjects are not in code: FORMS_TO / FORMS_FROM env (resend) or the
 * webhook target; the WP values are recorded in CLAUDE.md → Forms. Add Turnstile here if the site
 * chose it. Test with one real submission per form type before launch.
 */
import { NextResponse } from "next/server";
import { submitForm, type Submission } from "@/lib/forms";

const SOURCE_DOMAIN = process.env.FORMS_SOURCE ?? "{DOMAIN}";

// One entry per WP form type. Keep required fields identical to the WP form config.
const FORM_TYPES: Record<string, { required: (keyof Payload)[] }> = {
  contact: { required: ["firstName", "lastName", "email", "message"] },
  // quote: { required: ["firstName", "lastName", "email", "phone"] },
  // newsletter: { required: ["email"] },
};

// Extra per-form fields passed through into `fields` (strings only, length-capped).
// Add the WP form's own select/radio names here (e.g. a location or department picker).
const EXTRA_FIELDS = ["subject", "service", "topic", "company"] as const;

type Payload = {
  formType?: string;
  submissionId?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  message?: string;
  /** Per-page subject from the contactFormBlock (keeps each WP form distinguishable). */
  subject?: string;
  service?: string;
  topic?: string;
  company?: string;
  sourceUrl?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  consent?: { analytics?: boolean; marketing?: boolean };
  _trap?: string;
};

const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.trim().slice(0, max) || undefined : undefined);

/** Reads one cookie from the request (the hubspotutk visitor token for the HubSpot adapter). */
const cookie = (request: Request, name: string) => {
  const m = (request.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  if (!m) return undefined;
  try {
    return decodeURIComponent(m[1] ?? "").slice(0, 200) || undefined;
  } catch {
    return undefined;
  }
};

export async function POST(request: Request) {
  let body: Payload;
  try {
    body = (await request.json()) as Payload;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  // Honeypot: a filled trap looks like a success to the bot but is never delivered.
  if (str(body._trap, 200)) return NextResponse.json({ success: true });

  const formType = str(body.formType, 40) ?? "contact";
  const config = FORM_TYPES[formType];
  if (!config) return NextResponse.json({ error: "Unknown form." }, { status: 422 });

  const missing = config.required.filter((k) => !str(body[k]));
  if (missing.length) {
    return NextResponse.json({ error: "Please complete the required fields.", missing }, { status: 422 });
  }
  const email = str(body.email, 320);
  if (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Please enter a valid email address.", missing: ["email"] }, { status: 422 });
  }

  const fields: Record<string, string | undefined> = {
    firstName: str(body.firstName, 200),
    lastName: str(body.lastName, 200),
    email,
    phone: str(body.phone, 50),
    message: str(body.message),
  };
  for (const k of EXTRA_FIELDS) fields[k] = str(body[k], 300);

  // HubSpot visit attribution only with analytics consent: the cookie exists only after consent, and
  // an explicit `analytics: false` (consent withdrawn) drops it.
  const analyticsOk = body.consent?.analytics !== false;
  const hutk = analyticsOk ? cookie(request, "hubspotutk") : undefined;
  const ip = hutk ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() : undefined;
  const id = /^[A-Za-z0-9-]{8,64}$/.test(body.submissionId ?? "") ? (body.submissionId as string) : crypto.randomUUID();

  const submission: Submission = {
    id,
    formType,
    formSubject: fields.subject || formType,
    source: SOURCE_DOMAIN,
    sourceUrl: str(body.sourceUrl, 2000),
    referrer: str(body.referrer, 2000),
    utmSource: str(body.utmSource, 200),
    utmMedium: str(body.utmMedium, 200),
    utmCampaign: str(body.utmCampaign, 200),
    utmContent: str(body.utmContent, 200),
    utmTerm: str(body.utmTerm, 200),
    hutk,
    ipAddress: ip || undefined,
    marketingConsent: body.consent?.marketing === true,
    fields,
    submittedAt: new Date().toISOString(),
  };

  const outcome = await submitForm(submission);
  if (outcome.configError) {
    console.error("Form config error:", outcome.configError);
    return NextResponse.json({ error: "Submission failed." }, { status: 500 });
  }
  if (!outcome.ok) {
    return NextResponse.json({ error: "Submission failed. Please try again.", delivery: outcome.delivery }, { status: 502 });
  }
  return NextResponse.json({ success: true, delivery: outcome.delivery });
}

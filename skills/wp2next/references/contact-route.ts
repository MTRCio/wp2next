/**
 * MOVED (wp2next 2.0): the contact route and the forms adapters are now a folder.
 *
 *   references/forms/route.ts    → apps/web/src/app/api/contact/route.ts
 *   references/forms/index.ts    → apps/web/src/lib/forms/index.ts   (delivery rule, destination order)
 *   references/forms/shared.ts   → apps/web/src/lib/forms/shared.ts  (types, retry helpers)
 *   references/forms/config.ts   → apps/web/src/lib/forms/config.ts  (generated: config.py forms-config)
 *   references/forms/resend.ts   → apps/web/src/lib/forms/resend.ts  (default; the email safety net)
 *   references/forms/hubspot.ts  → apps/web/src/lib/forms/hubspot.ts
 *   references/forms/monday.ts   → apps/web/src/lib/forms/monday.ts
 *   references/forms/webhook.ts  → apps/web/src/lib/forms/webhook.ts
 *
 * Guide: references/forms.md. Human setup guide: docs/guides/forms-and-crm.md.
 * Projects built with 1.x have a single apps/web/src/lib/forms.ts; `wp2next upgrade` replaces it.
 */
export {};

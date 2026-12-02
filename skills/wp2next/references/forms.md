# Forms delivery (agent reference)

Every form on the new site posts to one route, `/api/contact`, which hands a normalized submission to
one or more **destinations**. Human setup guide (accounts, DNS, keys, finding IDs):
`docs/guides/forms-and-crm.md`. Code: `references/forms/` (the old `references/contact-route.ts` is a pointer).

## Destinations and the delivery rule

| Destination | Kind | What it does | Secret env (via `scripts/secrets.py`) | Public IDs (`wp2next.json`) |
|---|---|---|---|---|
| `resend` (default) | safety net | Emails the whole submission to `FORMS_TO`, reply-to = the visitor | `RESEND_API_KEY` | none (`FORMS_FROM`, `FORMS_TO` are env) |
| `webhook` | safety net | POSTs the submission as JSON (Zapier, Make, n8n, an API) | `FORMS_WEBHOOK_URL`, `FORMS_WEBHOOK_TOKEN` (optional) | none |
| `hubspot` | CRM | Form submission (marketing contact) or CRM upsert (non-marketing) | `HUBSPOT_SK` | `forms.hubspot.forms` |
| `monday` | CRM | Item on a board + an update holding every field | `MONDAY_API_TOKEN` | `forms.monday.boards` |

`forms.destinations` is an ordered list; default `["resend"]`, typical `["resend","hubspot"]` or
`["resend","monday"]`. Rule (implemented in `forms/index.ts`):

1. Safety nets run first. All of them must succeed, or the visitor gets a 502 and can retry. CRMs are
   then not called, so a retry makes no CRM duplicates.
2. CRMs run next, in parallel. When a safety net delivered the lead, a CRM that is skipped or fails is
   logged and reported in the response (`delivery: {"hubspot": "failed"}`), but the visitor sees
   success. Nothing is lost: the email has every field.
   Within one request, the adapters never resend a CRM *create* (monday `create_item` /
   `create_update`, HubSpot Forms API submit) after a timeout or network error, because the first
   call may already have created the record; they retry only rate limits (429) and 5xx replies with
   an explicit error body. The HubSpot CRM upsert is keyed by email, so it is always retried. Residual
   risk: a 5xx that arrives after the record was created can still leave a duplicate, and a timed-out
   create shows as `failed` in the log even if the record exists (the email has every field either way).
3. No safety net (CRM only): every CRM must succeed, else 502. `validate` and `doctor` warn; recommend
   adding `resend` first.

Each adapter returns `created | skipped(reason) | failed(error)` and never throws. Retries happen
inside the adapter (short waits only, serverless): 429 and 5xx with backoff and `Retry-After`; HubSpot
429 with `policyName: "DAILY"` is not retried (the day's budget is gone); monday.com waits
`retry_in_seconds`. The browser's `submissionId` is the idempotency key (Resend `Idempotency-Key`
header, webhook `Idempotency-Key` / `X-Submission-Id`).

`forms.provider` (one value) is the pre-2.0 key. `config.py` migrates it to `forms.destinations`;
the route still reads env `FORMS_PROVIDER` when `FORMS_DESTINATIONS` is not set.

## Files (copy in phase 3)

| Reference | Project file | Placeholders |
|---|---|---|
| `forms/route.ts` | `apps/web/src/app/api/contact/route.ts` | `{DOMAIN}`; `FORM_TYPES` (one entry per WP form, same required fields); `EXTRA_FIELDS` |
| `forms/index.ts` | `apps/web/src/lib/forms/index.ts` | none |
| `forms/shared.ts` | `apps/web/src/lib/forms/shared.ts` | none |
| `forms/config.ts` | `apps/web/src/lib/forms/config.ts` | generated, never edited by hand (below) |
| `forms/resend.ts` | `apps/web/src/lib/forms/resend.ts` | `{DISPLAY_NAME}` (email subject prefix) |
| `forms/hubspot.ts` | `apps/web/src/lib/forms/hubspot.ts` | `HUBSPOT_FIELDS` when the form has extra fields |
| `forms/monday.ts` | `apps/web/src/lib/forms/monday.ts` | none |
| `forms/webhook.ts` | `apps/web/src/lib/forms/webhook.ts` | none |

A site that never uses `hubspot`, `monday` or `webhook` may delete that file and its line in
`ADAPTERS` (`index.ts`). Keep `resend.ts` unless the user explicitly chose webhook-only delivery.

Generate the IDs file from `wp2next.json` and keep it in sync (checkpoints run the check):

```bash
$PY "$SKILL/scripts/config.py" forms-config --project --out apps/web/src/lib/forms/config.ts
$PY "$SKILL/scripts/config.py" forms-config --project --check apps/web/src/lib/forms/config.ts
```

## Env

| Name | Secret? | Store | Vercel env | Notes |
|---|---|---|---|---|
| `FORMS_DESTINATIONS` | no | optional | optional | Overrides `forms.destinations` per environment. Set `resend` on **Preview** so test submissions stay out of the CRM |
| `FORMS_SOURCE` | no | yes | yes | `{DOMAIN}`; shown in emails and webhook payloads |
| `RESEND_API_KEY` | **yes** | yes | yes | Sending-only key, restricted to the client's sending domain |
| `FORMS_FROM` | no | yes | yes | `"<Display name> Forms <forms@send.<domain>>"`: a verified (sub)domain in the client's Resend account. Never the visitor's address |
| `FORMS_TO` | no (personal data) | yes | yes | Comma list from `forms.recipients`, max 50 |
| `HUBSPOT_SK` | **yes** | yes | yes | Service key (scopes `forms`, `crm.objects.contacts.write`; `.read` optional), or an existing legacy private-app token. The portal ID is read from it at run time |
| `HUBSPOT_FORMS_HOST` | no | — | only if needed | Default `api.hsforms.com`. Whether EU accounts need another host is UNVERIFIED |
| `MONDAY_API_TOKEN` | **yes** | yes | yes | Token of a monday.com user the client owns |
| `MONDAY_API_VERSION` | no | — | only to change it | Default `2026-10` (pinned in `monday.ts`) |
| `FORMS_WEBHOOK_URL` | **yes** | yes | yes | Anyone with the URL can post leads |
| `FORMS_WEBHOOK_TOKEN` | **yes** | yes | yes | Optional bearer token |

Store everything with `secrets.py put <NAME>` (hidden prompt; the user types the value, never in
chat), then `secrets.py push-vercel <NAMES…>`. Form GUIDs and board/group/column ids are public and
live in `wp2next.json`, not in env. Older projects used `HUBSPOT_PORTAL_ID` / `HUBSPOT_FORM_GUID[_<TYPE>]`
env vars; 2.0 reads neither (the portal comes from the key, GUIDs from `forms.hubspot.forms`).

## Browser contract (`<ContactForm>`)

- Create `submissionId = crypto.randomUUID()` when the form mounts; reuse it on a retry; make a new one
  only after a 200.
- Post `formType`, the fields, `subject` (per-page subject from the contactFormBlock), `sourceUrl`,
  `referrer`, `utm*`, the empty `_trap` honeypot, and `consent: { analytics, marketing }`:
  `analytics` from the consent banner (CMP) state, `marketing` from an opt-in checkbox that is never
  pre-ticked (only when the form has one).
- On 200 call `track("generate_lead", …)` (references/analytics.md). On 422 show field errors; on
  502/500 show a retry message and keep the typed values.
- The route reads the `hubspotutk` cookie only when `consent.analytics` is not `false`, and passes the
  visitor IP to HubSpot only together with it. The cookie exists only after consent anyway; when it is
  missing the lead still arrives, without visit attribution.

## Per-phase hooks (migrate)

- **Phase 1 inventory:** list every WP form (plugin, fields, required fields, recipients, subjects,
  confirmation text, spam protection) into `forms.recipients` and CLAUDE.md → Forms. Note CRM plugins:
  HubSpot (`leadin` plugin, `js.hs-scripts.com`), monday.com integrations (usually Zapier/Make: ask).
- **Phase 3 scaffold:** copy the files above, fill placeholders, generate `config.ts` (the code passes
  lint, typecheck and build on the empty scaffold).
- **Phase 7 accounts:** Resend domain verified on the **client's** Resend account (not the Vercel
  Marketplace integration, which ties the account to the Vercel team that installs it); keys stored with
  `secrets.py put`. HubSpot: decide `mode` per form type (interview M5b) and collect GUIDs
  (`forms.hubspot.forms`). monday.com: read board, group and column ids and write `forms.monday.boards`.
  Commands in `docs/guides/forms-and-crm.md`.
- **Phase 8 build:** wire `<ContactForm>`; regenerate `config.ts` after each destination is set up.
- **Phase 9/12 tests:** see Testing. **Phase 11:** `push-vercel` the names above;
  `FORMS_DESTINATIONS=resend` on Preview when a CRM is configured. **Handoff:** `references/commands/handoff.md`.

## HubSpot details

- **Credential:** service key (Development → Keys → Service keys; created by a super admin or a user
  with "Developer tools access"). Legacy private apps can no longer be created (since 2026-10-26),
  but existing tokens still work and are read the same way. Service keys are in public beta (checked 2026-12).
- **Portal ID from the key** (never configured separately: the submit endpoint is unauthenticated, so a
  wrong portal ID would quietly send leads to another account): `GET /account-info/2026-09/details`,
  then `/account-info/v3/details`, then legacy `POST /oauth/v2/private-apps/get/access-token-info`
  (`hubId`). Cached per server instance.
- **`mode: "form"`** (a GUID string, or `{guid}`): `POST https://api.hsforms.com/submissions/v3/integration/submit/{portal}/{guid}`
  with `fields` (`objectTypeId "0-1"`), `context {pageUri, pageName, hutk?, ipAddress?}`,
  `submittedAt`, and `legalConsentOptions` when `consent.processText` is set. Creates or updates a
  **marketing** contact (counts toward marketing-contact billing) with attribution. Use for newsletters
  always, and for contact forms when HubSpot runs the client's marketing. Turn reCAPTCHA **off** on the
  HubSpot form (`FORM_HAS_RECAPTCHA_ENABLED` otherwise); spam protection is the route's honeypot/Turnstile.
  The authenticated `secure/submit` endpoint is not used: whether it accepts service keys is UNVERIFIED.
- **`mode: "crm"`**: `POST /crm/objects/2026-09/contacts/batch/upsert` (`idProperty: "email"`), falling
  back to `/crm/v3/…` on 404. Creates a **non-marketing** contact; no visit attribution, no consent
  record. Use when the client wants leads in the CRM without marketing-contact billing.
- **Fields:** `HUBSPOT_FIELDS` maps our names to HubSpot property names. Only mapped, non-empty fields
  are sent; create custom properties (and add them to the HubSpot form) before mapping them.
- **Consent text** must match the site checkbox wording word for word (`compliance` checks it).
- Limits (service keys follow privately distributed apps): Free/Starter 100 requests per 10 s and 250k
  per day (checked 2026-12; [usage guidelines](https://developers.hubspot.com/docs/developer-tooling/platform/usage-guidelines.md)).

## monday.com details

- `POST https://api.monday.com/v2`, header `Authorization: <token>` (no "Bearer"), `API-Version: 2026-10`.
- `create_item(board_id, group_id, item_name, column_values: <JSON string>, create_labels_if_missing: true)`,
  then `create_update(item_id, body)` with every field, page, referrer and UTM values (HTML-escaped).
  A failed update is logged; the item still counts.
- Column value shapes (keys are column **ids**): email `{email,text}`, phone `{phone: digits,
  countryShortName}` (`forms.monday.defaultCountry`), long_text `{text}` (max 2,000 characters; the full
  text is in the update), status `{label}`, dropdown `{labels:[…]}`, link `{url,text}`, date
  `{date: YYYY-MM-DD}`, numbers `"42"`, text = plain string.
- Group choice: `groups[<topic>]` (the field named by `topicField`, default `topic`), else `groups["*"]`,
  else **skipped**. Never write to a board's top group: it is often a curated list.
- `create_labels_if_missing` needs permission to change the board; without it, unknown status or
  dropdown labels are rejected. Use labels that already exist.
- Token belongs to one user: if that user is deactivated, delivery stops. Use a dedicated member the
  client owns, with access to the leads board only.

## Testing

1. Local: `$S run -- pnpm --filter @{code}/web dev`, then submit each form type
   once. With `resend`, set `FORMS_TO` to `delivered@resend.dev` for automated runs (test sends count <!-- scrub-check: allow (Resend public test addresses) -->
   against the Resend quota; `onboarding@resend.dev` as sender only reaches the account owner). <!-- scrub-check: allow (Resend public test addresses) -->
2. Check the JSON response `delivery` for every destination: `created`. `skipped` means a missing
   `forms.hubspot.forms` / `forms.monday.boards` entry for that form type; `failed` details are in the
   server log (never sent to the browser).
3. Before launch (phase 12): one real submission per form type on the production build, received by
   the client's recipients, visible in HubSpot (contact + form submission, or contact only in `crm`
   mode) and in the right monday.com group. Then delete the test contact/item.
4. `forms-config --check` passes; `doctor` shows every needed key `present`.

## Upgrading a 1.x project

1.x copied one `apps/web/src/lib/forms.ts` with `FORMS_PROVIDER` (`webhook`/`resend`/`hubspot`, or a
comma list). `upgrade` replaces it with the folder above, runs `config.py validate --project` (migrates
`forms.provider` to `forms.destinations`), moves `HUBSPOT_FORM_GUID[_<TYPE>]` values into
`forms.hubspot.forms`, stores `HUBSPOT_SK` (a service key replaces the unauthenticated-only setup),
generates `config.ts`, and removes `HUBSPOT_PORTAL_ID` / `HUBSPOT_FORM_GUID*` from Vercel env after a
successful test submission. The route still accepts `FORMS_PROVIDER`, so nothing breaks in between.

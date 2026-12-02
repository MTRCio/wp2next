/**
 * apps/web/src/lib/forms/config.ts — GENERATED from wp2next.json `forms`; do not edit by hand.
 *
 *   $PY "$SKILL/scripts/config.py" forms-config --project --out apps/web/src/lib/forms/config.ts
 *   $PY "$SKILL/scripts/config.py" forms-config --project --check apps/web/src/lib/forms/config.ts
 *
 * Only public IDs live here (HubSpot form GUIDs, monday board/group/column ids). Keys and tokens are
 * env vars (references/forms.md). Env FORMS_DESTINATIONS overrides `destinations` per environment,
 * e.g. "resend" in Preview so test submissions stay out of the CRM.
 */
import type { FormsConfig } from "./shared";

export const FORMS_CONFIG: FormsConfig = {
  "destinations": [
    "resend"
  ],
  "hubspot": {
    "forms": {}
  },
  "monday": {
    "boards": {},
    "defaultCountry": "US"
  }
};

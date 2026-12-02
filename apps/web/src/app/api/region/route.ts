import { consentRequired } from "@/lib/analytics";

// Does this visitor get the consent banner? The pages stay static; the banner asks this endpoint
// once per page load (only when no choice is stored and no GPC signal is set). Vercel's edge sets
// x-vercel-ip-country from the IP address; the IP and the country are not stored here.
// Answers only a yes/no, never the country. Unknown country (local runs) = consent required.
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const required = consentRequired(request.headers.get("x-vercel-ip-country"));
  return Response.json(
    { consentRequired: required },
    { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } },
  );
}

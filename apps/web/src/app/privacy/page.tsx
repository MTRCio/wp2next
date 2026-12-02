import { LegalPage, legalMetadata } from "@/components/docs/LegalPage";

// content/legal/privacy.md, rendered at build time.
export const dynamic = "force-static";

export const metadata = legalMetadata("/privacy/");

export default function Page() {
  return <LegalPage route="/privacy/" />;
}

import { LegalPage, legalMetadata } from "@/components/docs/LegalPage";

// content/legal/accessibility.md, rendered at build time.
export const dynamic = "force-static";

export const metadata = legalMetadata("/accessibility/");

export default function Page() {
  return <LegalPage route="/accessibility/" />;
}

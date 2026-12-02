import { LegalPage, legalMetadata } from "@/components/docs/LegalPage";

// content/legal/terms.md, rendered at build time.
export const dynamic = "force-static";

export const metadata = legalMetadata("/terms/");

export default function Page() {
  return <LegalPage route="/terms/" />;
}

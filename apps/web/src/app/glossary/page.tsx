import { DocRoute, docMetadata } from "@/components/docs/DocRoute";
import { DocFilter } from "@/components/docs/Filter";

// docs/glossary.md, rendered at build time.
export const dynamic = "force-static";

export const metadata = docMetadata("/glossary/");

export default function Page() {
  return (
    <>
      <DocRoute route="/glossary/" />
      {/* Placed under the title by the component; without JavaScript every term stays shown. */}
      <DocFilter label="Filter terms" noun={["term", "terms"]} matchAliases />
    </>
  );
}

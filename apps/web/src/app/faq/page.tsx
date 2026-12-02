import { DocRoute, docMetadata } from "@/components/docs/DocRoute";
import { DocFilter } from "@/components/docs/Filter";

// docs/faq.md, rendered at build time.
export const dynamic = "force-static";

export const metadata = docMetadata("/faq/");

export default function Page() {
  return (
    <>
      <DocRoute route="/faq/" />
      {/* Placed under the title by the component; without JavaScript every question stays shown. */}
      <DocFilter label="Filter questions" noun={["question", "questions"]} indexSelector='nav[aria-label="Questions"]' />
    </>
  );
}

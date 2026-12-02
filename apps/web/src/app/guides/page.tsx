import type { Metadata } from "next";
import { DocRoute, docMetadata } from "@/components/docs/DocRoute";
import { RUN_TITLE } from "@/components/docs/DocTemplate";

// The Run migrations landing (the header's "Run migrations" link): a short overview of the quick
// start, commands, reference and guides, built from the docs at build time. docs/guides/README.md
// still supplies the description and the guide groups.
export const dynamic = "force-static";

const base = docMetadata("/guides/");
export const metadata: Metadata = { ...base, title: RUN_TITLE, openGraph: { ...base.openGraph, title: RUN_TITLE } };

export default function Page() {
  return <DocRoute route="/guides/" />;
}

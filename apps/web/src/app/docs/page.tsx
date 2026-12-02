import { DocRoute, docMetadata } from "@/components/docs/DocRoute";

// docs/README.md, rendered at build time.
export const dynamic = "force-static";

export const metadata = docMetadata("/docs/");

export default function Page() {
  return <DocRoute route="/docs/" />;
}

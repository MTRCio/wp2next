import { DocRoute, docMetadata } from "@/components/docs/DocRoute";

// docs/reference/README.md, rendered at build time.
export const dynamic = "force-static";

export const metadata = docMetadata("/reference/");

export default function Page() {
  return <DocRoute route="/reference/" />;
}

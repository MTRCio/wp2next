import { notFound } from "next/navigation";
import { docMetadata } from "@/components/docs/DocRoute";
import { StartIndex } from "@/components/docs/StartIndex";
import { getDoc } from "@/lib/docs";

// docs/start/README.md, rendered at build time, with "Your progress" and "On this page".
export const dynamic = "force-static";

export const metadata = docMetadata("/start/");

export default function Page() {
  const page = getDoc("/start/");
  if (!page) notFound();
  return <StartIndex page={page} />;
}

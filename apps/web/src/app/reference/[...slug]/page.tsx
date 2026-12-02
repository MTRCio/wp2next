import type { Metadata } from "next";
import { DocRoute, docMetadata } from "@/components/docs/DocRoute";
import { routeFor, slugParams } from "@/lib/docs";

// docs/reference/**/*.md, rendered at build time. Only the files that exist become pages.
export const dynamicParams = false;

export function generateStaticParams() {
  return slugParams("reference");
}

export async function generateMetadata({ params }: PageProps<"/reference/[...slug]">): Promise<Metadata> {
  const { slug } = await params;
  return docMetadata(routeFor("reference", slug));
}

export default async function Page({ params }: PageProps<"/reference/[...slug]">) {
  const { slug } = await params;
  return <DocRoute route={routeFor("reference", slug)} />;
}

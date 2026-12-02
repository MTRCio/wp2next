import type { Metadata } from "next";
import { DocRoute, docMetadata } from "@/components/docs/DocRoute";
import { routeFor, slugParams } from "@/lib/docs";

// docs/guides/**/*.md, rendered at build time. Only the files that exist become pages.
export const dynamicParams = false;

export function generateStaticParams() {
  return slugParams("guides");
}

export async function generateMetadata({ params }: PageProps<"/guides/[...slug]">): Promise<Metadata> {
  const { slug } = await params;
  return docMetadata(routeFor("guides", slug));
}

export default async function Page({ params }: PageProps<"/guides/[...slug]">) {
  const { slug } = await params;
  return <DocRoute route={routeFor("guides", slug)} />;
}

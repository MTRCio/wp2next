import type { Metadata } from "next";
import { DocRoute, docMetadata } from "@/components/docs/DocRoute";
import { routeFor, slugParams } from "@/lib/docs";

// docs/start/**/*.md, rendered at build time. Only the files that exist become pages.
export const dynamicParams = false;

export function generateStaticParams() {
  return slugParams("start");
}

export async function generateMetadata({ params }: PageProps<"/start/[...slug]">): Promise<Metadata> {
  const { slug } = await params;
  return docMetadata(routeFor("start", slug));
}

export default async function Page({ params }: PageProps<"/start/[...slug]">) {
  const { slug } = await params;
  return <DocRoute route={routeFor("start", slug)} />;
}

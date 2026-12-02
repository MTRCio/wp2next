import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDoc } from "@/lib/docs";
import { sharedOpenGraph } from "@/lib/seo";
import { GlossaryPage, MovePage, PlainPage, RunPage } from "./DocTemplate";

/** Metadata for a doc route: title from the H1, description from the first paragraph. */
export function docMetadata(route: string): Metadata {
  const page = getDoc(route);
  if (!page) return {};
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: route },
    openGraph: { ...sharedOpenGraph, title: page.title, description: page.description, url: route },
  };
}

/** Render the doc at `route` with its track's template (404 if there is none). */
export function DocRoute({ route }: { route: string }) {
  const page = getDoc(route);
  if (!page) notFound();
  if (page.track === "move") return <MovePage page={page} />;
  if (page.track === "run") return <RunPage page={page} />;
  if (page.route === "/glossary/") return <GlossaryPage page={page} />;
  return <PlainPage page={page} />;
}

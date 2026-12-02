import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routeEnabled } from "@/lib/site";

// The ROUTE folder is src/app/components/; the shared components it shows live in src/components/.
export const metadata: Metadata = {
  title: "Component library",
  robots: { index: false, follow: false, nocache: true },
};

export default function ComponentsLayout({ children }: LayoutProps<"/components">) {
  if (!routeEnabled("components")) notFound();
  return children;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routeEnabled } from "@/lib/site";

// Never indexed, whatever NEXT_PUBLIC_SITE_INDEXABLE says. next.config.ts adds the same rule as
// an X-Robots-Tag header, which also covers the files under /brand/files/.
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
};

export default function BrandRootLayout({ children }: LayoutProps<"/brand">) {
  if (!routeEnabled("brand")) notFound();
  return children;
}

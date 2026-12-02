import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideShell } from "@/components/brand/GuideShell";
import { brands, getBrand } from "@/lib/brand";
import { routeEnabled } from "@/lib/site";

export const dynamicParams = false; // unknown slugs 404
export function generateStaticParams() {
  // Switched off: build nothing, so every /brand/{slug}/ is a 404.
  return routeEnabled("brand") ? brands.map((b) => ({ brand: b.slug })) : [];
}

export async function generateMetadata({ params }: LayoutProps<"/brand/[brand]">): Promise<Metadata> {
  const b = getBrand((await params).brand);
  if (!b) return {};
  return { title: { template: `%s · ${b.name} brand guide`, default: `${b.name} brand guide` } };
}

export default async function BrandGuideLayout({ children, params }: LayoutProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!routeEnabled("brand") || !b) notFound();
  return <GuideShell brand={b}>{children}</GuideShell>;
}

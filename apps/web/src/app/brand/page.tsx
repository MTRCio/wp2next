import { notFound, redirect } from "next/navigation";
import { defaultBrand } from "@/lib/brand";
import { routeEnabled } from "@/lib/site";

export default function BrandIndex() {
  if (!routeEnabled("brand")) notFound(); // checked here too: a page renders alongside its layout
  redirect(`/brand/${defaultBrand.slug}/`);
}

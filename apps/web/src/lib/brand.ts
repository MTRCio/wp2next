// Typed guide model. The JSON in packages/brand is the source; this file only adds what pages need.
import wp2next from "@wp2next/brand/brands/wp2next.json";

export type BrandColor = { key: string; name: string; role: string; hex: string; rgb: number[]; cmyk?: number[] | null; pantone?: string; notes?: string[] };
export type BrandType = { name: string; role: string; license: "unconfirmed" | "confirmed" | "open-source" | "system"; source?: string; fallback?: string; notes?: string[] };
export type BrandMark = { key: string; name: string; role: string; inks: string[]; use: string; secondLine?: string; minSize?: { px?: number; in?: number }; clearSpace?: string; status?: "current" | "proposed"; notes?: string[] };
export type Brand = {
  slug: string;
  name: string;
  short?: string;
  relation?: string;
  default?: boolean;
  tokenPrefix: string;
  edition: { version: string; date: string; status: "proposed" | "approved" | "released" };
  colors: BrandColor[];
  type: BrandType[];
  marks: BrandMark[];
  retired?: { key: string; name: string; reason: string; date?: string }[];
  signOff?: { item: string; kind: string; detail?: string; status: "open" | "approved" | "declined" | "withdrawn" }[];
};

export const brands = [wp2next] as Brand[];
export const defaultBrand = brands.find((b) => b.default) ?? [...brands].sort((a, b) => a.slug.localeCompare(b.slug))[0];
export const getBrand = (slug: string) => brands.find((b) => b.slug === slug);
export const brandColor = (b: Brand, key: string) => b.colors.find((c) => c.key === key);

/** Guide sub-pages, in rail order. "" is the overview. */
export const GUIDE_PAGES = [
  { path: "", title: "Overview" },
  { path: "logos", title: "Logos" },
  { path: "typography", title: "Typography" },
  { path: "color", title: "Color" },
  { path: "downloads", title: "Downloads" },
] as const;

/** Exported files, published to public/brand/files/ from packages/brand/logo/. */
export const markUrl = (b: Brand, m: BrandMark, ink: string) => `/brand/files/logo/${b.slug}-${m.key}-${ink}.svg`;

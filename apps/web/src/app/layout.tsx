import type { Metadata, Viewport } from "next";
import { Analytics } from "@/components/analytics/Analytics";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { OSProvider } from "@/components/ui/OSProvider";
import { SkipLink } from "@/components/ui/SkipLink";
import { ToolProvider } from "@/components/ui/ToolProvider";
import { brandColor, defaultBrand } from "@/lib/brand";
import { SITE_DESCRIPTION, sharedOpenGraph } from "@/lib/seo";
import { INDEXABLE, SITE_NAME, SITE_URL } from "@/lib/site";
import { publicSans, sourceCodePro } from "./fonts";
import "../styles/globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { template: `%s · ${SITE_NAME}`, default: SITE_NAME },
  description: SITE_DESCRIPTION,
  // Noindex until launch (NEXT_PUBLIC_SITE_INDEXABLE=true); next.config.ts sends the same as a header.
  robots: INDEXABLE ? undefined : { index: false, follow: false },
  openGraph: sharedOpenGraph,
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: brandColor(defaultBrand, "white")?.hex,
};

/** Every page renders its own <main id="main"> (the skip link's target). */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${publicSans.variable} ${sourceCodePro.variable}`}>
      <body>
        <SkipLink />
        {/* The analytics banner sits early in the tab order (after the skip link) while it is open. */}
        <Analytics />
        <ToolProvider>
          <OSProvider>
            <SiteHeader />
            {children}
            <SiteFooter />
          </OSProvider>
        </ToolProvider>
      </body>
    </html>
  );
}

"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { getConsent, getServerConsent, startConsent, subscribeConsent, track } from "@/lib/consent";
import { bannerLine, ConsentBanner } from "./ConsentBanner";

/** Step 1 of "Move my site"; its first view in a page session sends start_step. */
const STEP_ONE = "/start/1-pick-your-ai-tool/";

const gtmSnippet = (id: string) =>
  `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${id}');`;

/**
 * Runs the consent decision (src/lib/consent.ts), shows the banner, loads GTM once analytics is
 * granted (never before: no Google request at all until then), and pushes the site's events:
 * - github_click: any click on a github.com link, pushed from here rather than a GTM click trigger
 *   (the skill's import rules allow custom-event triggers only, and one code path is easier to test).
 * - start_step: the first view of step 1 in this page session (an in-memory flag, so nothing extra
 *   is stored in the browser; GA4's user count gives unique starters).
 * - copy_install_command: sent by CopyField (its `event` prop), on the home page's install command.
 * No GTM <noscript> iframe: without JavaScript there is no way to ask, so nothing loads.
 */
export function ConsentManager({ enabled, gtmId, ga4Id }: { enabled: boolean; gtmId: string; ga4Id: string }) {
  const c = useSyncExternalStore(subscribeConsent, getConsent, getServerConsent);
  const pathname = usePathname();
  const stepSent = useRef(false);
  const granted = c.status === "granted" && c.loadGtm;

  useEffect(() => startConsent(enabled, ga4Id), [enabled, ga4Id]);

  useEffect(() => {
    if (!granted || stepSent.current || pathname !== STEP_ONE) return;
    stepSent.current = true;
    track("start_step", { step: 1 });
  }, [granted, pathname]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      let url: URL;
      try {
        url = new URL(a.href);
      } catch {
        return;
      }
      if (url.hostname !== "github.com") return;
      track("github_click", {
        link_url: url.origin + url.pathname, // no query string or fragment
        link_location: a.closest("header") ? "header" : a.closest("footer") ? "footer" : "body",
      });
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  // Read aloud when the banner opens by itself (it never takes focus), and after each choice.
  const announce = c.open && !c.openedByUser ? `${bannerLine(c)} Choose Accept analytics or Reject.` : c.message;

  return (
    <>
      <ConsentBanner />
      <VisuallyHidden>
        <span role="status" aria-live="polite">
          {announce}
        </span>
      </VisuallyHidden>
      {enabled && c.loadGtm && (
        <Script id="gtm" strategy="afterInteractive">
          {gtmSnippet(gtmId)}
        </Script>
      )}
    </>
  );
}

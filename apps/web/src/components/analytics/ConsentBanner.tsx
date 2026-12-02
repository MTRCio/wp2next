"use client";

import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Link } from "@/components/ui/Link";
import { chooseConsent, closeConsentSettings, getConsent, getServerConsent, subscribeConsent, type ConsentSnapshot } from "@/lib/consent";
import styles from "./ConsentBanner.module.css";

/** Fixed states for /components (rendered in place, buttons do nothing). */
export type ConsentBannerForced = "first-visit" | "on" | "off" | "gpc";

export const PRIVACY_ANALYTICS_HREF = "/privacy/#3-tracking-services";

/** The one line of text, by state. Also what the live region reads when the banner opens by itself. */
export function bannerLine(c: Pick<ConsentSnapshot, "status" | "reason"> & { enabled?: boolean }): string {
  // Dev and preview builds: the buttons still store a choice, but nothing could load either way.
  if (c.enabled === false) return "This is a preview copy of the site without analytics: nothing from Google loads here, whatever you choose.";
  if (c.status === "granted") return "Analytics is on: Google Analytics cookies count visits and show which pages help.";
  if (c.status === "denied" && c.reason === "gpc") return "Analytics is off because your browser sends Global Privacy Control. Accept only if you want to turn it on.";
  if (c.status === "denied") return "Analytics is off. Accept to let Google Analytics cookies count visits and show which pages help.";
  return "May we use Google Analytics cookies to count visits and see which pages help? Nothing loads unless you accept.";
}

const FORCED: Record<ConsentBannerForced, Pick<ConsentSnapshot, "status" | "reason">> = {
  "first-visit": { status: "pending", reason: "region" },
  on: { status: "granted", reason: "user" },
  off: { status: "denied", reason: "user" },
  gpc: { status: "denied", reason: "gpc" },
};

/**
 * The analytics choice: a quiet bar fixed to the bottom of the viewport. Not a modal: no dimming,
 * no focus trap, and it never takes focus by itself (only when opened from Cookie settings, and
 * focus goes back there after). Two equal secondary buttons, so neither answer is pushed; the
 * page's orange stays on its own main action. Built in, not a third-party CMP (see
 * apps/web/analytics/README.md). `forced` renders a fixed state in place, for /components.
 */
export function ConsentBanner({ forced }: { forced?: ConsentBannerForced }) {
  const live = useSyncExternalStore(subscribeConsent, getConsent, getServerConsent);
  const ref = useRef<HTMLElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const open = forced ? true : live.open;
  const byUser = !forced && live.openedByUser;

  // Opened from Cookie settings: move focus to the banner, and back to the trigger when it closes.
  useEffect(() => {
    if (forced) return;
    if (open && byUser) {
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      ref.current?.focus();
    } else if (!open && returnTo.current) {
      returnTo.current.focus();
      returnTo.current = null;
    }
  }, [open, byUser, forced]);

  // Keep the page clear of the open bar: <html data-consent-bar> gets a bottom scroll-padding and
  // the body a bottom padding of the bar's measured height (src/styles/base.css), so a focused link
  // never scrolls in behind it (WCAG 2.4.11) and the end of the page can scroll out from under it.
  useEffect(() => {
    const el = ref.current;
    if (forced || !open || !el) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--consent-bar-height", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    measure();
    root.setAttribute("data-consent-bar", "");
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.removeAttribute("data-consent-bar");
      root.style.removeProperty("--consent-bar-height");
    };
  }, [open, forced]);

  if (!open) return null;
  const c = forced ? FORCED[forced] : live;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && byUser) {
      e.stopPropagation();
      closeConsentSettings();
    }
  };

  return (
    <section ref={ref} className={styles.banner} aria-label="Analytics choice" tabIndex={-1} onKeyDown={onKeyDown} data-forced={forced ? "" : undefined}>
      <div className={styles.inner}>
        <p className={styles.text}>
          {bannerLine(c)} <Link href={PRIVACY_ANALYTICS_HREF}>How we use analytics</Link>
        </p>
        <div className={styles.actions}>
          <Button variant="secondary" className={styles.choice} onClick={forced ? undefined : () => chooseConsent("granted")}>
            Accept analytics
          </Button>
          <Button variant="secondary" className={styles.choice} onClick={forced ? undefined : () => chooseConsent("denied")}>
            Reject
          </Button>
        </div>
      </div>
    </section>
  );
}

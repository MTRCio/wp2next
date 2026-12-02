"use client";

import { useSyncExternalStore } from "react";
import { getConsent, getServerConsent, subscribeConsent } from "@/lib/consent";

/** Fixed states for /components. */
export type GpcStatusForced = "honored" | "overridden";

/**
 * Shows, without the visitor asking, whether the browser's Global Privacy Control signal was
 * honored (California requires this since 2026-01-01; skills/wp2next/references/compliance-checklist.md,
 * section 2). Renders nothing when the browser sends no GPC. A plain paragraph: the footer's fine
 * print styles it. `forced` renders a fixed state, for /components.
 */
export function GpcStatus({ forced, className }: { forced?: GpcStatusForced; className?: string }) {
  const c = useSyncExternalStore(subscribeConsent, getConsent, getServerConsent);
  const state: GpcStatusForced | null = forced ?? (!c.gpc ? null : c.status === "granted" ? "overridden" : "honored");
  if (!state) return null;
  return (
    <p className={className}>
      {state === "honored"
        ? "Opt-out preference signal honored: your browser sends Global Privacy Control, so analytics is off."
        : "Global Privacy Control detected. Analytics is on because you turned it on in Cookie settings."}
    </p>
  );
}

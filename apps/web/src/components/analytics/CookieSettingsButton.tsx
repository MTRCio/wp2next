"use client";

import { Button } from "@/components/ui/Button";
import { openConsentSettings } from "@/lib/consent";

/**
 * "Cookie settings": reopens the analytics banner, showing the current choice, for every visitor
 * (also outside the consent regions, where it is the opt-out). A quiet Button; the footer styles it
 * like its links through className.
 */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <Button variant="quiet" className={className} onClick={openConsentSettings}>
      Cookie settings
    </Button>
  );
}

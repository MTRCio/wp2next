// The analytics choice in the browser: what the visitor chose, whether GTM may load, and track().
// Plain module state with a subscribe/getSnapshot pair for useSyncExternalStore (no React here).
// Wired up by src/components/analytics/ConsentManager.tsx; the rules are in apps/web/analytics/README.md.
//
// The decision on each page load:
//   1. A stored choice (localStorage, never a cookie) is followed. Exception: a stored "granted"
//      made while GPC was off yields to a GPC signal that is on now.
//   2. Else, GPC on (navigator.globalPrivacyControl === true): denied, no banner.
//   3. Else, ask /api/region: consent required (EU/EEA, UK, CH, or unknown) → banner, nothing loads;
//      not required → granted by default (not stored; the visitor can opt out in Cookie settings).
// Only an explicit button press is stored, so nothing is written for a visitor who never chooses.
//
// Consent Mode v2, basic form: GTM loads only once analytics is granted, right after
// gtag('consent','default',…) with ad_storage, ad_user_data and ad_personalization always denied
// (the site runs no ads). A later change is a gtag('consent','update',…).

export type Choice = "granted" | "denied";

export type ConsentSnapshot = {
  /** checking: deciding (or analytics is off in this build); pending: waiting on the banner. */
  status: "checking" | "pending" | Choice;
  /** Why the status is what it is. */
  reason: "stored" | "gpc" | "region" | "user" | null;
  /** The browser sends Global Privacy Control. */
  gpc: boolean;
  /** Analytics can load in this build (production). False in dev and previews: choices are stored, nothing loads. */
  enabled: boolean;
  /** The banner is showing. */
  open: boolean;
  /** Opened from Cookie settings (focus moves to it and returns after; Escape closes it). */
  openedByUser: boolean;
  /** GTM may load (the Script tag is rendered once this turns true and stays rendered). */
  loadGtm: boolean;
  /** Polite announcement after a choice. */
  message: string;
};

type Stored = { choice: Choice; version: number; date: string; gpc: boolean };

const KEY = "wp2next.analytics";
/** Bump to ask everyone again (for example when the policy's analytics section changes materially). */
const VERSION = 1;

const INITIAL: ConsentSnapshot = {
  status: "checking",
  reason: null,
  gpc: false,
  enabled: true,
  open: false,
  openedByUser: false,
  loadGtm: false,
  message: "",
};

let state: ConsentSnapshot = INITIAL;
let enabled = false;
let ga4Id = "";
let started = false;
let defaultSent = false;
const listeners = new Set<() => void>();

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

function set(patch: Partial<ConsentSnapshot>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function subscribeConsent(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getConsent = () => state;
export const getServerConsent = () => INITIAL;

function readStored(): Stored | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Stored>;
    if (s.version !== VERSION || (s.choice !== "granted" && s.choice !== "denied")) return null;
    return { choice: s.choice, version: s.version, date: String(s.date ?? ""), gpc: s.gpc === true };
  } catch {
    return null;
  }
}

function writeStored(choice: Choice, gpc: boolean) {
  const record: Stored = { choice, version: VERSION, date: new Date().toISOString().slice(0, 10), gpc };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    /* storage blocked: the choice lasts for this page view only */
  }
}

/** The standard gtag shim. GTM reads the Arguments object, not an array, so `arguments` it is. */
function gtag(..._args: unknown[]) {
  void _args;
  // eslint-disable-next-line prefer-rest-params
  (window.dataLayer ??= []).push(arguments);
}

function consentParams(choice: Choice) {
  return {
    analytics_storage: choice,
    // No ads on this site: these three stay denied whatever the visitor chooses.
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  };
}

/**
 * Remove the Google Analytics cookies (`_ga`, `_ga_<ID>`) on this host after a Reject. The Google tag
 * sets them with cookie_domain wp2next.mtrc.io (analytics/build-container.py), never on the shared
 * parent domain, so deleting them cannot touch MTRC's other sites. Both forms: with the host as the
 * domain (how GA writes them) and host-only.
 */
function clearGaCookies() {
  try {
    const host = window.location.hostname;
    for (const part of document.cookie.split(";")) {
      const name = part.split("=")[0].trim();
      if (name !== "_ga" && !name.startsWith("_ga_")) continue;
      document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${host}; SameSite=Lax`;
      document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
    }
  } catch {
    /* cookies blocked: nothing to remove */
  }
}

/** Apply a decision to Google's side: defaults then load, or an update to an already loaded GTM. */
function apply(choice: Choice) {
  if (!enabled) return;
  // Google's documented opt-out switch for a measurement ID: stops GA4 sending anything at once,
  // even though the loaded scripts stay in the page until a reload.
  (window as unknown as Record<string, unknown>)[`ga-disable-${ga4Id}`] = choice === "denied";
  if (choice === "denied") clearGaCookies();
  if (state.loadGtm) {
    gtag("consent", "update", consentParams(choice));
    return;
  }
  if (choice === "denied") return; // basic Consent Mode: nothing from Google before consent
  if (!defaultSent) {
    window.gtag ??= gtag;
    // Basic mode: the default already says granted, so an Accept sends no "update" (only a later
    // Reject does). wait_for_update is inert here; kept to match the skill's ConsentHead snippet.
    gtag("consent", "default", { ...consentParams(choice), wait_for_update: 500 });
    defaultSent = true;
  }
  set({ loadGtm: true });
}

function decide(status: Choice, reason: ConsentSnapshot["reason"]) {
  set({ status, reason, open: false });
  apply(status);
}

/**
 * Run the load-time decision once. `on` is false outside production: the banner then never opens
 * by itself and nothing loads, but Cookie settings still works (it just stores the choice).
 */
export function startConsent(on: boolean, ga4: string) {
  if (started || typeof window === "undefined") return;
  started = true;
  enabled = on;
  ga4Id = ga4;
  if (!on) set({ enabled: false });
  const gpc = navigator.globalPrivacyControl === true;
  const stored = readStored();
  if (stored && !(stored.choice === "granted" && gpc && !stored.gpc)) {
    set({ gpc });
    decide(stored.choice, "stored");
    return;
  }
  if (gpc) {
    set({ gpc });
    decide("denied", "gpc");
    return;
  }
  if (!on) return; // dev and previews: no region lookup, no banner
  fetch("/api/region/", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { consentRequired: true }))
    .catch(() => ({ consentRequired: true }))
    .then((body: { consentRequired?: unknown }) => {
      if (state.status !== "checking") return; // the visitor chose in the meantime
      if (body.consentRequired === false) decide("granted", "region");
      else set({ status: "pending", reason: "region", open: true, openedByUser: false });
    });
}

/** The visitor pressed Accept analytics or Reject. Stored, applied, announced. */
export function chooseConsent(choice: Choice) {
  writeStored(choice, state.gpc);
  set({
    message:
      choice === "granted"
        ? "Saved: analytics is on. You can change this under Cookie settings in the footer."
        : "Saved: analytics is off. You can change this under Cookie settings in the footer.",
  });
  decide(choice, "user");
}

/** Cookie settings (footer): show the banner with the current choice. */
export function openConsentSettings() {
  set({ open: true, openedByUser: true, message: "" });
}

/** Close a banner opened from Cookie settings without changing anything. */
export function closeConsentSettings() {
  if (state.openedByUser) set({ open: false });
}

type Params = Record<string, string | number | boolean>;

/** The site's events. Keep in sync with apps/web/analytics/build-container.py and README.md. */
export type AnalyticsEvent = "copy_install_command" | "github_click" | "start_step";

/**
 * Push a named event to the dataLayer for GTM. Dropped unless analytics is granted and GTM was
 * asked to load (before that, and after a later Reject, nothing is pushed). Never throws, never
 * carries a name, email or anything typed by the visitor.
 */
export function track(event: AnalyticsEvent, params: Params = {}) {
  if (typeof window === "undefined" || state.status !== "granted" || !state.loadGtm) return;
  try {
    (window.dataLayer ??= []).push({ event, ...params });
  } catch {
    /* analytics must never break the page */
  }
}

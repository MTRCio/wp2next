// The operating systems the docs switch between (docs/CONVENTIONS.md → `<!-- os -->` blocks:
// labels and order are fixed). Windows means PowerShell in Windows Terminal.

export const OSES = [
  { id: "macos", label: "macOS" },
  { id: "windows", label: "Windows" },
  { id: "linux", label: "Linux" },
] as const;

export type OsId = (typeof OSES)[number]["id"];
export type Os = (typeof OSES)[number];

export const isOsId = (value: unknown): value is OsId => OSES.some((o) => o.id === value);
export const osLabel = (id: OsId) => OSES.find((o) => o.id === id)?.label ?? id;

/** The bold labels a docs `<!-- os -->` block may use, in their fixed order, mapped to ids. */
export const OS_BLOCK_LABELS: Record<string, OsId> = {
  macOS: "macos",
  Windows: "windows",
  "Windows (PowerShell)": "windows",
  Linux: "linux",
};

type UAData = { platform?: string };

/**
 * Best guess at the reader's OS, from User-Agent Client Hints where the browser has them
 * (Chromium) and the user agent string otherwise. Only a suggestion: the reader can change it.
 * Phones and tablets (iOS, Android, ChromeOS) return null, since none of them run the steps.
 */
export function detectOs(nav: Pick<Navigator, "userAgent"> & { userAgentData?: UAData } = navigator): OsId | null {
  const hint = nav.userAgentData?.platform?.toLowerCase() ?? "";
  const ua = nav.userAgent.toLowerCase();
  if (hint) {
    if (hint === "windows") return "windows";
    if (hint === "macos") return "macos";
    if (hint === "linux") return "linux";
    return null;
  }
  if (/iphone|ipad|ipod|android|cros/.test(ua)) return null;
  if (ua.includes("windows")) return "windows";
  if (ua.includes("mac os x") || ua.includes("macintosh")) return "macos";
  if (ua.includes("linux") || ua.includes("x11")) return "linux";
  return null;
}

// Link text for outside sources (docs/CONVENTIONS.md → 6. Links). A link whose visible text is a
// bare address ("claude.com/pricing", "https://code.claude.com/docs/en/desktop-linux") shows only
// its root domain ("claude.com"; learn.chatgpt.com → "chatgpt.com"); the href keeps the full
// address, and the full host and path are kept as hidden words for screen readers, minus language
// codes ("code.claude.com, docs, desktop linux"). Pure functions, used by the docs pipeline.

/** Path parts that only pick a language ("en", "en-us", "de"): noise when read aloud. */
const LOCALE = /^(?:en|de|fr|es|it|nl|pt|ja|ko|zh|sv|da|fi|nb|pl)(?:[-_][a-z]{2,4})?$/i;

/** Text that is only an address: optional scheme, a dotted host name, an optional path. */
const BARE_ADDRESS = /^(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(\/[^\s]*)?$/i;

/** The host as readers see it: lower case, with a leading "www." dropped ("code.claude.com"). */
export function shortHost(host: string): string {
  return host.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
}

/** Second-level labels that sit under a country code ("example.co.uk", "example.com.au"). */
const SECOND_LEVEL = new Set(["co", "com", "net", "org", "gov", "ac", "edu"]);

/** The registrable root domain: "learn.chatgpt.com" → "chatgpt.com", "www.example.co.uk" → "example.co.uk". */
export function rootDomain(host: string): string {
  const parts = shortHost(host).split(".");
  if (parts.length <= 2) return parts.join(".");
  const keep = parts.at(-1)!.length === 2 && SECOND_LEVEL.has(parts.at(-2)!) ? 3 : 2;
  return parts.slice(-keep).join(".");
}

export type AddressText = {
  /** What the reader sees: the root domain. */
  text: string;
  /** Where it really goes, for screen readers: the host when it differs from the root, then the path in words ("code.claude.com, docs, desktop linux"); empty when there is nothing to add. */
  where: string;
};

/**
 * If `text` is a bare address, the short form to show instead; otherwise null (the link already
 * has words that say where it goes, such as "Vercel pricing", and stays as written).
 */
export function addressText(text: string): AddressText | null {
  const m = text.trim().match(BARE_ADDRESS);
  if (!m) return null;
  const host = m[1];
  const path = (m[2] ?? "").replace(/[?#].*$/, "");
  let words = "";
  try {
    words = decodeURIComponent(path);
  } catch {
    words = path;
  }
  const pathWords = words
    .split("/")
    .filter((s) => !LOCALE.test(s))
    .map((s) => s.replace(/\.(html?|php|aspx?)$/i, "").replace(/[-_]+/g, " ").trim())
    .filter(Boolean)
    .join(", ");
  const full = shortHost(host);
  const root = rootDomain(host);
  const where = [full !== root ? full : "", pathWords].filter(Boolean).join(", ");
  return { text: root, where };
}

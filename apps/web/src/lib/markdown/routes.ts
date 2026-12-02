// Map files in the repo's docs/ folder to site routes, and rewrite the relative links between them.
// Pure functions (no fs): src/lib/docs.ts supplies the file list and the existence check.

import { posix } from "node:path";

/** docs/start/X.md → /start/X/, a folder's README.md → that folder's route. null = not published. */
export function fileToRoute(rel: string): string | null {
  if (rel === "README.md") return "/docs/";
  if (rel === "glossary.md") return "/glossary/";
  if (rel === "faq.md") return "/faq/";
  const top = rel.split("/")[0];
  if (top !== "start" && top !== "guides" && top !== "reference") return null;
  const bare = rel.replace(/\.md$/, "").replace(/(^|\/)README$/, "");
  return `/${bare.replace(/\/$/, "")}/`;
}

export type LinkResolver = {
  /** Rewritten href for the site. */
  href: string;
  /** Site route the link points at (no hash), when it is a doc page. */
  route?: string;
  hash?: string;
  /** Path inside docs/ of the Markdown file it points at ("guides/seo.md"), published or not. */
  doc?: string;
  issue?: string;
};

type ResolveOptions = {
  /** The doc's path inside docs/ (e.g. "start/2-install-wp2next.md"). */
  from: string;
  /** Path inside docs/ → route, for every published doc. */
  routes: ReadonlyMap<string, string>;
  /** GitHub repo URL, for links that leave docs/. */
  repoUrl: string;
  /** Does this repo-relative path exist (file or folder)? */
  exists: (repoPath: string) => "file" | "dir" | false;
};

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Rewrite one href found in a doc. Links outside docs/ go to the file on GitHub. */
export function resolveHref(raw: string, { from, routes, repoUrl, exists }: ResolveOptions): LinkResolver {
  if (!raw || SCHEME.test(raw) || raw.startsWith("//") || raw.startsWith("#")) return { href: raw };
  const hashAt = raw.indexOf("#");
  const pathPart = decodeURI(hashAt >= 0 ? raw.slice(0, hashAt) : raw);
  const hash = hashAt >= 0 ? raw.slice(hashAt + 1) : undefined;
  if (pathPart.startsWith("/")) return { href: raw, issue: "absolute path; docs links should be relative" };

  const repoPath = posix.normalize(posix.join(posix.dirname(`docs/${from}`), pathPart));
  if (repoPath.startsWith("..")) return { href: raw, issue: "points outside the repository" };

  if (repoPath.startsWith("docs/") || repoPath === "docs") {
    let rel = repoPath === "docs" ? "" : repoPath.slice("docs/".length);
    const kind = exists(repoPath);
    if (kind === "dir" || rel === "" || pathPart.endsWith("/")) rel = `${rel.replace(/\/$/, "")}${rel ? "/" : ""}README.md`;
    const route = routes.get(rel);
    if (route) return { href: hash ? `${route}#${hash}` : route, route, hash, doc: rel };
    if (exists(`docs/${rel}`)) {
      // A real file the site does not publish (CONVENTIONS.md): read it on GitHub.
      return { href: `${repoUrl}/blob/main/docs/${rel}${hash ? `#${hash}` : ""}`, doc: rel };
    }
    return { href: raw, issue: `no such doc: docs/${rel}` };
  }

  const kind = exists(repoPath.replace(/\/$/, ""));
  if (!kind) return { href: `${repoUrl}/blob/main/${repoPath}`, issue: `no such file in the repo: ${repoPath}` };
  return { href: `${repoUrl}/${kind === "dir" ? "tree" : "blob"}/main/${repoPath.replace(/\/$/, "")}${hash ? `#${hash}` : ""}` };
}

/**
 * Seed helpers for packages/sanity/scripts/seed.ts (the pattern used on wp2next builds).
 *
 * Run either way:
 *   pnpm --filter @{code}/studio exec sanity exec ../../packages/sanity/scripts/seed.ts --with-user-token   # runs in apps/studio
 *   secrets run -- pnpm --filter @{code}/sanity seed   # tsx + SANITY_DEV_API_TOKEN from the secret store
 *     (secrets = the wp2next skill's scripts/secrets.py; apps/studio/.env, if present, is read as a fallback)
 *
 * Rules (load-bearing, see wp2next Gotchas):
 *   - deterministic IDs with `--` separators, NEVER dots: page--about-us, post--<slug>, tag--<slug>, siteSettings
 *   - upsert() = createIfNotExists + patch().set(): NEVER createOrReplace (it wipes Studio-authored fields on rerun)
 *   - images uploaded once, deduped by original filename; only images that content references
 *   - idempotent: run twice, same document count, no new assets
 */
import { createClient, type SanityClient } from "@sanity/client";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");
export const SITE_MEDIA = path.join(REPO_ROOT, "assets", "site-media"); // copy of wp-content/uploads
const API_VERSION = "2025-02-19";

dotenv.config({ path: path.join(REPO_ROOT, "apps/studio/.env") });

async function makeClient(): Promise<SanityClient> {
  const { SANITY_STUDIO_PROJECT_ID: projectId, SANITY_STUDIO_DATASET: dataset, SANITY_DEV_API_TOKEN: token } = process.env;
  if (projectId && dataset && token) {
    return createClient({ projectId, dataset, token, apiVersion: API_VERSION, useCdn: false });
  }
  // Under `sanity exec --with-user-token` the CLI supplies project, dataset and the user's token.
  const { getCliClient } = await import("sanity/cli");
  return getCliClient({ apiVersion: API_VERSION });
}
export const client = await makeClient();
export const warnings: string[] = [];

// ---------------------------------------------------------------------------
// IDs + documents
// ---------------------------------------------------------------------------

/** `docId("post", "my-slug")` → "post--my-slug". Throws on dots (anonymous reads can't see them). */
export function docId(type: string, slug?: string) {
  const id = slug ? `${type}--${slug}` : type;
  if (id.includes(".")) throw new Error(`Sanity doc ID must not contain dots: ${id}`);
  return id;
}

/**
 * Creates the document if it doesn't exist, then patches in exactly the fields given.
 * Never a full replace: every type has fields the seed doesn't set (editor-added images,
 * Studio-authored copy), and createOrReplace silently deletes them on rerun.
 */
export async function upsert(id: string, type: string, fields: Record<string, unknown>) {
  if (id.includes(".")) throw new Error(`Sanity doc ID must not contain dots: ${id}`);
  await client.createIfNotExists({ _id: id, _type: type });
  await client.patch(id).set(fields).commit({ autoGenerateArrayKeys: true });
}

/** Batch variant for many small docs (tags, categories): one transaction per chunk. */
export async function upsertMany(docs: { id: string; type: string; fields: Record<string, unknown> }[], chunk = 50) {
  for (let i = 0; i < docs.length; i += chunk) {
    const tx = client.transaction();
    for (const d of docs.slice(i, i + chunk)) {
      tx.createIfNotExists({ _id: d.id, _type: d.type });
      tx.patch(d.id, (p) => p.set(d.fields));
    }
    await tx.commit({ autoGenerateArrayKeys: true });
  }
}

export const slugField = (current: string) => ({ _type: "slug" as const, current });
export const ref = (id: string) => ({ _type: "reference" as const, _ref: id });
export const key = () => Math.random().toString(36).slice(2, 12);

// ---------------------------------------------------------------------------
// Assets: deduped by original filename, so reruns don't re-upload
// ---------------------------------------------------------------------------

const assetIdByFilename = new Map<string, string>();

export type ImageField = { _type: "image"; asset: { _type: "reference"; _ref: string }; alt?: string };

/**
 * WP upload URL/path → the original file in assets/site-media.
 * Strips the host ({LOCAL_SLUG}.local / {DOMAIN}), /wp-content/uploads/, and the -WxH / -scaled suffix
 * WP adds to resized variants, so every size of one image maps to one Sanity asset.
 */
export function originalUpload(urlOrPath: string) {
  const rel = urlOrPath
    .replace(/^https?:\/\/[^/]+/, "")
    .replace(/^\/?wp-content\/uploads\//, "")
    .replace(/-\d+x\d+(?=\.\w+$)/, "")
    .replace(/-scaled(?=\.\w+$)/, "");
  return path.join(SITE_MEDIA, rel);
}

export async function uploadImage(absPath: string, alt?: string): Promise<ImageField | undefined> {
  const filename = path.basename(absPath);
  let assetId = assetIdByFilename.get(filename);

  if (!assetId) {
    if (!fs.existsSync(absPath)) {
      warnings.push(`Missing file, skipped: ${path.relative(REPO_ROOT, absPath)}`);
      return undefined;
    }
    assetId =
      (await client.fetch<string | null>(`*[_type == "sanity.imageAsset" && originalFilename == $filename][0]._id`, { filename })) ??
      undefined;
    if (!assetId) {
      const asset = await client.assets.upload("image", fs.createReadStream(absPath), { filename });
      assetId = asset._id;
      console.log(`  uploaded ${filename}`);
    }
    assetIdByFilename.set(filename, assetId);
  }
  // Alt: WP attachment alt (export.json attachments[].alt) or a neutral placeholder, never the filename.
  return { _type: "image", asset: { _type: "reference", _ref: assetId }, ...(alt !== undefined ? { alt } : {}) };
}

/** Non-image files (PDFs linked from posts): returns the CDN URL to rewrite links to. */
export async function uploadFile(absPath: string): Promise<string | undefined> {
  const filename = path.basename(absPath);
  if (!fs.existsSync(absPath)) {
    warnings.push(`Missing file, skipped: ${path.relative(REPO_ROOT, absPath)}`);
    return undefined;
  }
  const existing = await client.fetch<string | null>(`*[_type == "sanity.fileAsset" && originalFilename == $filename][0].url`, { filename });
  if (existing) return existing;
  const asset = await client.assets.upload("file", fs.createReadStream(absPath), { filename });
  console.log(`  uploaded ${filename}`);
  return asset.url;
}

// ---------------------------------------------------------------------------
// HTML → Portable Text (Gutenberg prose). Load the sanity:portable-text-conversion skill first.
//   deps: @wordpress/block-serialization-default-parser @portabletext/block-tools @sanity/schema jsdom
// ---------------------------------------------------------------------------
//
// import { parse } from "@wordpress/block-serialization-default-parser";
// import { htmlToBlocks } from "@portabletext/block-tools";
// import { Schema } from "@sanity/schema";
// import { JSDOM } from "jsdom";
// import { schemaTypes } from "../src/schemaTypes";
//
// const blockContentType = Schema.compile({ name: "seed", types: schemaTypes })
//   .get("post").fields.find((f: { name: string }) => f.name === "body").type;
//
// export function htmlToPT(html: string) {
//   const cleaned = html
//     .replace(/https?:\/\/({LOCAL_SLUG}\.local|(www\.)?{DOMAIN})(?=\/)/g, "") // internal links → relative
//     .replace(/<!--[\s\S]*?-->/g, "");                                       // block comments
//   return htmlToBlocks(cleaned, blockContentType, {
//     parseHtml: (h) => new JSDOM(h).window.document,
//     rules: [
//       // <figure><img></figure> → { _type: "image", _sanityAsset: "image@file://<original>" } or a
//       // placeholder you resolve with uploadImage() after conversion; iframes → embed; tables → table.
//     ],
//   });
// }
//
// Top-level Gutenberg blocks → page-builder objects:
//   for (const b of parse(post.content)) switch (b.blockName) {
//     case "core/cover":   /* pageHeroBlock  */ break;
//     case "core/columns": /* columnsBlock   */ break;
//     case null:           /* freeform HTML between blocks: skip if whitespace */ break;
//     default:             /* prose (core/paragraph, heading, list, image…) → accumulate b.innerHTML into one richTextBlock */
//   }
//   Keep a Counter of unmapped blockNames and print it: every name must be mapped or deliberately dropped.

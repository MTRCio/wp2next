import type { Element, Root, RootContent } from "hast";

// Splitting a rendered doc (hast) into the parts of a banded page: the opening (before the first
// H2) and one section per H2. The markdown is untouched; only the tree is cut, so heading ids,
// glossary first-use and every custom element stay as the pipeline made them.

/** One H2 section: the heading's id (the ScrollNav target) and the heading plus everything up to the next H2. */
export type DocSection = { id: string; hast: Root };

/** The opening, split for a page hero: the first paragraph, the Time / Cost / You need line, and the rest. */
export type DocOpening = { lead: Root; facts: Element | null; rest: Root };

const isElement = (n: RootContent, tag?: string): n is Element => n.type === "element" && (tag === undefined || n.tagName === tag);
const isBlank = (n: RootContent) => n.type === "text" && !n.value.trim();
const root = (from: Root, children: RootContent[]): Root => ({ ...from, children });

/** Split a page body at its first H2: the opening and the rest. */
export function splitAtFirstH2(hast: Root): { intro: Root; rest: Root } {
  const i = hast.children.findIndex((n) => isElement(n, "h2"));
  if (i < 0) return { intro: hast, rest: root(hast, []) };
  return { intro: root(hast, hast.children.slice(0, i)), rest: root(hast, hast.children.slice(i)) };
}

/** Cut a body that starts at an H2 into one section per H2. Content before the first H2 is dropped (use splitAtFirstH2 first). */
export function splitSections(hast: Root): DocSection[] {
  const out: DocSection[] = [];
  for (const n of hast.children) {
    if (isElement(n, "h2")) {
      const id = typeof n.properties.id === "string" ? n.properties.id : `section-${out.length + 1}`;
      out.push({ id, hast: root(hast, [n]) });
    } else if (out.length > 0) {
      out[out.length - 1].hast.children.push(n);
    }
  }
  return out;
}

/** The opening's first paragraph (what the page does), its facts line, and whatever else it holds (more paragraphs, notes). */
export function splitOpening(intro: Root): DocOpening {
  let lead: RootContent | null = null;
  let facts: Element | null = null;
  const rest: RootContent[] = [];
  for (const n of intro.children) {
    if (isBlank(n)) continue;
    if (!lead && isElement(n, "p")) lead = n;
    else if (!facts && isElement(n, "doc-facts")) facts = n;
    else rest.push(n);
  }
  return { lead: root(intro, lead ? [lead] : []), facts, rest: root(intro, rest) };
}

/** A facts line as label / value pairs (the value as a one-paragraph tree, for DocBody). */
export function factPairs(facts: Element): { label: string; value: Root }[] {
  return facts.children.filter((n): n is Element => n.type === "element" && n.tagName === "doc-fact").map((f) => ({
    label: typeof f.properties.dataLabel === "string" ? f.properties.dataLabel : "",
    value: { type: "root", children: [{ type: "element", tagName: "p", properties: {}, children: f.children }] },
  }));
}

export const hasContent = (hast: Root) => hast.children.some((n) => !isBlank(n));

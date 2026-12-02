"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import styles from "./Filter.module.css";

export type DocFilterProps = {
  /** The visible label, e.g. "Filter terms". */
  label: string;
  /** What is counted, singular and plural ("term" / "terms"). */
  noun: [string, string];
  /** Also match each entry's "Also called" line (the glossary's aliases). */
  matchAliases?: boolean;
  /** An index whose links (href="#id") should follow the filter, e.g. the FAQ's side list. */
  indexSelector?: string;
};

type Entry = { id: string; text: string; nodes: HTMLElement[] };

/** Hide or show a rendered node. `hidden` alone loses to any class that sets `display`. */
function setHidden(el: HTMLElement, hide: boolean) {
  el.hidden = hide;
  el.style.display = hide ? "none" : "";
}

/** Lower-case, accents dropped, punctuation to spaces, so "WordPress's" finds "wordpress". */
const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.]+/gu, " ")
    .trim();

/**
 * A filter field for a long doc page made of H2 entries (glossary terms, FAQ questions).
 * It reads the rendered article and hides the entries that don't match, so the page keeps one
 * source of truth (the Markdown). Without JavaScript nothing renders and every entry stays shown.
 * The field is placed under the page title; the count is announced politely as you type.
 */
type Model = { head: HTMLElement; host: HTMLElement; entries: Entry[] };

const noopSubscribe = () => () => {};

/** Read the rendered article: each H2 and the siblings up to the next H2 make one entry. */
function collect(matchAliases: boolean): Model | null {
  const article = document.querySelector<HTMLElement>("#main article");
  const head = article?.querySelector<HTMLElement>(":scope > header");
  const body = article?.querySelector<HTMLElement>(":scope > [data-part]");
  if (!article || !head || !body) return null;

  const entries: Entry[] = [];
  for (const el of Array.from(body.children) as HTMLElement[]) {
    if (el.tagName === "H2" && el.id) entries.push({ id: el.id, text: el.textContent ?? "", nodes: [el] });
    else entries.at(-1)?.nodes.push(el);
  }
  for (const e of entries) {
    if (matchAliases) {
      for (const n of e.nodes) {
        const aliases = n.querySelector('[data-label="aliases"] dd');
        if (aliases) e.text += ` ${aliases.textContent ?? ""}`;
      }
    }
    e.text = fold(e.text);
  }

  const host = document.createElement("div");
  host.className = styles.slot;
  return { head, host, entries };
}

/**
 * A filter field for a long doc page made of H2 entries (glossary terms, FAQ questions).
 * It reads the rendered article and hides the entries that don't match, so the page keeps one
 * source of truth (the Markdown). Without JavaScript nothing renders and every entry stays shown.
 * The field is placed under the page title; the count is announced politely as you type.
 */
export function DocFilter({ label, noun, matchAliases = false, indexSelector }: DocFilterProps) {
  // False on the server and during hydration, true after: the field only exists where it works.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const model = useMemo(() => (mounted ? collect(matchAliases) : null), [mounted, matchAliases]);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  const words = useMemo(() => fold(query).split(" ").filter(Boolean), [query]);
  const matches = useMemo(() => new Set(model?.entries.filter((e) => words.every((w) => e.text.includes(w))).map((e) => e.id)), [model, words]);

  // Place the field under the title; on leaving, show everything again.
  useEffect(() => {
    if (!model) return;
    model.head.after(model.host);
    return () => {
      for (const e of model.entries) for (const n of e.nodes) setHidden(n, false);
      document.querySelectorAll<HTMLElement>("[data-filter-hidden]").forEach((li) => {
        setHidden(li, false);
        delete li.dataset.filterHidden;
      });
      model.host.remove();
    };
  }, [model]);

  // Apply the filter to the article and to the side index.
  useEffect(() => {
    if (!model) return;
    const index = indexSelector ? document.querySelector(indexSelector) : null;
    for (const e of model.entries) {
      const match = matches.has(e.id);
      for (const n of e.nodes) setHidden(n, !match);
      const item = index?.querySelector(`a[href="#${CSS.escape(e.id)}"]`)?.closest("li");
      if (item instanceof HTMLElement) {
        setHidden(item, !match);
        if (match) delete item.dataset.filterHidden;
        else item.dataset.filterHidden = "";
      }
    }
  }, [model, matches, indexSelector]);

  const clear = useCallback(() => {
    setQuery("");
    inputRef.current?.focus();
  }, []);

  if (!model) return null;

  const total = model.entries.length;
  const shown = matches.size;
  const [one, many] = noun;
  const filtering = words.length > 0;
  const status = !filtering
    ? `${total} ${total === 1 ? one : many}`
    : shown === 0
      ? `No ${many} match “${query.trim()}”.`
      : `${shown} of ${total} ${many} match.`;

  return createPortal(
    <div className={styles.filter} role="search" aria-label={label}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.row}>
        <input
          ref={inputRef}
          id={id}
          className={styles.input}
          type="search"
          value={query}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${id}-status`}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.preventDefault();
              setQuery("");
            }
          }}
        />
        {filtering && (
          <Button variant="secondary" onClick={clear}>
            Clear
          </Button>
        )}
      </div>
      <p id={`${id}-status`} className={styles.status} role="status" aria-live="polite" data-empty={filtering && shown === 0 ? "" : undefined}>
        {status}
        {filtering && shown === 0 && <span className={styles.hint}> Try a shorter or different word, or clear the filter to see them all.</span>}
      </p>
    </div>,
    model.host,
  );
}

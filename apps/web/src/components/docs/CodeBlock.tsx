"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import styles from "./CodeBlock.module.css";

const LANG_LABEL: Record<string, string> = {
  bash: "Terminal",
  sh: "Terminal",
  shell: "Terminal",
  zsh: "Terminal",
  console: "Terminal",
  text: "Text",
  json: "JSON",
  js: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  yaml: "YAML",
  yml: "YAML",
  markdown: "Markdown",
  md: "Markdown",
  css: "CSS",
  html: "HTML",
  python: "Python",
  py: "Python",
  env: ".env",
  dotenv: ".env",
};

type State = "idle" | "copied" | "blocked";

/**
 * A multi-line code block from the docs, on a light gray ground, with a copy button. The CopyField
 * primitive holds one line; this is its block variant. If the clipboard is blocked, the code is
 * selected and the reader is told how to copy.
 */
export function CodeBlock({ value, lang = "" }: { value: string; lang?: string }) {
  const id = useId();
  const codeRef = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [state, setState] = useState<State>("idle");
  const label = LANG_LABEL[lang.toLowerCase()] ?? (lang ? lang.toUpperCase() : "Code");

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
      timer.current = setTimeout(() => setState("idle"), 2400);
    } catch {
      const el = codeRef.current;
      const sel = window.getSelection();
      if (el && sel) sel.selectAllChildren(el);
      setState("blocked");
    }
  };

  return (
    <figure className={styles.block} data-state={state}>
      <figcaption className={styles.head}>
        <span className={styles.lang} id={`${id}-lang`}>
          {label}
        </span>
        <button type="button" className={styles.button} onClick={copy} aria-describedby={`${id}-lang`}>
          <Icon name={state === "copied" ? "check" : "copy"} />
          <span>{state === "copied" ? "Copied" : "Copy"}</span>
          {state !== "copied" && <VisuallyHidden> {label.toLowerCase()} block</VisuallyHidden>}
        </button>
      </figcaption>
      <pre className={styles.pre} tabIndex={0} aria-labelledby={`${id}-lang`}>
        <code ref={codeRef} className={styles.code}>
          {value}
        </code>
      </pre>
      {state === "blocked" && <p className={styles.blocked}>Copy is blocked here. The code is selected: press Ctrl+C (Cmd+C on a Mac).</p>}
      <span className={styles.status} role="status" aria-live="polite">
        {state === "copied" ? "Copied to clipboard" : state === "blocked" ? "Copy is blocked here. The code is selected: press Ctrl+C (Cmd+C on a Mac)." : ""}
      </span>
    </figure>
  );
}

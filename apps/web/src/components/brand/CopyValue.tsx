"use client";

import { useState } from "react";
import styles from "./Guide.module.css";

export function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={styles.copy}
      data-copied={copied ? "" : undefined}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard blocked: the value is still visible to select */
        }
      }}
    >
      <code>{value}</code>
      <span aria-live="polite">{copied ? " Copied" : ""}</span>
    </button>
  );
}

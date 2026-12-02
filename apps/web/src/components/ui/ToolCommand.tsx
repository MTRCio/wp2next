"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { ToolId } from "@/lib/tools";
import { CopyField } from "./CopyField";
import { useTool } from "./ToolProvider";
import styles from "./ToolCommand.module.css";

export type ToolCommandProps = {
  /** The command as typed in each tool. Tools without an entry are left out. */
  commands: Partial<Record<ToolId, string>>;
  /** Visible label, e.g. "Install command". */
  label?: string;
  prompt?: boolean;
  className?: string;
};

/**
 * A copyable command that follows the picked tool. Unset: a tab per tool (arrow keys move
 * between them). Set: only that tool's command, labeled with the tool.
 */
export function ToolCommand({ commands, label = "Command", prompt, className }: ToolCommandProps) {
  const { tool, tools } = useTool();
  const available = tools.filter((t) => commands[t.id]);
  const [active, setActive] = useState<ToolId | undefined>(available[0]?.id);
  const base = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  if (tool && commands[tool]) {
    const t = tools.find((x) => x.id === tool);
    return (
      <div className={className ? `${styles.command} ${className}` : styles.command} data-state="set">
        <CopyField value={commands[tool] as string} label={`${label}, ${t?.label ?? tool}`} prompt={prompt} />
      </div>
    );
  }

  const current = available.find((t) => t.id === active) ?? available[0];
  if (!current) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = available.length - 1;
    const next = e.key === "ArrowRight" ? (i === last ? 0 : i + 1) : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    setActive(available[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className={className ? `${styles.command} ${className}` : styles.command} data-state="unset">
      <div className={styles.tabs} role="tablist" aria-label={`${label}: pick your AI tool`}>
        {available.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${t.id}`}
            aria-selected={t.id === current.id}
            aria-controls={`${base}-panel`}
            tabIndex={t.id === current.id ? 0 : -1}
            className={styles.tab}
            onClick={() => setActive(t.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className={styles.panel} role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${current.id}`}>
        <CopyField value={commands[current.id] as string} label={label} prompt={prompt} />
      </div>
    </div>
  );
}

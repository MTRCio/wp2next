"use client";

import { useId } from "react";
import { DEFAULT_TOOL, toolLabel } from "@/lib/tools";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { useTool } from "./ToolProvider";
import styles from "./ToolPicker.module.css";

export type ToolPickerProps = {
  /** Visible group label. */
  legend?: string;
  /**
   * @deprecated The picker is never unset any more (it starts on the recommended tool), so this
   * text is not shown. Kept so existing callers still type-check.
   */
  unsetHint?: string;
  layout?: "row" | "stack";
  className?: string;
};

/**
 * "Your AI tool": starts on the recommended tool (Claude desktop) so every command shows one tool;
 * a pick overrides it and is remembered. Every command on the site follows it.
 */
export function ToolPicker({ legend = "Your AI tool", layout = "row", className }: ToolPickerProps) {
  const { tool, picked, setTool, clearTool, tools } = useTool();
  const name = useId();
  const hintId = `${name}-hint`;
  return (
    <fieldset className={className ? `${styles.picker} ${className}` : styles.picker} data-layout={layout} data-state={picked ? "set" : "default"} aria-describedby={hintId}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {tools.map((t) => (
          <label key={t.id} className={styles.option}>
            <input className={styles.input} type="radio" name={name} value={t.id} checked={tool === t.id} onChange={() => setTool(t.id)} />
            <span className={styles.choice}>
              <Icon name="check" className={styles.check} />
              <span className={styles.name}>{t.label}</span>
              {t.id === DEFAULT_TOOL && <span className={styles.note}>(recommended)</span>}
            </span>
          </label>
        ))}
      </div>
      <p className={styles.hint} id={hintId}>
        {picked ? (
          <>
            Commands are shown for {toolLabel(picked)}. Saved in this browser.{" "}
            {picked !== DEFAULT_TOOL && (
              <Button variant="quiet" size="sm" onClick={clearTool}>
                Use the recommended tool
              </Button>
            )}
          </>
        ) : (
          <>Commands are shown for {toolLabel(tool)}, the recommended tool. Pick another if you use a different one; this browser remembers.</>
        )}
      </p>
    </fieldset>
  );
}

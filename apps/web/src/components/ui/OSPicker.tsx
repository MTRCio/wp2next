"use client";

import { useId } from "react";
import { osLabel } from "@/lib/os";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { useOs } from "./OSProvider";
// Same control as the tool picker: one grammar for every site-wide choice.
import styles from "./ToolPicker.module.css";

export type OSPickerProps = {
  /** Visible group label. */
  legend?: string;
  /** Shown while nothing is picked or detected. */
  unsetHint?: string;
  layout?: "row" | "stack";
  className?: string;
};

/**
 * "Your computer": which operating system the steps are shown for. Starts on the system this
 * browser reports (a suggestion, marked "detected"); a pick overrides it and is remembered.
 */
export function OSPicker({ legend = "Your computer", unsetHint = "Not picked yet. Steps show for every system until you pick one.", layout = "row", className }: OSPickerProps) {
  const { os, picked, detected, setOs, clearOs, oses } = useOs();
  const name = useId();
  const hintId = `${name}-hint`;
  return (
    <fieldset className={className ? `${styles.picker} ${className}` : styles.picker} data-layout={layout} data-state={picked ? "set" : detected ? "detected" : "unset"} aria-describedby={hintId}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {oses.map((o) => (
          <label key={o.id} className={styles.option}>
            <input className={styles.input} type="radio" name={name} value={o.id} checked={os === o.id} onChange={() => setOs(o.id)} />
            <span className={styles.choice}>
              <Icon name="check" className={styles.check} />
              <span className={styles.name}>{o.label}</span>
              {o.id === detected && <span className={styles.note}>(detected)</span>}
            </span>
          </label>
        ))}
      </div>
      <p className={styles.hint} id={hintId}>
        {picked ? (
          <>
            Steps are shown for {osLabel(picked)}. Saved in this browser.{" "}
            {picked !== detected && (
              <Button variant="quiet" size="sm" onClick={clearOs}>
                {detected ? `Use detected (${osLabel(detected)})` : "Clear"}
              </Button>
            )}
          </>
        ) : detected ? (
          <>Steps are shown for {osLabel(detected)}, as this browser reports. Pick another if that&rsquo;s wrong.</>
        ) : (
          unsetHint
        )}
      </p>
    </fieldset>
  );
}

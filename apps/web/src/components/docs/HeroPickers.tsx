"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { useOs } from "@/components/ui/OSProvider";
import { useTool } from "@/components/ui/ToolProvider";
import { osLabel } from "@/lib/os";
import { toolLabel } from "@/lib/tools";
import styles from "./HeroPickers.module.css";

export type HeroPickersProps = {
  /** The page has tool blocks (shows "Your AI tool"). */
  tools: boolean;
  /** The page has system blocks (shows "Your computer"). */
  os: boolean;
  /** The pickers themselves (PickerSet). */
  children: ReactNode;
  /** Start open (the /components/ library's open state); pages start folded or unset. */
  defaultOpen?: boolean;
};

/**
 * The tool and system pickers in a step's hero, folded to one line when they would only push the
 * step's first action down:
 * - known (a pick, or the system the browser reports): "Commands are shown for Claude desktop on
 *   macOS." and Change, at every width;
 * - not known yet: the pickers in full from 960px; on phones one line ("Commands show for every AI
 *   tool and computer until you pick yours.", or "Commands are shown for Claude desktop, for every
 *   computer until you pick yours." once the tool is known) and Pick yours, since every command block still
 *   shows each variant with its label.
 * Opening moves focus to the first choice; a pick made in the open pickers keeps them open (they
 * never fold under the reader's hand) until Done. The server render is the "not known" state.
 */
export function HeroPickers({ tools, os: hasOs, children, defaultOpen = false }: HeroPickersProps) {
  const { tool } = useTool();
  const { os, picked } = useOs();
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const focusNext = useRef<"panel" | "toggle" | null>(null);

  const known = (!tools || tool !== null) && (!hasOs || os !== null);
  const state = open ? "open" : known ? "folded" : "unset";

  // Focus follows the fold: into the first choice when it opens, back to the toggle when it closes.
  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    const root = rootRef.current;
    if (target === "panel") (root?.querySelector<HTMLInputElement>("input:checked") ?? root?.querySelector<HTMLInputElement>("input"))?.focus();
    if (target === "toggle") root?.querySelector<HTMLButtonElement>("[data-toggle]")?.focus();
  }, [open]);

  const show = () => {
    focusNext.current = "panel";
    setOpen(true);
  };
  const hide = () => {
    focusNext.current = "toggle";
    setOpen(false);
  };

  const choices = [tools && tool ? toolLabel(tool) : null, hasOs && os ? `${osLabel(os)}${picked ? "" : " (detected)"}` : null].filter((c): c is string => !!c);
  const nothing = tools && hasOs ? "every AI tool and computer" : tools ? "every AI tool" : "every computer";

  return (
    <div ref={rootRef} className={styles.pickers} data-state={state}>
      {state !== "open" && (
        <div className={styles.summary}>
          <p className={styles.summaryText}>
            {known ? (
              <>
                {tools ? "Commands are shown for " : "Steps are shown for "}
                {choices.map((c, i) => (
                  <span key={c}>
                    {i > 0 && " on "}
                    <strong className={styles.choice}>{c}</strong>
                  </span>
                ))}
                .
              </>
            ) : (
              tools && tool && hasOs ? (
                // The tool always has a default (DEFAULT_TOOL); only the computer is still unknown.
                <>
                  Commands are shown for <strong className={styles.choice}>{toolLabel(tool)}</strong>, for every computer until you pick yours.
                </>
              ) : (
                <>
                  {tools ? "Commands show for " : "Steps show for "}
                  {nothing} until you pick yours.
                </>
              )
            )}
          </p>
          <Button data-toggle="" variant="secondary" aria-expanded={false} aria-controls={panelId} onClick={show}>
            {known ? "Change" : "Pick yours"}
          </Button>
        </div>
      )}

      {state !== "folded" && (
        // A pick made here keeps the pickers open, so they never fold under the reader's hand.
        <div id={panelId} className={styles.panel} onChange={() => setOpen(true)}>
          <div className={styles.set}>{children}</div>
          {state === "open" && known && (
            <Button data-toggle="" variant="secondary" aria-expanded aria-controls={panelId} onClick={hide}>
              Done
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

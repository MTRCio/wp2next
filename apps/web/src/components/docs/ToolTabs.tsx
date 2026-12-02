"use client";

import { createContext, useContext, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useOs } from "@/components/ui/OSProvider";
import { useTool } from "@/components/ui/ToolProvider";
import styles from "./ToolTabs.module.css";

export type ToolTab = { id: string; label: string };
/** One tab of an `<!-- os -->` block. */
export type OsTab = ToolTab;

type Ctx = { base: string; active: string; mode: "set" | "tabs" };
// Each tabs block provides its own context, so an os block nested in a tool panel (or the other
// way round) binds its panels to the nearest block.
const TabsContext = createContext<Ctx | null>(null);

type ChoiceTabsProps = {
  tabs: ToolTab[];
  /** The site-wide choice this block follows (null while unset). */
  picked: string | null;
  /** Extra words after the picked label, e.g. "(detected)". */
  pickedNote?: string;
  kind: "tool" | "os";
  /** Name of the tab list for assistive tech. */
  listLabel: string;
  /** Text of the button that brings the tabs back. */
  showOthers: string;
  children: ReactNode;
};

/**
 * One block of choice-specific instructions. Picked → only that panel, with a button to show the
 * others; unset (or the pick is missing here, or the reader asked to see the others) → a tab per
 * choice. Panels are server-rendered children (<ToolPanel> / <OsPanel>).
 */
function ChoiceTabs({ tabs, picked: pick, pickedNote, kind, listLabel, showOthers, children }: ChoiceTabsProps) {
  const base = useId();
  const [chosen, setChosen] = useState<string | undefined>();
  const [showAll, setShowAll] = useState(false);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const picked = pick && tabs.some((t) => t.id === pick) ? pick : undefined;
  const mode = picked && !showAll ? "set" : "tabs";
  const active = mode === "set" ? (picked as string) : (chosen ?? picked ?? tabs[0]?.id ?? "");
  const pickedLabel = tabs.find((t) => t.id === picked)?.label;

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = tabs.length - 1;
    const next = e.key === "ArrowRight" ? (i === last ? 0 : i + 1) : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    setChosen(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div className={styles.block} data-mode={mode} data-kind={kind}>
      {mode === "set" ? (
        <div className={styles.for}>
          <span className={styles.forLabel}>
            <Icon name="check" />
            For {pickedLabel}
            {pickedNote && <span className={styles.forNote}>{pickedNote}</span>}
          </span>
          {tabs.length > 1 && (
            <Button variant="quiet" size="sm" onClick={() => setShowAll(true)}>
              {showOthers}
            </Button>
          )}
        </div>
      ) : (
        <div className={styles.tabs} role="tablist" aria-label={listLabel}>
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={t.id === active}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={t.id === active ? 0 : -1}
              className={styles.tab}
              onClick={() => setChosen(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      <TabsContext.Provider value={{ base, active, mode }}>{children}</TabsContext.Provider>
    </div>
  );
}

function ChoicePanel({ id, children }: { id: string; children: ReactNode }) {
  const ctx = useContext(TabsContext);
  if (!ctx) return <div className={styles.panel}>{children}</div>;
  const hidden = ctx.active !== id;
  if (ctx.mode === "set") {
    return (
      <div className={styles.panel} hidden={hidden}>
        {children}
      </div>
    );
  }
  return (
    <div className={styles.panel} role="tabpanel" id={`${ctx.base}-panel-${id}`} aria-labelledby={`${ctx.base}-tab-${id}`} hidden={hidden} tabIndex={0}>
      {children}
    </div>
  );
}

/** A docs `<!-- tools -->` block. Follows the site-wide tool choice (ToolPicker). */
export function ToolTabs({ tabs, children }: { tabs: ToolTab[]; children: ReactNode }) {
  const { tool } = useTool();
  return (
    <ChoiceTabs tabs={tabs} picked={tool} kind="tool" listLabel="Instructions for each AI tool" showOthers="Show other tools">
      {children}
    </ChoiceTabs>
  );
}

/** One tool's instructions inside <ToolTabs>. */
export function ToolPanel({ tool, children }: { tool: string; children: ReactNode }) {
  return <ChoicePanel id={tool}>{children}</ChoicePanel>;
}

/** A docs `<!-- os -->` block. Follows the site-wide operating system (OSPicker; auto-detected until picked). */
export function OsTabs({ tabs, children }: { tabs: OsTab[]; children: ReactNode }) {
  const { os, picked } = useOs();
  return (
    <ChoiceTabs tabs={tabs} picked={os} pickedNote={os && !picked ? "(detected)" : undefined} kind="os" listLabel="Instructions for each operating system" showOthers="Show other systems">
      {children}
    </ChoiceTabs>
  );
}

/** One operating system's instructions inside <OsTabs>. */
export function OsPanel({ os, children }: { os: string; children: ReactNode }) {
  return <ChoicePanel id={os}>{children}</ChoicePanel>;
}

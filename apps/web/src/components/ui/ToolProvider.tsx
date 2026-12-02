"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { DEFAULT_TOOL, TOOLS, migrateToolId, type Tool, type ToolId } from "@/lib/tools";
import { createChoiceStore } from "./choiceStore";

// Stored ids from earlier versions are mapped to today's (src/lib/tools.ts → migrateToolId);
// unknown ones are removed, so the reader falls back to the recommended tool instead of a broken choice.
const store = createChoiceStore<ToolId>("wp2next.tool", migrateToolId);

export type ToolContextValue = {
  /**
   * The tool the site follows: the reader's pick, else the recommended one (DEFAULT_TOOL). Never
   * unset, so commands and instructions always show one tool; the picker is the one control.
   */
  tool: ToolId;
  /** The reader's own pick, or null while they haven't picked (and during server render). */
  picked: ToolId | null;
  setTool: (tool: ToolId) => void;
  /** Forget the pick and go back to the recommended tool. */
  clearTool: () => void;
  tools: readonly Tool[];
};

const ToolContext = createContext<ToolContextValue>({ tool: DEFAULT_TOOL, picked: null, setTool: () => {}, clearTool: () => {}, tools: TOOLS });

/** Holds the reader's AI tool for the whole site: the recommended one until they pick, the pick remembered in localStorage (fails safe). */
export function ToolProvider({ children }: { children: ReactNode }) {
  const picked = useSyncExternalStore(store.subscribe, store.read, () => null);
  const setTool = useCallback((t: ToolId) => store.write(t), []);
  const clearTool = useCallback(() => store.write(null), []);
  const value = useMemo(() => ({ tool: picked ?? DEFAULT_TOOL, picked, setTool, clearTool, tools: TOOLS }), [picked, setTool, clearTool]);
  return <ToolContext.Provider value={value}>{children}</ToolContext.Provider>;
}

/** Read or change the picked tool. */
export function useTool() {
  return useContext(ToolContext);
}

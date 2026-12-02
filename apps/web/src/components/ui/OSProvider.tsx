"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { OSES, detectOs, isOsId, type Os, type OsId } from "@/lib/os";
import { createChoiceStore } from "./choiceStore";

const store = createChoiceStore<OsId>("wp2next.os", (raw) => (isOsId(raw) ? raw : null));
const noSubscribe = () => () => {};
const detect = () => {
  try {
    return detectOs();
  } catch {
    return null;
  }
};

export type OSContextValue = {
  /** The OS the docs follow: the reader's pick, else the detected one; null when neither is known (and during server render). */
  os: OsId | null;
  /** The reader's own pick, or null while they haven't picked (the detected OS is then a suggestion). */
  picked: OsId | null;
  /** What this browser reports, or null when it can't tell (phones, tablets, unknown). */
  detected: OsId | null;
  setOs: (os: OsId) => void;
  /** Forget the pick and go back to the detected OS. */
  clearOs: () => void;
  oses: readonly Os[];
};

const OSContext = createContext<OSContextValue>({ os: null, picked: null, detected: null, setOs: () => {}, clearOs: () => {}, oses: OSES });

/** Holds the reader's operating system for the whole site: auto-detected, overridable, remembered in localStorage (fails safe). */
export function OSProvider({ children }: { children: ReactNode }) {
  const picked = useSyncExternalStore(store.subscribe, store.read, () => null);
  const detected = useSyncExternalStore(noSubscribe, detect, () => null);
  const setOs = useCallback((o: OsId) => store.write(o), []);
  const clearOs = useCallback(() => store.write(null), []);
  const value = useMemo(() => ({ os: picked ?? detected, picked, detected, setOs, clearOs, oses: OSES }), [picked, detected, setOs, clearOs]);
  return <OSContext.Provider value={value}>{children}</OSContext.Provider>;
}

/** Read or change the reader's operating system. */
export function useOs() {
  return useContext(OSContext);
}

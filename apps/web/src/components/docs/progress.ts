"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// Ticked "Move my site" steps, remembered in this browser (localStorage, failing safe: when
// storage is blocked the ticks last for this page view only). Stored as a JSON list of routes.

const KEY = "wp2next.progress";
const EMPTY = "[]";
const listeners = new Set<() => void>();
let memory = EMPTY;

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function write(routes: string[]) {
  memory = JSON.stringify(routes);
  try {
    if (routes.length) window.localStorage.setItem(KEY, memory);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: memory only */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function parse(raw: string): Set<string> {
  try {
    const v: unknown = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

/** The ticked step routes, and setters. Empty during server render and before hydration. */
export function useProgress() {
  const raw = useSyncExternalStore(subscribe, read, () => EMPTY);
  const done = useMemo(() => parse(raw), [raw]);
  const set = useCallback((route: string, value: boolean) => {
    const next = parse(read());
    if (value) next.add(route);
    else next.delete(route);
    write([...next]);
  }, []);
  const clear = useCallback((routes?: string[]) => {
    if (!routes) return write([]);
    const next = parse(read());
    routes.forEach((r) => next.delete(r));
    write([...next]);
  }, []);
  return { done, set, clear };
}

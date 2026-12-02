"use client";

import { useSyncExternalStore } from "react";

/**
 * The completed-migration count from GET /api/count/, shared by every counter on the page (one
 * request per page view). When the endpoint fails, the last count this browser saw is used; with
 * no last count, the counter shows a quiet "unavailable" state.
 */
export type CountState =
  | { status: "loading" }
  | { status: "ok"; total: number }
  | { status: "stale"; total: number; at: string }
  | { status: "unavailable" };

const KEY = "wp2next.count";
const LOADING: CountState = { status: "loading" };
const listeners = new Set<() => void>();
let state: CountState = LOADING;
let started = false;

function set(next: CountState) {
  state = next;
  listeners.forEach((l) => l());
}

function readLast(): { total: number; at: string } | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { total?: unknown; at?: unknown };
    return typeof v.total === "number" && typeof v.at === "string" ? { total: v.total, at: v.at } : null;
  } catch {
    return null;
  }
}

function saveLast(total: number, at: string) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ total, at }));
  } catch {
    /* storage blocked: nothing to remember */
  }
}

async function load() {
  try {
    const res = await fetch("/api/count/", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { total?: unknown; updatedAt?: unknown };
    if (typeof data.total !== "number" || data.total < 0) throw new Error("bad count");
    saveLast(data.total, typeof data.updatedAt === "string" ? data.updatedAt : new Date().toISOString());
    set({ status: "ok", total: data.total });
  } catch {
    const last = readLast();
    set(last ? { status: "stale", ...last } : { status: "unavailable" });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void load();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function useCount(): CountState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => LOADING,
  );
}

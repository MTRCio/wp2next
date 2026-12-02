// A site-wide choice remembered in this browser (the AI tool, the operating system). Reads and
// writes go through try/catch: when storage is blocked (private mode, blocked site data) the
// choice lasts for this page view only. Used with useSyncExternalStore.

export type ChoiceStore<T extends string> = {
  read: () => T | null;
  write: (value: T | null) => void;
  subscribe: (listener: () => void) => () => void;
};

/**
 * `parse` maps a stored string to a current value (or null). When it maps an old value to a new
 * one, the new one is written back; when it can't map it, the stale entry is removed.
 */
export function createChoiceStore<T extends string>(key: string, parse: (raw: unknown) => T | null): ChoiceStore<T> {
  const listeners = new Set<() => void>();
  let memory: T | null = null;

  const read = (): T | null => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return memory;
      const value = parse(raw);
      if (value !== raw) {
        if (value) window.localStorage.setItem(key, value);
        else window.localStorage.removeItem(key);
      }
      return value ?? memory;
    } catch {
      /* storage blocked: fall back to memory */
    }
    return memory;
  };

  const write = (value: T | null) => {
    memory = value;
    try {
      if (value) window.localStorage.setItem(key, value);
      else window.localStorage.removeItem(key);
    } catch {
      /* storage blocked: memory only */
    }
    listeners.forEach((l) => l());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  return { read, write, subscribe };
}

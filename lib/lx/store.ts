"use client";

/**
 * Small preferences kept in localStorage (the web's AppStorage), read through
 * useSyncExternalStore so the server and the first client frame agree and
 * every component using the same key stays in step.
 */
import { useCallback, useSyncExternalStore } from "react";

const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, unknown>();

function read<T>(key: string, initial: T): T {
  if (cache.has(key)) return cache.get(key) as T;
  let value = initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw != null) value = JSON.parse(raw) as T;
  } catch { /* keep the default */ }
  cache.set(key, value);
  return value;
}

export function usePersisted<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const subscribe = useCallback((cb: () => void) => {
    const set = listeners.get(key) ?? new Set();
    set.add(cb);
    listeners.set(key, set);
    return () => { set.delete(cb); };
  }, [key]);
  const value = useSyncExternalStore(subscribe, () => read(key, initial), () => initial);
  const setValue = useCallback((v: T | ((p: T) => T)) => {
    const prev = read(key, initial);
    const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
    cache.set(key, next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ }
    listeners.get(key)?.forEach((l) => l());
  }, [key, initial]);
  return [value, setValue];
}
